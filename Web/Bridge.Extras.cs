using Microsoft.JSInterop;
using XCity;
using UnityEngine;
namespace CitySky;
public static partial class Bridge {
 [JSInvokable] public static byte[] Shore(){
 const int n=512;const float max=11f,diag=1.4142135f;var d=new float[n*n];
 for(int z=0;z<n;z++)for(int x=0;x<n;x++)d[z*n+x]=WorldTerrain.IsLand(x,z)?0:max+1;
 for(int z=0;z<n;z++)for(int x=0;x<n;x++){int i=z*n+x;float v=d[i];if(v<=0)continue;if(x>0)v=Math.Min(v,d[i-1]+1);if(z>0){v=Math.Min(v,d[i-n]+1);if(x>0)v=Math.Min(v,d[i-n-1]+diag);if(x<n-1)v=Math.Min(v,d[i-n+1]+diag);}d[i]=v;}
 for(int z=n-1;z>=0;z--)for(int x=n-1;x>=0;x--){int i=z*n+x;float v=d[i];if(v<=0)continue;if(x<n-1)v=Math.Min(v,d[i+1]+1);if(z<n-1){v=Math.Min(v,d[i+n]+1);if(x<n-1)v=Math.Min(v,d[i+n+1]+diag);if(x>0)v=Math.Min(v,d[i+n-1]+diag);}d[i]=v;}
 var rgba=new byte[n*n*4];for(int z=0;z<n;z++)for(int x=0;x<n;x++){int i=z*n+x;byte v=WorldTerrain.IsFreshWater(x,z)?(byte)0:(byte)MathF.Round(Math.Clamp(1-d[i]/max,0,1)*255);rgba[i*4]=v;rgba[i*4+1]=v;rgba[i*4+2]=v;rgba[i*4+3]=255;}return rgba;
 }
 static MeshData ConvertTemplate(Vector3[] p,Vector3[] n,Color32[] c,int[] t)=>new(p.SelectMany(v=>new[]{v.x,v.y,v.z}).ToArray(),n.SelectMany(v=>new[]{v.x,v.y,v.z}).ToArray(),c.SelectMany(v=>new[]{v.r/255f,v.g/255f,v.b/255f,v.a/255f}).ToArray(),t,new float[p.Length*2]);
 [JSInvokable] public static object Fleet(){var rng=new Random(726);var vs=new List<VehicleTemplate>();var cs=new List<CitizenTemplate>();for(int i=0;i<80;i++){var v=VehicleMeshFactory.PickRandom(rng);if(!vs.Contains(v))vs.Add(v);var c=CitizenMeshFactory.PickForGroup(rng,(CitizenGroup)(i%4));if(!cs.Contains(c))cs.Add(c);}return new{vehicles=vs.Select(v=>new{mesh=ConvertTemplate(v.Vertices,v.Normals,v.Colors,v.Triangles),speed=v.Speed,name=v.DisplayName}),citizens=cs.Select(c=>new{mesh=ConvertTemplate(c.Vertices,c.Normals,c.Colors,c.Triangles),speed=c.WalkSpeed})};}
 [JSInvokable] public static object Routes(int x,int z,int seed,int count){var rng=new Random(seed);var roads=city.OccupiedIndices.Where(i=>city.GetCell(i/512,i%512).Type==CellType.Road&&Math.Abs(i/512-x)<35&&Math.Abs(i%512-z)<35).ToArray();var paths=new List<float[]>();if(roads.Length<2)return paths;for(int k=0;k<Math.Min(180,count*6)&&paths.Count<count;k++){int a=roads[rng.Next(roads.Length)],b=roads[rng.Next(roads.Length)];if(a==b)continue;var route=new List<int>();if(!city.Roads.TryFindPath(a/512,a%512,b/512,b%512,route,4000)||route.Count<3)continue;var pos=new List<float>();int idx=a;AddPoint(idx);foreach(int direction in route){idx+=direction==0?-512:direction==1?512:direction==2?-1:1;AddPoint(idx);}void AddPoint(int cellIndex){int xx=cellIndex/512,zz=cellIndex%512;float px=xx*4+2,pz=zz*4+2;pos.Add(px);pos.Add(city.RoadSurfaceY(px,pz,4));pos.Add(pz);}paths.Add(pos.ToArray());}return paths;}
 [JSInvokable] public static object Inspect(int x,int z){if(x<0||z<0||x>=512||z>=512)return null;var c=city.GetCell(x,z);return new{type=c.Type.ToString(),model=c.Model.ToString(),level=c.Level,landValue=city.GetLandValue(x,z),water=city.HasWater(x,z),sewage=city.HasSewage(x,z),happiness=city.GetHappiness(x,z),traffic=city.GetTrafficLoad(x,z)};}
}