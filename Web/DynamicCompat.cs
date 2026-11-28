// Browser-side data-only replacement for the small subset of Unity APIs used by the original dynamic systems.
using System;
using System.Collections.Generic;
using XCity;
namespace UnityEngine.Rendering { public enum ShadowCastingMode { Off, On } }
namespace UnityEngine {
 public readonly record struct Vector2Int(int x,int y) { public static Vector2Int operator +(Vector2Int a,Vector2Int b)=>new(a.x+b.x,a.y+b.y); public static Vector2Int operator -(Vector2Int a,Vector2Int b)=>new(a.x-b.x,a.y-b.y); }
 public struct Ray {public Vector3 origin,direction;public Ray(Vector3 o,Vector3 d){origin=o;direction=d;} }
 public struct Bounds {public Vector3 center,size;public Bounds(Vector3 c,Vector3 s){center=c;size=s;}public bool IntersectRay(Ray r,out float distance){float lo=0,hi=float.PositiveInfinity;for(int a=0;a<3;a++){float c=a==0?center.x:a==1?center.y:center.z,s=(a==0?size.x:a==1?size.y:size.z)*.5f,o=a==0?r.origin.x:a==1?r.origin.y:r.origin.z,d=a==0?r.direction.x:a==1?r.direction.y:r.direction.z;if(MathF.Abs(d)<1e-8f){if(o<c-s||o>c+s){distance=0;return false;}continue;}float t0=(c-s-o)/d,t1=(c+s-o)/d;lo=MathF.Max(lo,MathF.Min(t0,t1));hi=MathF.Min(hi,MathF.Max(t0,t1));if(lo>hi){distance=0;return false;}}distance=lo;return true;}}
 public struct Quaternion {
  private System.Numerics.Quaternion q;
  private Quaternion(System.Numerics.Quaternion q){this.q=q;}
  public static Quaternion identity=>new(System.Numerics.Quaternion.Identity);
  public static Quaternion Euler(float x,float y,float z){const float d=MathF.PI/180;var qx=System.Numerics.Quaternion.CreateFromAxisAngle(System.Numerics.Vector3.UnitX,x*d);var qy=System.Numerics.Quaternion.CreateFromAxisAngle(System.Numerics.Vector3.UnitY,y*d);var qz=System.Numerics.Quaternion.CreateFromAxisAngle(System.Numerics.Vector3.UnitZ,z*d);return new(qy*qx*qz);}
  public static Quaternion LookRotation(Vector3 forward,Vector3 up){var f=forward.normalized;if(f.sqrMagnitude<1e-8f)return identity;var r=Vector3.Cross(up,f).normalized;if(r.sqrMagnitude<1e-8f)r=Vector3.right;var u=Vector3.Cross(f,r);var m=new System.Numerics.Matrix4x4(r.x,r.y,r.z,0,u.x,u.y,u.z,0,f.x,f.y,f.z,0,0,0,0,1);return new(System.Numerics.Quaternion.CreateFromRotationMatrix(m));}
  public static Quaternion operator *(Quaternion a,Quaternion b)=>new(a.q*b.q);
  public static Vector3 operator *(Quaternion a,Vector3 b){var v=System.Numerics.Vector3.Transform(new(b.x,b.y,b.z),a.q);return new(v.X,v.Y,v.Z);}
 }
 public sealed class Material {}
 public sealed class Transform {public readonly List<GameObject> Children=new();internal GameObject Owner;internal Transform Parent;public void SetParent(Transform p,bool worldPositionStays){Parent?.Children.Remove(Owner);Parent=p;p?.Children.Add(Owner);}}
 public sealed class MeshFilter {public Mesh sharedMesh;}
 public sealed class MeshRenderer {public Material sharedMaterial;public Rendering.ShadowCastingMode shadowCastingMode;public bool receiveShadows;}
 public sealed class GameObject {
  public readonly string name; public readonly Transform transform;public bool activeSelf=true;public MeshFilter Filter;
  public GameObject(string n){name=n;transform=new(){Owner=this};}
  public T AddComponent<T>() where T:new(){var value=new T();if(value is MeshFilter f)Filter=f;return value;}
  public void SetActive(bool v)=>activeSelf=v;
 }
}
namespace XCity {
 internal sealed class BuildingChunkRenderer {
  private static readonly int[] dx={0,1,0,-1},dz={1,0,-1,0};private readonly Action<int,int> refresh;public BuildingChunkRenderer(Action<int,int> r){refresh=r;}public void SetConstructionFilter(Func<int,int,bool> f){}public void RefreshCell(int x,int z)=>refresh(x,z);
  internal static int PickQuarterTurns(CitySimulation city,int x,int z){if(city.GetCell(x,z).Model==BuildingModel.Harbor&&CitySimulation.TryHarborFacing(x,z,out int t,out _,out _))return t;for(int i=0;i<4;i++){int a=x+dx[i],b=z+dz[i];if(a>=0&&a<512&&b>=0&&b<512&&city.GetCell(a,b).Type==CellType.Road)return i;}return (int)(BuildingMeshFactory.Hash(x,z,99)&3u);}
 }
 internal static partial class CityChunkRenderer {
 internal static void ApplyRoadGrade(CitySimulation city,UnityEngine.Vector2Int cell,float cellSize,ref UnityEngine.Vector3 position,ref UnityEngine.Vector3 tangent){
 if(!city.TryGetBridgeProfile(cell.x,cell.y,out BridgeProfile bridge)){RoadGrade grade=city.GetRoadGrade(cell.x,cell.y);float u=position.x/cellSize-cell.x-.5f,v=position.z/cellSize-cell.y-.5f,surface=grade.Sample(u,v);position.y+=surface;if(grade.IsRamp){const float step=.01f;float ahead=grade.Sample(u+tangent.x*step,v+tangent.z*step);tangent.y+=(ahead-surface)/(cellSize*step);}return;}bool xAxis=bridge.Axis==CitySimulation.BridgeAlongX;float progress=Math.Clamp(xAxis?position.x/cellSize-cell.x:position.z/cellSize-cell.y,0,1);position.y+=bridge.HeightAt(progress);tangent.y+=(xAxis?tangent.x:tangent.z)*bridge.SlopeAt(progress)/cellSize;
 }
 }
}