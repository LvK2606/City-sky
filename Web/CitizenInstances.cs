using System.Diagnostics;
using System.IO;
using UnityEngine;
using XCity;
namespace CitySky;
// Experimental citizen-only rigid-part instancing. Keep the original CPU renderer selectable.
internal static class CitizenInstances {
 public static bool Enabled,Verify;
 internal readonly record struct Pose(Vector3 X,Vector3 Y,Vector3 Z,Vector3 T){
  public static Pose Make(Vector3 world,Quaternion q,Vector3 pivot){
   var x=q*Vector3.right;var y=q*Vector3.up;var z=q*Vector3.forward;
   return new(x,y,z,world-q*pivot);
  }
  public Vector3 Direction(Vector3 v)=>X*v.x+Y*v.y+Z*v.z;
  public Vector3 Point(Vector3 v)=>T+Direction(v);
  public void Append(List<float> m){m.Add(X.x);m.Add(X.y);m.Add(X.z);m.Add(0);m.Add(Y.x);m.Add(Y.y);m.Add(Y.z);m.Add(0);m.Add(Z.x);m.Add(Z.y);m.Add(Z.z);m.Add(0);m.Add(T.x);m.Add(T.y);m.Add(T.z);m.Add(1);}
 }
 sealed class Part {
  public int Id,Kind;public Vector3[] V,N;public Color32[] C;public int[] I;
  public List<float> Matrices=new();public bool Sent;
 }
 static readonly Dictionary<CitizenTemplate,Part[]> templates=new();
 static readonly List<Part> parts=new();
 static int agents,checkedVertices,frames;static float maxPositionError,maxNormalError;static int bytes;
 public static void Reset(){templates.Clear();parts.Clear();agents=checkedVertices=frames=bytes=0;maxPositionError=maxNormalError=0;}
 public static void Begin(){if(!Enabled)return;agents=0;foreach(var p in parts)p.Matrices.Clear();frames++;}
 static Part[] Register(CitizenTemplate t){
  if(templates.TryGetValue(t,out var cached))return cached;
  var all=new Part[7];var map=new int[t.Vertices.Length];
  for(int k=0;k<7;k++){
   var v=new List<Vector3>();var n=new List<Vector3>();var c=new List<Color32>();var ix=new List<int>();
   for(int i=0;i<t.Vertices.Length;i++)if(t.PartIds[i]==k){map[i]=v.Count;v.Add(t.Vertices[i]);n.Add(t.Normals[i]);c.Add(t.Colors[i]);}
   for(int i=0;i<t.Triangles.Length;i+=3){
    int a=t.Triangles[i],b=t.Triangles[i+1],d=t.Triangles[i+2];if(t.PartIds[a]!=k)continue;
    if(t.PartIds[b]!=k||t.PartIds[d]!=k)throw new InvalidOperationException("Citizen triangle crosses rigid parts");
    ix.Add(map[a]);ix.Add(map[b]);ix.Add(map[d]);
   }
   if(v.Count==0)continue;
   var part=new Part{Id=parts.Count,Kind=k,V=v.ToArray(),N=n.ToArray(),C=c.ToArray(),I=ix.ToArray()};all[k]=part;parts.Add(part);
  }
  if(all.Where(x=>x!=null).Sum(x=>x.I.Length)!=t.Triangles.Length||all.Where(x=>x!=null).Sum(x=>x.V.Length)!=t.Vertices.Length)throw new InvalidOperationException("Citizen template partition changed geometry");
  templates.Add(t,all);return all;
 }
 public static Pose[] Capture(CitizenTemplate t,Vector3 root,Quaternion rootRot,Vector3 torso,Quaternion torsoRot,Vector3 head,Quaternion headRot,Vector3 la,Quaternion laRot,Vector3 ra,Quaternion raRot,Vector3 ll,Quaternion llRot,Vector3 rl,Quaternion rlRot){
  var p=t.Pivots;var poses=new[]{Pose.Make(torso,torsoRot,p[0]),Pose.Make(head,headRot,p[1]),Pose.Make(la,laRot,p[2]),Pose.Make(ra,raRot,p[3]),Pose.Make(ll,llRot,p[4]),Pose.Make(rl,rlRot,p[5]),Pose.Make(root,rootRot,Vector3.zero)};
  var batch=Register(t);for(int i=0;i<7;i++)if(batch[i]!=null)poses[i].Append(batch[i].Matrices);agents++;return poses;
 }
 public static void Compare(CitizenTemplate t,Pose[] p,Vector3[] v,Vector3[] n,int offset){
  for(int i=0;i<t.Vertices.Length;i++){
   int k=t.PartIds[i];var x=p[k].Point(t.Vertices[i]);var y=k==6?t.Normals[i]:p[k].Direction(t.Normals[i]);
   maxPositionError=MathF.Max(maxPositionError,(x-v[offset+i]).magnitude);maxNormalError=MathF.Max(maxNormalError,(y-n[offset+i]).magnitude);checkedVertices++;
  }
 }
 public static byte[] Packet(bool visible){
  using var stream=new MemoryStream();using var w=new BinaryWriter(stream);
  w.Write(0x43494E31);w.Write(visible?parts.Count(p=>p.Matrices.Count>0):0);
  if(visible)foreach(var p in parts){if(p.Matrices.Count==0)continue;
   w.Write(p.Id);w.Write(p.Kind);w.Write(p.Sent?0:1);w.Write(p.V.Length);w.Write(p.I.Length);w.Write(p.Matrices.Count/16);
   if(!p.Sent){foreach(var v in p.V){w.Write(v.x);w.Write(v.y);w.Write(v.z);}foreach(var n in p.N){w.Write(n.x);w.Write(n.y);w.Write(n.z);}foreach(var c in p.C){w.Write(c.r);w.Write(c.g);w.Write(c.b);w.Write(c.a);}foreach(int i in p.I)w.Write(i);p.Sent=true;}
   foreach(float x in p.Matrices)w.Write(x);
  }
  var data=stream.ToArray();bytes=data.Length;return data;
 }
 public static object Stats()=>new{enabled=Enabled,verify=Verify,agents,templates=templates.Count,groups=parts.Count,frames,checkedVertices,maxPositionError,maxNormalError,bytes,sourceVertices=parts.Sum(p=>p.V.Length*(p.Matrices.Count/16)),sourceTriangles=parts.Sum(p=>p.I.Length/3*(p.Matrices.Count/16))};
}
