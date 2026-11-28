using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Microsoft.JSInterop;
using UnityEngine;
namespace XCity.Web;
public sealed class CityBridge {
    private CitySimulation city=new();
    private readonly Dictionary<string,ulong> visible=new();
    private static readonly JsonSerializerOptions Json=new(){IncludeFields=true};
    private const int Size=CitySimulation.GridSize, Chunk=8;
    public sealed record Stats(int Money,int Population,long Tick,int Income,int Residential,int Commercial,int Industrial,int Happiness,int Jobs);
    public sealed record CatalogItem(int Type,int Model,string Name,int Cost,int Unlock);
    public sealed record MeshData(float[] Positions,float[] Normals,float[] Colors,float[] Surface,int[] Indices);
    public sealed record ChunkData(string Key,MeshData Ground,MeshData Objects);
    public sealed record Frame(Stats Stats,int StartX,int StartZ,ChunkData[] Changed,string[] Removed);
    private Stats GetStats()=>new(city.Money,city.Population,city.TickCount,city.LastNetIncome,city.ResidentialDemand,city.CommercialDemand,city.IndustrialDemand,city.AverageHappiness,city.Jobs);
    [JSInvokable] public CatalogItem[] Catalog(){
        var list=new List<CatalogItem>{new(1,0,"Đường",100,0),new(2,0,"Khu dân cư",50,0),new(3,0,"Thương mại",50,0),new(4,0,"Công nghiệp",50,0),new(5,0,"Nhà máy điện",1000,0),new(0,0,"Phá bỏ",0,0)};
        foreach(BuildingModel m in Enum.GetValues<BuildingModel>()) { if(m==BuildingModel.Default)continue;var d=BuildingCatalog.Get(m);list.Add(new((int)d.Type,(int)m,d.Name,d.Cost,BuildingCatalog.UnlockPopulation(m))); }
        return list.ToArray();
    }
    [JSInvokable] public Stats NewCity(int style,int seed){WorldTerrain.Use(new MapSpec((MapStyle)Math.Clamp(style,0,2),seed));city=new CitySimulation((uint)Math.Max(1,seed));visible.Clear();return GetStats();}
    [JSInvokable] public Stats Tick(){city.Tick();return GetStats();}
    [JSInvokable] public bool Build(int x,int z,int type,int model)=>Inside(x,z)&&Enum.IsDefined(typeof(CellType),type)&&Enum.IsDefined(typeof(BuildingModel),model)&&city.TrySetCell(x,z,(CellType)type,(BuildingModel)model);
    [JSInvokable] public bool BuildRoad(int x,int z,int tx,int tz){
        if(!Inside(x,z)||!Inside(tx,tz))return false;
        var points=new List<(int X,int Z)>();int dx=Math.Sign(tx-x),dz=Math.Sign(tz-z);
        for(int a=x;;a+=dx){points.Add((a,z));if(a==tx)break;}
        for(int a=z;a!=tz;){a+=dz;points.Add((tx,a));}
        return city.TryApplyBuild(points,CellType.Road);
    }
    [JSInvokable] public bool Undo()=>city.TryUndoBuild();
    [JSInvokable] public bool Loan()=>city.TryTakeLoan();
    [JSInvokable] public void Tax(int zone,int rate){if(Enum.IsDefined(typeof(TaxZone),zone))city.SetTaxRate((TaxZone)zone,rate);}
    [JSInvokable] public string Save()=>JsonSerializer.Serialize(city.CreateSnapshot(),Json);
    [JSInvokable] public bool Load(string json){try{var s=JsonSerializer.Deserialize<CitySnapshot>(json,Json);if(!CitySimulation.TryRestore(s,out var restored))return false;city=restored;visible.Clear();return true;}catch{return false;}}
    [JSInvokable] public int[] Start()=>new[]{WorldTerrain.Start.X,WorldTerrain.Start.Z};
    private static bool Inside(int x,int z)=>x>=0&&z>=0&&x<Size&&z<Size;
    private bool Road(int x,int z)=>Inside(x,z)&&city.GetCell(x,z).Type==CellType.Road;
    private int Turn(int x,int z,CityCell c){
        if(c.Model==BuildingModel.Harbor&&CitySimulation.TryHarborFacing(x,z,out int t,out _,out _))return t;
        return Road(x,z+1)?0:Road(x+1,z)?1:Road(x,z-1)?2:Road(x-1,z)?3:(int)(BuildingMeshFactory.Hash(x,z,99)&3);
    }
    private ulong Signature(int cx,int cz){
        ulong hash=14695981039346656037UL;
        unchecked { for(int x=cx*Chunk-1;x<cx*Chunk+Chunk+1;x++)for(int z=cz*Chunk-1;z<cz*Chunk+Chunk+1;z++){if(!Inside(x,z))continue;var c=city.GetCell(x,z);hash=(hash^(uint)c.Type)*1099511628211UL;hash=(hash^(uint)c.Model)*1099511628211UL;hash=(hash^(uint)c.Level)*1099511628211UL;hash=(hash^(uint)BitConverter.SingleToInt32Bits(c.Height))*1099511628211UL;hash=(hash^(uint)city.Roads.GetConnections(x,z))*1099511628211UL;}}
        return hash;
    }
    [JSInvokable] public Frame View(int x,int z,int radius=2){
        x=Math.Clamp(x,0,Size-1);z=Math.Clamp(z,0,Size-1);radius=Math.Clamp(radius,1,2);
        var needed=new HashSet<string>();var changed=new List<ChunkData>();
        for(int cx=Math.Max(0,x/Chunk-radius);cx<=Math.Min(Size/Chunk-1,x/Chunk+radius);cx++)
        for(int cz=Math.Max(0,z/Chunk-radius);cz<=Math.Min(Size/Chunk-1,z/Chunk+radius);cz++){
            string key=$"{cx}:{cz}";needed.Add(key);ulong sig=Signature(cx,cz);
            if(visible.TryGetValue(key,out var previous)&&previous==sig)continue;
            changed.Add(Render(cx,cz,key));visible[key]=sig;
        }
        var removed=visible.Keys.Where(k=>!needed.Contains(k)).ToArray();foreach(var k in removed)visible.Remove(k);
        return new(GetStats(),WorldTerrain.Start.X,WorldTerrain.Start.Z,changed.ToArray(),removed);
    }
    private ChunkData Render(int cx,int cz,string key){
        var ground=new MeshBuilder();var objects=new MeshBuilder(true);
        for(int x=cx*Chunk;x<(cx+1)*Chunk;x++)for(int z=cz*Chunk;z<(cz+1)*Chunk;z++){
            var c=city.GetCell(x,z);float wx=x*4f,wz=z*4f;var center=new Vector3(wx+2,0,wz+2);
            ground.SetFrame(Vector3.zero,0);objects.SetFrame(Vector3.zero,0);
            if(!WorldTerrain.IsLand(x,z)){
                ground.AddFlatQuad(wx,wz,wx+4,wz+4,-1.05f,new Color32(63,122,147,255));
                if(c.Type==CellType.Road)ground.AddFlatQuad(wx,wz,wx+4,wz+4,0.05f,new Color32(62,73,84,255));
                continue;
            }
            float veg=WorldTerrain.Vegetation(x,z);
            var grass=Color32.Lerp(new(79,115,77,255),new(111,144,92,255),veg);
            if(!WorldTerrain.IsLand(x+1,z)||!WorldTerrain.IsLand(x-1,z)||!WorldTerrain.IsLand(x,z+1)||!WorldTerrain.IsLand(x,z-1))grass=Color32.Lerp(grass,new(200,184,142,255),0.72f);
            ground.AddFlatQuad(wx,wz,wx+4,wz+4,0,grass);
            if(c.Type==CellType.Road){
                var asphalt=new Color32(62,73,84,255);var paint=new Color32(240,231,200,255);
                ground.AddFlatQuad(wx,wz,wx+4,wz+4,0.025f,asphalt);
                if(Road(x,z+1)||Road(x,z-1))ground.AddFlatQuad(wx+1.96f,wz+1.3f,wx+2.04f,wz+2.7f,0.035f,paint);
                if(Road(x+1,z)||Road(x-1,z))ground.AddFlatQuad(wx+1.3f,wz+1.96f,wx+2.7f,wz+2.04f,0.035f,paint);
            } else if(c.Level>0)BuildingMeshFactory.Build(objects,x,z,c,Turn(x,z,c),center);
            else if(c.Type!=CellType.Empty){
                var tint=c.Type==CellType.Residential?new Color32(82,154,90,255):c.Type==CellType.Commercial?new Color32(73,134,194,255):new Color32(198,172,75,255);
                ground.AddFlatQuad(wx+0.1f,wz+0.1f,wx+3.9f,wz+3.9f,0.01f,tint);
                if(city.GetZoneStatus(x,z)==ZoneStatus.WaitingForDevelopment)BuildingMeshFactory.BuildGroundwork(objects,x,z,c.Type,Turn(x,z,c),center);
            } else {
                uint seed=BuildingMeshFactory.Hash(x,z,41);
                if(veg>0.45f&&seed%5==0)TreeMeshFactory.AddWildTree(objects,center,0.78f+(seed>>24)/255f*0.44f,seed,veg);
            }
        }
        return new(key,Export(ground),Export(objects));
    }
    private static MeshData Export(MeshBuilder b){
        var m=new Mesh();b.ApplyTo(m);
        return new(m.positions.SelectMany(v=>new[]{v.x,v.y,v.z}).ToArray(),m.normals.SelectMany(v=>new[]{v.x,v.y,v.z}).ToArray(),m.colors.SelectMany(v=>new[]{v.r/255f,v.g/255f,v.b/255f,v.a/255f}).ToArray(),m.uv.SelectMany(v=>new[]{v.x,v.y}).ToArray(),m.triangles.ToArray());
    }
}
