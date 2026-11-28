// Minimal independent math / mesh data adapter. Not the Unity runtime.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
namespace UnityEngine.Rendering { public enum IndexFormat { UInt16,UInt32 } }
namespace UnityEngine {
 public struct Vector2 { public float x,y; public Vector2(float x,float y){this.x=x;this.y=y;} }
 public struct Vector3 {
  public float x,y,z; public Vector3(float x,float y,float z){this.x=x;this.y=y;this.z=z;}
  public static Vector3 zero=>new(0,0,0); public static Vector3 one=>new(1,1,1); public static Vector3 up=>new(0,1,0); public static Vector3 down=>new(0,-1,0); public static Vector3 right=>new(1,0,0); public static Vector3 left=>new(-1,0,0); public static Vector3 forward=>new(0,0,1); public static Vector3 back=>new(0,0,-1);
  public float sqrMagnitude=>x*x+y*y+z*z; public float magnitude=>MathF.Sqrt(sqrMagnitude); public Vector3 normalized=>Normalize(this);
  public static Vector3 Normalize(Vector3 v){float m=v.magnitude;return m>1e-5f?v/m:zero;}
  public void Normalize(){this=Normalize(this);}
  public static Vector3 operator +(Vector3 a,Vector3 b)=>new(a.x+b.x,a.y+b.y,a.z+b.z);
  public static Vector3 operator -(Vector3 a,Vector3 b)=>new(a.x-b.x,a.y-b.y,a.z-b.z);
  public static Vector3 operator -(Vector3 a)=>new(-a.x,-a.y,-a.z);
  public static Vector3 operator *(Vector3 a,float b)=>new(a.x*b,a.y*b,a.z*b);
  public static Vector3 operator *(float b,Vector3 a)=>a*b;
  public static Vector3 operator /(Vector3 a,float b)=>new(a.x/b,a.y/b,a.z/b);
  public static float Distance(Vector3 a,Vector3 b)=>(a-b).magnitude; public static float Dot(Vector3 a,Vector3 b)=>a.x*b.x+a.y*b.y+a.z*b.z;
  public static Vector3 Cross(Vector3 a,Vector3 b)=>new(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
  public static Vector3 Lerp(Vector3 a,Vector3 b,float t)=>a+(b-a)*Math.Clamp(t,0,1);
 }
 public struct Color32 { public byte r,g,b,a; public Color32(byte r,byte g,byte b,byte a){this.r=r;this.g=g;this.b=b;this.a=a;} public static Color32 Lerp(Color32 x,Color32 y,float t){t=Math.Clamp(t,0,1);return new((byte)(x.r+(y.r-x.r)*t),(byte)(x.g+(y.g-x.g)*t),(byte)(x.b+(y.b-x.b)*t),(byte)(x.a+(y.a-x.a)*t));} }
 public static class Mathf {
  public const float PI=MathF.PI; public const float Rad2Deg=180f/MathF.PI; public const float Deg2Rad=MathF.PI/180f; public static int CeilToInt(float x)=>(int)MathF.Ceiling(x); public static int FloorToInt(float x)=>(int)MathF.Floor(x); public static float Pow(float a,float b)=>MathF.Pow(a,b); public static float Atan2(float a,float b)=>MathF.Atan2(a,b); public static float Repeat(float t,float len)=>Math.Clamp(t-MathF.Floor(t/len)*len,0,len); public static float MoveTowards(float a,float b,float d)=>MathF.Abs(b-a)<=d?b:a+MathF.Sign(b-a)*d; public static float DeltaAngle(float a,float b){float x=Repeat(b-a,360);return x>180?x-360:x;} public static float MoveTowardsAngle(float a,float b,float d)=>a+MoveTowards(0,DeltaAngle(a,b),d); public static float SmoothStep(float a,float b,float t){t=Clamp01(t);return a+(b-a)*t*t*(3-2*t);} public static float Clamp01(float x)=>Math.Clamp(x,0,1); public static float InverseLerp(float a,float b,float x)=>a==b?0:Clamp01((x-a)/(b-a)); public static float Sin(float x)=>MathF.Sin(x); public static float Cos(float x)=>MathF.Cos(x); public static float Abs(float x)=>MathF.Abs(x); public static int Abs(int x)=>Math.Abs(x); public static float Max(float a,float b)=>MathF.Max(a,b); public static int Max(int a,int b)=>Math.Max(a,b); public static float Min(float a,float b)=>MathF.Min(a,b); public static int Min(int a,int b)=>Math.Min(a,b); public static float Clamp(float a,float b,float c)=>Math.Clamp(a,b,c); public static int Clamp(int a,int b,int c)=>Math.Clamp(a,b,c); public static int RoundToInt(float a)=>(int)MathF.Round(a); public static float Lerp(float a,float b,float t)=>a+(b-a)*Math.Clamp(t,0,1); }
 public sealed class Mesh {
  public Rendering.IndexFormat indexFormat; public List<Vector3> Vertices=new(),Normals=new(); public List<Color32> Colors=new(); public List<int> Triangles=new(); public List<Vector2> Surface=new();
  public string name; public Bounds bounds;
  private bool dynamic; private Vector3[] vp,np; private Color32[] cp; private int[] ip;
  public int PositionVersion {get;private set;} public int ColorVersion {get;private set;} public int IndexVersion {get;private set;}
  public void MarkDynamic()=>dynamic=true;
  public ReadOnlySpan<Vector3> PositionSpan=>vp!=null?vp:CollectionsMarshal.AsSpan(Vertices);
  public ReadOnlySpan<Vector3> NormalSpan=>np!=null?np:CollectionsMarshal.AsSpan(Normals);
  public ReadOnlySpan<Color32> ColorSpan=>cp!=null?cp:CollectionsMarshal.AsSpan(Colors);
  public ReadOnlySpan<int> IndexSpan=>ip!=null?ip:CollectionsMarshal.AsSpan(Triangles);
  public Vector3[] vertices{get=>PositionSpan.ToArray();set{if(dynamic)vp=value;else Vertices=new(value);PositionVersion++;}}
  public Vector3[] normals{get=>NormalSpan.ToArray();set{if(dynamic)np=value;else Normals=new(value);PositionVersion++;}}
  public Color32[] colors32{get=>ColorSpan.ToArray();set{if(dynamic)cp=value;else Colors=new(value);ColorVersion++;}}
  public int[] triangles{get=>IndexSpan.ToArray();set{if(dynamic)ip=value;else Triangles=new(value);IndexVersion++;}}
  public void Clear(){vp=null;np=null;cp=null;ip=null;Vertices.Clear();Normals.Clear();Colors.Clear();Triangles.Clear();Surface.Clear();PositionVersion++;ColorVersion++;IndexVersion++;}
  public void SetVertices(List<Vector3> x){vp=null;Vertices=new(x);PositionVersion++;}public void SetNormals(List<Vector3> x){np=null;Normals=new(x);PositionVersion++;}public void SetColors(List<Color32> x){cp=null;Colors=new(x);ColorVersion++;}public void SetUVs(int channel,List<Vector2> x)=>Surface=new(x);public void SetTriangles(List<int> x,int submesh){ip=null;Triangles=new(x);IndexVersion++;}public void RecalculateBounds(){}
 }
 public static class Object {public static void Destroy(object o){if(o is GameObject g){g.transform.Parent?.Children.Remove(g);g.SetActive(false);}} }
 public static class Debug { public static void LogError(object value)=>Console.Error.WriteLine(value); }
}
namespace XCity { internal static partial class CityChunkRenderer { internal const float BuildingBase=0.1f; internal const float RoadY=0.048f; } }