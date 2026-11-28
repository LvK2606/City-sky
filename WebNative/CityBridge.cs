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
    private bool overlay;
    [JSInvokable] public void Overlay(bool enabled){overlay=enabled;visible.Clear();}
    [JSInvokable] public int[] Preview(){WorldTerrain.Use(MapSpec.Classic);city=XCityPreviewCity.Create();visible.Clear();return new[]{256,256};}
    [JSInvokable] public bool Bridge(int x,int z,int tx,int tz)=>BridgeTyped(x,z,tx,tz,0);
    [JSInvokable] public bool BridgeTyped(int x,int z,int tx,int tz,int road)=>Inside(x,z)&&Inside(tx,tz)&&(road>=0&&road<=3)&&city.TryBuildBridge(x,z,tx,tz,(RoadType)road);
    [JSInvokable] public void Funding(int service,int rate){if(Enum.IsDefined(typeof(BudgetService),service))city.SetFunding((BudgetService)service,rate);}
    [JSInvokable] public void ResetView()=>visible.Clear();
    [JSInvokable] public string TerrainAtlas(){
        var rgba=new byte[Size*Size*4];
        for(int z=0;z<Size;z++)for(int x=0;x<Size;x++){
            bool land=WorldTerrain.IsLand(x,z);float veg=WorldTerrain.Vegetation(x,z);
            var color=land?Color32.Lerp(new Color32(79,115,77,255),new Color32(111,144,92,255),veg):new Color32(39,92,123,255);
            if(land&&(!WorldTerrain.IsLand(x+1,z)||!WorldTerrain.IsLand(x-1,z)||!WorldTerrain.IsLand(x,z+1)||!WorldTerrain.IsLand(x,z-1)))color=Color32.Lerp(color,new Color32(200,184,142,255),.65f);
            int i=(z*Size+x)*4;rgba[i]=color.r;rgba[i+1]=color.g;rgba[i+2]=color.b;rgba[i+3]=255;
        }
        return Convert.ToBase64String(rgba);
    }
    [JSInvokable] public string ShoreAtlas(){
        const float diag=1.4142135f,max=11f;var d=new float[Size*Size];var rgba=new byte[d.Length*4];
        for(int z=0;z<Size;z++)for(int x=0;x<Size;x++)d[z*Size+x]=WorldTerrain.IsLand(x,z)?0:max+1;
        for(int z=0;z<Size;z++)for(int x=0;x<Size;x++){int i=z*Size+x;if(d[i]==0)continue;float v=d[i];if(x>0)v=Math.Min(v,d[i-1]+1);if(z>0){int p=i-Size;v=Math.Min(v,d[p]+1);if(x>0)v=Math.Min(v,d[p-1]+diag);if(x<Size-1)v=Math.Min(v,d[p+1]+diag);}d[i]=v;}
        for(int z=Size-1;z>=0;z--)for(int x=Size-1;x>=0;x--){int i=z*Size+x;if(d[i]==0)continue;float v=d[i];if(x<Size-1)v=Math.Min(v,d[i+1]+1);if(z<Size-1){int p=i+Size;v=Math.Min(v,d[p]+1);if(x<Size-1)v=Math.Min(v,d[p+1]+diag);if(x>0)v=Math.Min(v,d[p-1]+diag);}d[i]=v;}
        for(int z=0;z<Size;z++)for(int x=0;x<Size;x++){int i=z*Size+x;byte v=WorldTerrain.IsFreshWater(x,z)?(byte)0:(byte)MathF.Round(Math.Clamp(1-d[i]/max,0,1)*255);rgba[4*i]=rgba[4*i+1]=rgba[4*i+2]=v;rgba[4*i+3]=255;}
        return Convert.ToBase64String(rgba);
    }
    public sealed record Stats(int Money,int Population,long Tick,int Income,int Residential,int Commercial,int Industrial,int Happiness,int Jobs);
    public sealed record CatalogItem(int Type,int Model,string Name,int Cost,int Unlock);
    public sealed record MeshData(float[] Positions,float[] Normals,float[] Colors,float[] Surface,int[] Indices);
    public sealed record ChunkData(string Key,MeshData Ground,MeshData Objects,MeshData Water);
    public sealed record Frame(Stats Stats,int StartX,int StartZ,ChunkData[] Changed,string[] Removed);
    public sealed record AgentTemplate(MeshData Geometry,float Speed);
    public sealed record TrafficRoute(int[] Cells,float[] Heights);
    public sealed record BudgetData(int[] Taxes,int[] Funding,int Income,int Spending,int Loan,int Happiness,int Jobs);
    [JSInvokable] public BudgetData Budget()=>new(Enum.GetValues<TaxZone>().Select(city.GetTaxRate).ToArray(),Enum.GetValues<BudgetService>().Select(city.GetFunding).ToArray(),city.LastBudget.Income,city.LastBudget.Spending,city.LoanBalance,city.AverageHappiness,city.Jobs);
    [JSInvokable] public AgentTemplate[] Agents(){
        var rng=new Random(942);var list=new List<AgentTemplate>();
        for(int i=0;i<6;i++){var t=VehicleMeshFactory.PickForDistrict(rng,(VehicleCategory)(i%4+1));list.Add(new(FromTemplate(t.Vertices,t.Normals,t.Colors,t.Triangles),t.Speed));}
        for(int i=0;i<4;i++){var t=CitizenMeshFactory.PickForGroup(rng,(CitizenGroup)i);list.Add(new(FromTemplate(t.Vertices,t.Normals,t.Colors,t.Triangles),t.WalkSpeed));}
        return list.ToArray();
    }
    private static MeshData FromTemplate(Vector3[] p,Vector3[] n,Color32[] c,int[] t)=>new(p.SelectMany(v=>new[]{v.x,v.y,v.z}).ToArray(),n.SelectMany(v=>new[]{v.x,v.y,v.z}).ToArray(),c.SelectMany(v=>new[]{v.r/255f,v.g/255f,v.b/255f,v.a/255f}).ToArray(),Array.Empty<float>(),t);
    [JSInvokable] public TrafficRoute[] Routes(int x,int z){
        var roads=new List<int>();for(int a=Math.Max(0,x-22);a<=Math.Min(Size-1,x+22);a++)for(int q=Math.Max(0,z-22);q<=Math.Min(Size-1,z+22);q++)if(Road(a,q)&&city.Roads.GetConnections(a,q)!=RoadConnections.None)roads.Add(a*Size+q);
        var output=new List<TrafficRoute>();if(roads.Count<2)return output.ToArray();var rng=new Random(x*997+z);
        for(int i=0;i<36&&output.Count<16;i++){int a=roads[rng.Next(roads.Count)],q=roads[rng.Next(roads.Count)];var path=new List<int>();if(a==q||!city.Roads.TryFindPath(a/Size,a%Size,q/Size,q%Size,path,3000)||path.Count<3)continue;
            output.Add(new(path.ToArray(),path.Select(p=>city.TryGetBridgeProfile(p/Size,p%Size,out var bp)?bp.Middle+.048f:WorldTerrain.SurfaceY(p/Size,p%Size)+.048f).ToArray()));}
        return output.ToArray();
    }
    private Stats GetStats()=>new(city.Money,city.Population,city.TickCount,city.LastNetIncome,city.ResidentialDemand,city.CommercialDemand,city.IndustrialDemand,city.AverageHappiness,city.Jobs);
    [JSInvokable] public CatalogItem[] Catalog(){
        var list=new List<CatalogItem>{new(1,0,"Đường",100,0),new(2,0,"Khu dân cư",50,0),new(3,0,"Thương mại",50,0),new(4,0,"Công nghiệp",50,0),new(5,0,"Nhà máy điện",1000,0),new(0,0,"Phá bỏ",0,0)};
        foreach(BuildingModel m in Enum.GetValues<BuildingModel>()) { if(m==BuildingModel.Default)continue;var d=BuildingCatalog.Get(m);list.Add(new((int)d.Type,(int)m,d.Name,d.Cost,BuildingCatalog.UnlockPopulation(m))); }
        return list.ToArray();
    }
    [JSInvokable] public Stats NewCity(int style,int seed){WorldTerrain.Use(new MapSpec((MapStyle)Math.Clamp(style,0,2),seed));city=new CitySimulation((uint)Math.Max(1,seed));visible.Clear();return GetStats();}
    [JSInvokable] public Stats Tick(){city.Tick();return GetStats();}
    [JSInvokable] public bool Build(int x,int z,int type,int model)=>Inside(x,z)&&Enum.IsDefined(typeof(CellType),type)&&Enum.IsDefined(typeof(BuildingModel),model)&&city.TrySetCell(x,z,(CellType)type,(BuildingModel)model);
    [JSInvokable] public bool BuildRoad(int x,int z,int tx,int tz)=>BuildRoadTyped(x,z,tx,tz,0);
    [JSInvokable] public bool BuildRoadTyped(int x,int z,int tx,int tz,int road){
        if(!Inside(x,z)||!Inside(tx,tz)||!(road>=0&&road<=3))return false;
        var points=new List<(int X,int Z)>();int dx=Math.Sign(tx-x),dz=Math.Sign(tz-z);
        for(int a=x;;a+=dx){points.Add((a,z));if(a==tx)break;}
        for(int a=z;a!=tz;){a+=dz;points.Add((tx,a));}
        return city.TryBuildRoad(points,(RoadType)road);
    }
    [JSInvokable] public bool Undo()=>city.TryUndoBuild();
    [JSInvokable] public bool Loan()=>city.TryTakeLoan();
    [JSInvokable] public void Tax(int zone,int rate){if(Enum.IsDefined(typeof(TaxZone),zone))city.SetTaxRate((TaxZone)zone,rate);}
    [JSInvokable] public string Save()=>JsonSerializer.Serialize(city.CreateSnapshot(),Json);
    [JSInvokable] public bool Load(string json){try{using var doc=JsonDocument.Parse(json);var root=doc.RootElement;var s=(root.TryGetProperty("city",out var nested)?nested:root).Deserialize<CitySnapshot>(Json);if(!CitySimulation.TryRestore(s,out var restored))return false;city=restored;visible.Clear();return true;}catch{return false;}}
    [JSInvokable] public int Schema()=>CitySimulation.CurrentSchemaVersion;
    [JSInvokable] public float Elevation(int x,int z)=>Inside(x,z)?WorldTerrain.SurfaceY(x,z):0f;
    [JSInvokable] public int[] Start()=>new[]{WorldTerrain.Start.X,WorldTerrain.Start.Z};
    private static bool Inside(int x,int z)=>x>=0&&z>=0&&x<Size&&z<Size;
    private bool Road(int x,int z)=>Inside(x,z)&&city.GetCell(x,z).Type==CellType.Road;
    private int Turn(int x,int z,CityCell c){
        if(c.Model==BuildingModel.Harbor&&CitySimulation.TryHarborFacing(x,z,out int t,out _,out _))return t;
        return Road(x,z+1)?0:Road(x+1,z)?1:Road(x,z-1)?2:Road(x-1,z)?3:(int)(BuildingMeshFactory.Hash(x,z,99)&3);
    }
    private ulong Signature(int cx,int cz){
        ulong hash=14695981039346656037UL;
        unchecked { for(int x=cx*Chunk-1;x<cx*Chunk+Chunk+1;x++)for(int z=cz*Chunk-1;z<cz*Chunk+Chunk+1;z++){if(!Inside(x,z))continue;var c=city.GetCell(x,z);hash=(hash^(uint)c.Type)*1099511628211UL;hash=(hash^(uint)c.Model)*1099511628211UL;hash=(hash^(uint)c.Level)*1099511628211UL;hash=(hash^(uint)BitConverter.SingleToInt32Bits(c.Height))*1099511628211UL;hash=(hash^(uint)city.Roads.GetConnections(x,z))*1099511628211UL;hash=(hash^(uint)c.RoadType)*1099511628211UL;hash=(hash^(uint)c.OneWayExit)*1099511628211UL;}}
        return hash;
    }
    [JSInvokable] public Frame View(int x,int z,int radius){
        x=Math.Clamp(x,0,Size-1);z=Math.Clamp(z,0,Size-1);radius=Math.Clamp(radius,1,4);
        var needed=new HashSet<string>();var changed=new List<ChunkData>();
        for(int cx=Math.Max(0,x/Chunk-radius);cx<=Math.Min(Size/Chunk-1,x/Chunk+radius);cx++)
        for(int cz=Math.Max(0,z/Chunk-radius);cz<=Math.Min(Size/Chunk-1,z/Chunk+radius);cz++){
            string key=$"{cx}:{cz}";needed.Add(key);int near=radius>=3?2:1;bool full=Math.Abs(cx-x/Chunk)<=near&&Math.Abs(cz-z/Chunk)<=near;ulong sig=Signature(cx,cz)^(full?1UL:0UL)^(overlay?(ulong)city.TickCount*127UL:0UL);
            if(visible.TryGetValue(key,out var previous)&&previous==sig)continue;
            changed.Add(Render(cx,cz,key,full));visible[key]=sig;
        }
        var removed=visible.Keys.Where(k=>!needed.Contains(k)).ToArray();foreach(var k in removed)visible.Remove(k);
        return new(GetStats(),WorldTerrain.Start.X,WorldTerrain.Start.Z,changed.ToArray(),removed);
    }
    private ChunkData Render(int cx,int cz,string key,bool full){
        var ground=new MeshBuilder();var objects=new MeshBuilder(true);var water=new MeshBuilder();
        var streets=new NativeSurfaceGeometry(city);
        for(int x=cx*Chunk;x<(cx+1)*Chunk;x++)for(int z=cz*Chunk;z<(cz+1)*Chunk;z++){
            var c=city.GetCell(x,z);float wx=x*4f,wz=z*4f;var center=new Vector3(wx+2,WorldTerrain.SurfaceY(x,z),wz+2);
            if(!WorldTerrain.IsLand(x,z)){
                float shore=0;for(int dx=-2;dx<=2;dx++)for(int dz=-2;dz<=2;dz++)
                    if(WorldTerrain.IsLand(x+dx,z+dz))shore=Math.Max(shore,1f-(Math.Abs(dx)+Math.Abs(dz))/5f);
                byte mask=(byte)(shore*255);
                if(WorldTerrain.SurfaceY(x,z)==0f)water.AddFlatQuad(wx,wz,wx+4,wz+4,-1.05f,new Color32(mask,mask,mask,255));
            }
            streets.Emit(ground,objects,x,z,full,overlay);
            if(c.Level>0 && c.Type!=CellType.Road){
                if(full)BuildingMeshFactory.Build(objects,x,z,c,Turn(x,z,c),center);
                else BuildingMeshFactory.BuildOverview(objects,c,Turn(x,z,c),center);
            }else if(full&&c.Type!=CellType.Empty&&c.Type!=CellType.Road&&city.GetZoneStatus(x,z)==ZoneStatus.WaitingForDevelopment)
                BuildingMeshFactory.BuildGroundwork(objects,x,z,c.Type,Turn(x,z,c),center);
        }
        return new(key,Export(ground),Export(objects),Export(water));
    }
    private static MeshData Export(MeshBuilder b){
        var m=new Mesh();b.ApplyTo(m);
        return new(m.positions.SelectMany(v=>new[]{v.x,v.y,v.z}).ToArray(),m.normalList.SelectMany(v=>new[]{v.x,v.y,v.z}).ToArray(),m.colors.SelectMany(v=>new[]{v.r/255f,v.g/255f,v.b/255f,v.a/255f}).ToArray(),m.uv.SelectMany(v=>new[]{v.x,v.y}).ToArray(),m.triangleList.ToArray());
    }
}
