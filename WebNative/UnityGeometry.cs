// Narrow, web-only compatibility layer. Original geometry sources are linked unchanged.
using System;
using System.Collections.Generic;
using System.Linq;
namespace UnityEngine {
    public struct Vector2 { public float x,y; public Vector2(float x,float y){this.x=x;this.y=y;} }
    public struct Vector3 {
        public float x,y,z;
        public Vector3(float x,float y,float z){this.x=x;this.y=y;this.z=z;}
        public static Vector3 zero=>new(0,0,0); public static Vector3 up=>new(0,1,0);
        public static Vector3 down=>new(0,-1,0); public static Vector3 right=>new(1,0,0);
        public static Vector3 left=>new(-1,0,0); public static Vector3 forward=>new(0,0,1); public static Vector3 back=>new(0,0,-1);
        public float sqrMagnitude=>x*x+y*y+z*z; public float magnitude=>MathF.Sqrt(sqrMagnitude);
        public Vector3 normalized=>Normalize(this);
        public static Vector3 Normalize(Vector3 v)=>v.magnitude>1e-5f?v/v.magnitude:zero;
        public static Vector3 Cross(Vector3 a,Vector3 b)=>new(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
        public static float Dot(Vector3 a,Vector3 b)=>a.x*b.x+a.y*b.y+a.z*b.z;
        public static Vector3 Lerp(Vector3 a,Vector3 b,float t)=>a+(b-a)*Math.Clamp(t,0f,1f);
        public static Vector3 operator +(Vector3 a,Vector3 b)=>new(a.x+b.x,a.y+b.y,a.z+b.z);
        public static Vector3 operator -(Vector3 a,Vector3 b)=>new(a.x-b.x,a.y-b.y,a.z-b.z);
        public static Vector3 operator -(Vector3 a)=>new(-a.x,-a.y,-a.z);
        public static Vector3 operator *(Vector3 a,float b)=>new(a.x*b,a.y*b,a.z*b);
        public static Vector3 operator *(float b,Vector3 a)=>a*b;
        public static Vector3 operator /(Vector3 a,float b)=>new(a.x/b,a.y/b,a.z/b);
    }
    public struct Color32 {
        public byte r,g,b,a; public Color32(byte r,byte g,byte b,byte a){this.r=r;this.g=g;this.b=b;this.a=a;}
        public static Color32 Lerp(Color32 x,Color32 y,float t) {
            t=Math.Clamp(t,0f,1f); return new((byte)(x.r+(y.r-x.r)*t),(byte)(x.g+(y.g-x.g)*t),(byte)(x.b+(y.b-x.b)*t),(byte)(x.a+(y.a-x.a)*t));
        }
    }
    public static class Mathf {
        public const float PI=MathF.PI;
        public static float Clamp(float v,float a,float b)=>Math.Clamp(v,a,b);
        public static int Clamp(int v,int a,int b)=>Math.Clamp(v,a,b);
        public static float Max(float a,float b)=>MathF.Max(a,b); public static int Max(int a,int b)=>Math.Max(a,b);
        public static float Min(float a,float b)=>MathF.Min(a,b); public static int Min(int a,int b)=>Math.Min(a,b);
        public static float Sin(float a)=>MathF.Sin(a); public static float Cos(float a)=>MathF.Cos(a); public static float Abs(float a)=>MathF.Abs(a);
        public static float Clamp01(float v)=>Math.Clamp(v,0f,1f);
        public static float Round(float v)=>MathF.Round(v);
        public static float InverseLerp(float a,float b,float v)=>a==b?0:Clamp01((v-a)/(b-a));
        public static float Lerp(float a,float b,float t)=>a+(b-a)*Math.Clamp(t,0f,1f);
        public static int RoundToInt(float x)=>(int)MathF.Round(x,MidpointRounding.ToEven);
    }
    public struct Vector2Int { public int x,y; public Vector2Int(int x,int y){this.x=x;this.y=y;} }
    public static class Object { public static void Destroy(object value){} }
    public static class Debug { public static void LogError(object message)=>System.Console.Error.WriteLine(message); }
    public sealed class Mesh {
        public Rendering.IndexFormat indexFormat;
        internal List<Vector3> positions=new(),normalList=new(); internal List<Color32> colors=new();
        internal List<Vector2> uv=new(); internal List<int> triangleList=new();
        public Vector3[] vertices=>positions.ToArray();public Vector3[] normals=>normalList.ToArray();public Color32[] colors32=>colors.ToArray();public int[] triangles=>triangleList.ToArray();
        public void Clear(){positions.Clear();normalList.Clear();colors.Clear();uv.Clear();triangleList.Clear();}
        public void SetVertices(List<Vector3> v)=>positions=new(v);
        public void SetNormals(List<Vector3> v)=>normalList=new(v);
        public void SetColors(List<Color32> v)=>colors=new(v);
        public void SetUVs(int channel,List<Vector2> v)=>uv=new(v);
        public void SetTriangles(List<int> v,int submesh)=>triangleList=new(v);
        public void RecalculateBounds(){}
    }
}
namespace UnityEngine.Rendering { public enum IndexFormat { UInt16,UInt32 } }
namespace XCity { internal static class CityChunkRenderer { internal const float BuildingBase=0.1f; internal const float RoadY=0.048f; } }
