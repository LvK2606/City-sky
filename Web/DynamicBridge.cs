using Microsoft.JSInterop;
using System.Runtime.InteropServices;
using System.Diagnostics;
using XCity;
using UnityEngine;
namespace CitySky;
public static partial class Bridge {
 static Transform dynamicRoot;
 static ConstructionSystem construction;static VehicleSystem vehicles;static CitizenSystem citizens;static CityEmergencySystem emergencies;static IndustrialSmokeSystem smoke;static HelicopterSystem helicopters;static WatercraftSystem ships;
 static WorldView view;static bool hasView,visible,previewSeed;static readonly Dictionary<int,(int p,int c,int i,int n,int k)> sent=new();static double updateMs,encodeMs;static int packetBytes;
 static void InitDynamics(){dynamicRoot=new Transform();var m=new Material();construction=new ConstructionSystem(city,new BuildingChunkRenderer((x,z)=>dirty.Add((x/8)*64+z/8)),4,m,dynamicRoot);vehicles=new(city,4,m,dynamicRoot);citizens=new(city,4,m,dynamicRoot);emergencies=new(city,4,m,dynamicRoot);smoke=new(city,construction,4,m,dynamicRoot);helicopters=new(city,4,m,dynamicRoot);ships=new(city,4,m,dynamicRoot);vehicles.SetEmergencySystem(emergencies);helicopters.SetEmergencySystem(emergencies);hasView=false;previewSeed=false;visible=false;sent.Clear();}
 static void ShutdownDynamics(){construction?.Dispose();vehicles?.Dispose();citizens?.Dispose();emergencies?.Dispose();smoke?.Dispose();helicopters?.Dispose();ships?.Dispose();construction=null;dynamicRoot=null;}
 [JSInvokable] public static byte[] DynamicFrame(int x,int z,float dt,bool draw,bool preview){
 if(dynamicRoot==null)return Array.Empty<byte>();long started=Stopwatch.GetTimestamp();x=Math.Clamp(x,0,511);z=Math.Clamp(z,0,511);var next=new WorldView(x,z);
 if(!hasView||!next.SameAnchor(view)){view=next;hasView=true;vehicles.SetView(view);citizens.SetView(view);emergencies.SetView(view);smoke.SetView(view);helicopters.SetView(view);ships.SetView(view);}
 if(preview&&!previewSeed){previewSeed=true;construction.SeedPreviewSites();emergencies.SetPreviewMode(true);}
 if(draw!=visible){visible=draw;vehicles.SetVisible(draw);citizens.SetVisible(draw);emergencies.SetVisible(draw);smoke.SetVisible(draw);helicopters.SetVisible(draw);ships.SetVisible(draw);construction.SetVisible(draw);}
 if(!draw&&!visible&&sent.Count>0&&dt==0)return Array.Empty<byte>();dt=Math.Clamp(dt,0,.1f);construction.Update(dt,draw,view);
 if(draw&&dt>0){emergencies.Update(dt);vehicles.Update(dt);citizens.Update(dt);smoke.Update(dt);helicopters.Update(dt);ships.Update(dt);}
 updateMs=Stopwatch.GetElapsedTime(started).TotalMilliseconds;long encode=Stopwatch.GetTimestamp();
 using var stream=new System.IO.MemoryStream();using var w=new System.IO.BinaryWriter(stream);w.Write(0x43535932);w.Write(dynamicRoot.Children.Count);
 for(int i=0;i<dynamicRoot.Children.Count;i++){var go=dynamicRoot.Children[i];var mesh=go.Filter?.sharedMesh;w.Write(i);int n=draw&&go.activeSelf&&mesh!=null?mesh.PositionSpan.Length:0;int k=n>0?mesh.IndexSpan.Length:0;w.Write(n);w.Write(k);
 if(n==0){w.Write(0);sent.Remove(i);continue;}if(mesh.NormalSpan.Length!=n||mesh.ColorSpan.Length!=n)throw new InvalidOperationException("Dynamic mesh attribute mismatch "+go.name);
 bool full=!sent.TryGetValue(i,out var prev)||prev.n!=n||prev.k!=k;
 int flags=(full||prev.p!=mesh.PositionVersion?1:0)|(full||prev.c!=mesh.ColorVersion?2:0)|(full||prev.i!=mesh.IndexVersion?4:0);w.Write(flags);
 if((flags&1)!=0){w.Write(MemoryMarshal.AsBytes(mesh.PositionSpan));w.Write(MemoryMarshal.AsBytes(mesh.NormalSpan));}
 if((flags&2)!=0)w.Write(MemoryMarshal.AsBytes(mesh.ColorSpan));if((flags&4)!=0)w.Write(MemoryMarshal.AsBytes(mesh.IndexSpan));
 sent[i]=(mesh.PositionVersion,mesh.ColorVersion,mesh.IndexVersion,n,k);
 }var output=stream.ToArray();packetBytes=output.Length;encodeMs=Stopwatch.GetElapsedTime(encode).TotalMilliseconds;return output;
 }
 [JSInvokable] public static object DynamicStats()=>new{updateMs,encodeMs,packetBytes,groups=dynamicRoot?.Children.Select((g,i)=>new{id=i,name=g.name,vertices=g.Filter?.sharedMesh==null?0:g.Filter.sharedMesh.PositionSpan.Length}).ToArray()};
 static byte[] EncodeMesh(MeshData m){using var stream=new System.IO.MemoryStream();using var w=new System.IO.BinaryWriter(stream);int n=m.Positions.Length/3;w.Write(0x43534D31);w.Write(n);w.Write(m.Indices.Length);w.Write(MemoryMarshal.AsBytes(m.Positions.AsSpan()));w.Write(MemoryMarshal.AsBytes(m.Normals.AsSpan()));w.Write(MemoryMarshal.AsBytes(m.Colors.AsSpan()));w.Write(MemoryMarshal.AsBytes(m.Surfaces.AsSpan()));w.Write(MemoryMarshal.AsBytes(m.Indices.AsSpan()));return stream.ToArray();}
 [JSInvokable] public static byte[] ChunkBinary(int cx,int cz,int lod)=>EncodeMesh(Chunk(cx,cz,lod));
}