using System.Diagnostics;
using System.IO;
using System.Buffers.Binary;
using System.Runtime.InteropServices;
using UnityEngine;
using XCity;
namespace CitySky;
// Experimental vehicle-only rigid-part instancing. Keep the original CPU renderer selectable.
internal static class VehicleInstances {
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
 static readonly Dictionary<(VehicleTemplate,int),Part[]> templates=new();
 static readonly List<Part> parts=new();
 static int agents,checkedVertices,frames;static float maxPositionError,maxNormalError;static int bytes;
 public static void Reset(){templates.Clear();parts.Clear();agents=checkedVertices=frames=bytes=0;maxPositionError=maxNormalError=0;colorMismatch=0;}
 public static void Begin(){if(!Enabled)return;agents=0;foreach(var p in parts)p.Matrices.Clear();frames++;}
 static Part[] Register(VehicleTemplate t,int strobe,Color32 dim){
  if(templates.TryGetValue((t,strobe),out var cached))return cached;
  var all=new Part[14];var map=new int[t.Vertices.Length];
  for(int k=0;k<14;k++){
   var v=new List<Vector3>();var n=new List<Vector3>();var c=new List<Color32>();var ix=new List<int>();
   for(int i=0;i<t.Vertices.Length;i++)if(t.PartIds[i]==k){map[i]=v.Count;v.Add(t.Vertices[i]);n.Add(t.Normals[i]);c.Add(t.HasEmergencyLights&&k==5?(strobe==0?t.StrobeLeftColor:dim):t.HasEmergencyLights&&k==6?(strobe==1?t.StrobeRightColor:dim):t.Colors[i]);}
   for(int i=0;i<t.Triangles.Length;i+=3){
    int a=t.Triangles[i],b=t.Triangles[i+1],d=t.Triangles[i+2];if(t.PartIds[a]!=k)continue;
    if(t.PartIds[b]!=k||t.PartIds[d]!=k)throw new InvalidOperationException("Vehicle triangle crosses rigid parts");
    ix.Add(map[a]);ix.Add(map[b]);ix.Add(map[d]);
   }
   if(v.Count==0)continue;
   var part=new Part{Id=parts.Count,Kind=k,V=v.ToArray(),N=n.ToArray(),C=c.ToArray(),I=ix.ToArray()};all[k]=part;parts.Add(part);
  }
  if(all.Where(x=>x!=null).Sum(x=>x.I.Length)!=t.Triangles.Length||all.Where(x=>x!=null).Sum(x=>x.V.Length)!=t.Vertices.Length)throw new InvalidOperationException("Vehicle template partition changed geometry");
  templates.Add((t,strobe),all);return all;
 }
 public static Pose[] Capture(VehicleTemplate t,Vector3 pos,Quaternion pathRot,Quaternion bodyRot,Vector3 bodyOffset,Quaternion front,Quaternion rear,Vector3 kingpin,Vector3 worldKingpin,Quaternion trailerPath,Quaternion trailerBody,Quaternion trailerWheel,int strobe,Color32 dim){
  var poses=new Pose[14];var pivots=t.PartPivots;
  for(int k=0;k<14;k++){
   if((k>=1&&k<=4)||k==7||k==8){var pivot=pivots[k];poses[k]=Pose.Make(pos+pathRot*pivot,k<=2?front:rear,pivot);}
   else if(k==9&&t.HasTrailer)poses[k]=Pose.Make(worldKingpin+bodyOffset,trailerBody,kingpin);
   else if(k>=10&&t.HasTrailer){var pivot=pivots[k];poses[k]=Pose.Make(worldKingpin+trailerPath*(pivot-kingpin),trailerWheel,pivot);}
   else poses[k]=Pose.Make(pos+bodyOffset,bodyRot,Vector3.zero);
  }
  var batch=Register(t,t.HasEmergencyLights?strobe:0,dim);for(int k=0;k<14;k++)if(batch[k]!=null)poses[k].Append(batch[k].Matrices);agents++;return poses;
 }
 static int colorMismatch;
 public static void Compare(VehicleTemplate t,Pose[] p,Vector3[] v,Vector3[] n,Color32[] c,int offset,int strobe,Color32 dim){
  for(int i=0;i<t.Vertices.Length;i++){
   int k=t.PartIds[i];var x=p[k].Point(t.Vertices[i]);var y=p[k].Direction(t.Normals[i]);
   maxPositionError=MathF.Max(maxPositionError,(x-v[offset+i]).magnitude);maxNormalError=MathF.Max(maxNormalError,(y-n[offset+i]).magnitude);checkedVertices++;
   var col=t.HasEmergencyLights&&k==5?(strobe==0?t.StrobeLeftColor:dim):t.HasEmergencyLights&&k==6?(strobe==1?t.StrobeRightColor:dim):t.Colors[i];
   var actual=c[offset+i];if(col.r!=actual.r||col.g!=actual.g||col.b!=actual.b||col.a!=actual.a)colorMismatch++;
  }
 }
 public static byte[] Packet(bool visible){
  int count=0,size=8;
  if(visible)foreach(var p in parts){if(p.Matrices.Count==0)continue;count++;size=checked(size+24+p.Matrices.Count*4+(p.Sent?0:p.V.Length*28+p.I.Length*4));}
  var data=new byte[size];int offset=0;
  void Int(int x){BinaryPrimitives.WriteInt32LittleEndian(data.AsSpan(offset,4),x);offset+=4;}
  void Copy(ReadOnlySpan<byte> x){x.CopyTo(data.AsSpan(offset));offset+=x.Length;}
  Int(0x43494E31);Int(count);
  if(visible)foreach(var p in parts){if(p.Matrices.Count==0)continue;
   Int(p.Id);Int(p.Kind);Int(p.Sent?0:1);Int(p.V.Length);Int(p.I.Length);Int(p.Matrices.Count/16);
   if(!p.Sent){Copy(MemoryMarshal.AsBytes(p.V.AsSpan()));Copy(MemoryMarshal.AsBytes(p.N.AsSpan()));Copy(MemoryMarshal.AsBytes(p.C.AsSpan()));Copy(MemoryMarshal.AsBytes(p.I.AsSpan()));p.Sent=true;}
   Copy(MemoryMarshal.AsBytes(CollectionsMarshal.AsSpan(p.Matrices)));
  }
  if(offset!=size)throw new InvalidOperationException("Instance packet size mismatch");bytes=size;return data;
 }
 public static object Stats()=>new{enabled=Enabled,verify=Verify,agents,templates=templates.Count,groups=parts.Count,frames,checkedVertices,maxPositionError,maxNormalError,colorMismatch,bytes,sourceVertices=parts.Sum(p=>p.V.Length*(p.Matrices.Count/16)),sourceTriangles=parts.Sum(p=>p.I.Length/3*(p.Matrices.Count/16))};
}
