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
 static void Attach(CitySimulation next){ShutdownDynamics();city=next;dirty.Clear();city.CellChanged+=(x,z)=>{for(int dx=-1;dx<=1;dx++)for(int dz=-1;dz<=1;dz++){int a=x+dx,b=z+dz;if(a>=0&&a<512&&b>=0&&b<512)dirty.Add((a/8)*64+b/8);}};InitDynamics();}
 [JSInvokable] public static object NewGame(int style,int seed,bool preview){if(!Enum.IsDefined(typeof(MapStyle),style))throw new ArgumentOutOfRangeException(nameof(style));WorldTerrain.Use(new MapSpec((MapStyle)style,seed));Attach(preview?XCityPreviewCity.Create():new CitySimulation(unchecked((uint)seed)));var s=WorldTerrain.Start;return new{ x=s.X,z=s.Z,grid=512,cell=4 };}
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
 static MeshData Export(MeshBuilder b){var m=new Mesh();b.ApplyTo(m);int n=m.Vertices.Count;float[] p=new float[n*3],norm=new float[n*3],c=new float[n*4],s=new float[n*2];for(int i=0;i<n;i++){var v=m.Vertices[i];var w=m.Normals[i];var k=m.Colors[i];p[3*i]=v.x;p[3*i+1]=v.y;p[3*i+2]=v.z;norm[3*i]=w.x;norm[3*i+1]=w.y;norm[3*i+2]=w.z;c[4*i]=k.r/255f;c[4*i+1]=k.g/255f;c[4*i+2]=k.b/255f;c[4*i+3]=k.a/255f;if(i<m.Surface.Count){s[2*i]=m.Surface[i].x;s[2*i+1]=m.Surface[i].y;}}return new(p,norm,c,m.Triangles.ToArray(),s);}
 [JSInvokable] public static MeshData Map(){var b=new MeshBuilder();for(int x=0;x<512;x+=4)for(int z=0;z<512;z+=4){int a=x+2,c=z+2;if(!WorldTerrain.IsLand(a,c))continue;float y=WorldTerrain.SurfaceY(a,c)-.035f;var col=Ground(a,c);b.AddFlatQuad(x*4,z*4,(x+4)*4,(z+4)*4,y,col);}return Export(b);}
 static Color32 Ground(int x,int z)=>GroundPort.Natural(x,z);
 static bool infoView;
 [JSInvokable] public static void InfoView(bool enabled){infoView=enabled;for(int i=0;i<4096;i++)dirty.Add(i);}
 [JSInvokable] public static MeshData Chunk(int cx,int cz,int lod){var b=new MeshBuilder(true);if(cx<0||cz<0||cx>=64||cz>=64)return Export(b);var ground=new GroundPort(city,b,infoView);
 for(int x=cx*8;x<cx*8+8;x++)for(int z=cz*8;z<cz*8+8;z++){
 ground.Cell(x,z,lod==0);
 var cell=city.GetCell(x,z);if(cell.Type==CellType.Empty||cell.Type==CellType.Road||!WorldTerrain.IsLand(x,z)||construction?.IsSiteActive(x,z)==true)continue;
 var center=new Vector3((x+.5f)*4,WorldTerrain.SurfaceY(x,z),(z+.5f)*4);int turn=Turn(x,z,cell);
 if(cell.Level<=0&&cell.Type>=CellType.Residential&&cell.Type<=CellType.Industrial)BuildingMeshFactory.BuildGroundwork(b,x,z,cell.Type,turn,center);
 else if(lod==0)BuildingMeshFactory.Build(b,x,z,cell,turn,center);else BuildingMeshFactory.BuildOverview(b,cell,turn,center);
 }return Export(b);}
}
