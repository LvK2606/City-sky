using Microsoft.JSInterop;
using System.Text.Json;
using UnityEngine;
using XCity;
namespace CitySky;
public sealed record MeshData(float[] Positions,float[] Normals,float[] Colors,int[] Indices,float[] Surfaces);
public static partial class Bridge {
 static CitySimulation city;
 static readonly JsonSerializerOptions Json=new(){IncludeFields=true};
 static readonly HashSet<int> dirty=new();
 static void Attach(CitySimulation next){city=next;dirty.Clear();city.CellChanged+=(x,z)=>{for(int dx=-1;dx<=1;dx++)for(int dz=-1;dz<=1;dz++){int a=x+dx,b=z+dz;if(a>=0&&a<512&&b>=0&&b<512)dirty.Add((a/8)*64+b/8);}};}
 [JSInvokable] public static object NewGame(int style,int seed,bool preview){WorldTerrain.Use(new MapSpec((MapStyle)style,seed));Attach(preview?XCityPreviewCity.Create():new CitySimulation(unchecked((uint)seed)));var s=WorldTerrain.Start;return new{ x=s.X,z=s.Z,grid=512,cell=4 };}
 [JSInvokable] public static object Catalog()=>Enum.GetValues<BuildingModel>().Where(x=>x!=BuildingModel.Default).Select(x=>{var c=BuildingCatalog.Get(x);return new{model=(int)x,type=(int)c.Type,name=c.Name,cost=c.Cost,unlock=BuildingCatalog.UnlockPopulation(x)};}).ToArray();
 [JSInvokable] public static object State()=>new{money=city.Money,population=city.Population,tick=city.TickCount,net=city.LastNetIncome, residential=city.ResidentialDemand,commercial=city.CommercialDemand,industrial=city.IndustrialDemand,happiness=city.AverageHappiness,employment=city.EmploymentPercent,loan=city.LoanBalance,taxes=Enum.GetValues<TaxZone>().Select(city.GetTaxRate).ToArray(),funding=Enum.GetValues<BudgetService>().Select(city.GetFunding).ToArray()};
 [JSInvokable] public static int[] Dirty(){var r=dirty.ToArray();dirty.Clear();return r;}
 [JSInvokable] public static void Tick()=>city.Tick();
 [JSInvokable] public static bool Undo()=>city.TryUndoBuild();
 [JSInvokable] public static bool Loan()=>city.TryTakeLoan();
 [JSInvokable] public static void Tax(int zone,int rate)=>city.SetTaxRate((TaxZone)zone,rate);
 [JSInvokable] public static void Funding(int service,int rate)=>city.SetFunding((BudgetService)service,rate);
 [JSInvokable] public static string Save()=>JsonSerializer.Serialize(city.CreateSnapshot(),Json);
 [JSInvokable] public static bool Load(string json){try{var s=JsonSerializer.Deserialize<CitySnapshot>(json,Json);if(!CitySimulation.TryRestore(s,out var next))return false;Attach(next);return true;}catch{return false;}}
 [JSInvokable] public static bool Build(int x,int z,int x2,int z2,int type,int model,int road,bool bridge){
 if(new[]{x,z,x2,z2}.Any(a=>a<0||a>=512)||!Enum.IsDefined(typeof(CellType),type)||!Enum.IsDefined(typeof(BuildingModel),model)||road<0||road>3)return false;
 if(bridge)return city.TryBuildBridge(x,z,x2,z2,(RoadType)road);
 if(type==(int)CellType.Road){var points=new List<(int X,int Z)>();int a=x,b=z;points.Add((a,b));while(a!=x2){a+=Math.Sign(x2-a);points.Add((a,b));}while(b!=z2){b+=Math.Sign(z2-b);points.Add((a,b));}return city.TryBuildRoad(points,(RoadType)road);}
 return city.TrySetCell(x,z,(CellType)type,(BuildingModel)model);}
 static int Turn(int x,int z,CityCell cell){if(cell.Model==BuildingModel.Harbor&&CitySimulation.TryHarborFacing(x,z,out int t,out _,out _))return t;int[] dx={0,1,0,-1},dz={1,0,-1,0};for(int i=0;i<4;i++){int a=x+dx[i],b=z+dz[i];if(a>=0&&a<512&&b>=0&&b<512&&city.GetCell(a,b).Type==CellType.Road)return i;}return (int)(BuildingMeshFactory.Hash(x,z,99)&3u);}
 static MeshData Export(MeshBuilder b){var m=new Mesh();b.ApplyTo(m);return new(m.Vertices.SelectMany(v=>new[]{v.x,v.y,v.z}).ToArray(),m.Normals.SelectMany(v=>new[]{v.x,v.y,v.z}).ToArray(),m.Colors.SelectMany(c=>new[]{c.r/255f,c.g/255f,c.b/255f,c.a/255f}).ToArray(),m.Triangles.ToArray(),m.Surface.SelectMany(v=>new[]{v.x,v.y}).ToArray());}
 [JSInvokable] public static MeshData Map(){var b=new MeshBuilder();for(int x=0;x<512;x+=4)for(int z=0;z<512;z+=4){int a=x+2,c=z+2;if(!WorldTerrain.IsLand(a,c))continue;float y=WorldTerrain.SurfaceY(a,c)-.035f;var col=Ground(a,c);b.AddFlatQuad(x*4,z*4,(x+4)*4,(z+4)*4,y,col);}return Export(b);}
 static Color32 Ground(int x,int z){float f=WorldTerrain.Vegetation(x,z);return new((byte)(101+f*29),(byte)(143+f*25),(byte)(91+f*18),255);}
 [JSInvokable] public static MeshData Chunk(int cx,int cz,int lod){var b=new MeshBuilder(true);if(cx<0||cz<0||cx>=64||cz>=64)return Export(b);
 for(int x=cx*8;x<cx*8+8;x++)for(int z=cz*8;z<cz*8+8;z++){
 var cell=city.GetCell(x,z);float y=WorldTerrain.SurfaceY(x,z);float px=x*4,pz=z*4;var center=new Vector3(px+2,y,pz+2);
 if(WorldTerrain.IsLand(x,z)){b.SetFrame(Vector3.zero,0);b.AddFlatQuad(px,pz,px+4,pz+4,y,Ground(x,z));}
 if(cell.Type==CellType.Road){b.SetFrame(Vector3.zero,0);float h=y+.055f;if(city.TryGetBridgeProfile(x,z,out var bp))h=bp.Middle;
 var asphalt=new Color32(72,77,82,255);var curb=new Color32(171,174,167,255);var line=new Color32(231,226,201,255);
 b.AddFlatQuad(px,pz,px+4,pz+4,h,curb);
 var mask=city.Roads.GetConnections(x,z);b.AddFlatQuad(px+.5f,pz+.5f,px+3.5f,pz+3.5f,h+.01f,asphalt);
 if((mask&RoadConnections.West)!=0){b.AddFlatQuad(px,pz+.5f,px+2,pz+3.5f,h+.01f,asphalt);b.AddFlatQuad(px+.18f,pz+1.97f,px+.85f,pz+2.03f,h+.025f,line);}
 if((mask&RoadConnections.East)!=0){b.AddFlatQuad(px+2,pz+.5f,px+4,pz+3.5f,h+.01f,asphalt);b.AddFlatQuad(px+3.15f,pz+1.97f,px+3.82f,pz+2.03f,h+.025f,line);}
 if((mask&RoadConnections.South)!=0){b.AddFlatQuad(px+.5f,pz,px+3.5f,pz+2,h+.01f,asphalt);b.AddFlatQuad(px+1.97f,pz+.18f,px+2.03f,pz+.85f,h+.025f,line);}
 if((mask&RoadConnections.North)!=0){b.AddFlatQuad(px+.5f,pz+2,px+3.5f,pz+4,h+.01f,asphalt);b.AddFlatQuad(px+1.97f,pz+3.15f,px+2.03f,pz+3.82f,h+.025f,line);}
 }else if(cell.Type!=CellType.Empty){int turn=Turn(x,z,cell);if(cell.Level<=0&&cell.Type>=CellType.Residential&&cell.Type<=CellType.Industrial)BuildingMeshFactory.BuildGroundwork(b,x,z,cell.Type,turn,center);else if(lod==0)BuildingMeshFactory.Build(b,x,z,cell,turn,center);else BuildingMeshFactory.BuildOverview(b,cell,turn,center);}
 else if(lod==0&&WorldTerrain.IsLand(x,z)&&WorldTerrain.Vegetation(x,z)>.53f&&BuildingMeshFactory.Hash(x,z,11)%7==0){b.SetFrame(Vector3.zero,0);TreeMeshFactory.AddWildTree(b,center,.75f,BuildingMeshFactory.Hash(x,z,12),WorldTerrain.Vegetation(x,z));}
 }return Export(b);}
}