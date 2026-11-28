using Microsoft.JSInterop;
using System.Runtime.InteropServices;
using System.Diagnostics;
using System.Buffers.Binary;
using XCity;
using UnityEngine;
namespace CitySky;
public static partial class Bridge {
 static Transform dynamicRoot;
 static ConstructionSystem construction;static VehicleSystem vehicles;static CitizenSystem citizens;static CityEmergencySystem emergencies;static IndustrialSmokeSystem smoke;static HelicopterSystem helicopters;static WatercraftSystem ships;
 static WorldView view;static bool hasView,visible,previewSeed;static readonly Dictionary<int,(int p,int c,int i,int n,int k)> sent=new();static double updateMs,encodeMs,captureMs;static int packetBytes;
 static void InitDynamics(){dynamicRoot=new Transform();var m=new Material();construction=new ConstructionSystem(city,new BuildingChunkRenderer((x,z)=>dirty.Add((x/8)*64+z/8)),4,m,dynamicRoot);vehicles=new(city,4,m,dynamicRoot);citizens=new(city,4,m,dynamicRoot);emergencies=new(city,4,m,dynamicRoot);smoke=new(city,construction,4,m,dynamicRoot);helicopters=new(city,4,m,dynamicRoot);ships=new(city,4,m,dynamicRoot);vehicles.SetEmergencySystem(emergencies);helicopters.SetEmergencySystem(emergencies);hasView=false;previewSeed=false;visible=false;sent.Clear();CitizenInstances.Reset();VehicleInstances.Reset();}
 static void ShutdownDynamics(){construction?.Dispose();vehicles?.Dispose();citizens?.Dispose();emergencies?.Dispose();smoke?.Dispose();helicopters?.Dispose();ships?.Dispose();construction=null;dynamicRoot=null;}
 static void AdvanceDynamics(int x,int z,float dt,int steps,bool draw,bool preview){
 if(dynamicRoot==null)return;long started=Stopwatch.GetTimestamp();x=Math.Clamp(x,0,511);z=Math.Clamp(z,0,511);var next=new WorldView(x,z);
 if(!hasView||!next.SameAnchor(view)){view=next;hasView=true;vehicles.SetView(view);citizens.SetView(view);emergencies.SetView(view);smoke.SetView(view);helicopters.SetView(view);ships.SetView(view);}
 if(preview&&!previewSeed){previewSeed=true;construction.SeedPreviewSites();emergencies.SetPreviewMode(true);}
 if(draw!=visible){visible=draw;vehicles.SetVisible(draw);citizens.SetVisible(draw);emergencies.SetVisible(draw);smoke.SetVisible(draw);helicopters.SetVisible(draw);ships.SetVisible(draw);construction.SetVisible(draw);}
 dt=Math.Clamp(dt,0,.1f);steps=Math.Clamp(steps,0,8);
 if(steps==0)construction.Update(0,draw,view);
 for(int step=0;step<steps;step++){
 construction.Update(dt,draw,view);
 if(draw&&dt>0){emergencies.Update(dt);vehicles.Update(dt);citizens.Update(dt);smoke.Update(dt);helicopters.Update(dt);ships.Update(dt);}
 }
 updateMs=Stopwatch.GetElapsedTime(started).TotalMilliseconds;
 }
 static byte[] CaptureDynamics(){
 if(dynamicRoot==null)return Array.Empty<byte>();bool draw=visible;long capture=Stopwatch.GetTimestamp();
 if(draw&&CitizenInstances.Enabled)citizens.RenderForWeb();
 if(draw&&VehicleInstances.Enabled)vehicles.RenderForWeb();
 captureMs=Stopwatch.GetElapsedTime(capture).TotalMilliseconds;long encode=Stopwatch.GetTimestamp();
 // Plan exact length before allocating; retain protocol and full/delta semantics.
 int groups=dynamicRoot.Children.Count, size=checked(8+16*groups);
 Span<int> flagsByGroup=groups<=32?stackalloc int[groups]:new int[groups];
 for(int i=0;i<groups;i++){
 var go=dynamicRoot.Children[i];var mesh=go.Filter?.sharedMesh;
 int n=draw&&go.activeSelf&&mesh!=null&&!(CitizenInstances.Enabled&&go.name=="Citizens")&&!(VehicleInstances.Enabled&&go.name=="Vehicles")?mesh.PositionSpan.Length:0;if(n==0)continue;
 int k=mesh.IndexSpan.Length;if(mesh.NormalSpan.Length!=n||mesh.ColorSpan.Length!=n)throw new InvalidOperationException("Dynamic mesh attribute mismatch "+go.name);
 bool full=!sent.TryGetValue(i,out var prev)||prev.n!=n||prev.k!=k;
 int flags=(full||prev.p!=mesh.PositionVersion?1:0)|(full||prev.c!=mesh.ColorVersion?2:0)|(full||prev.i!=mesh.IndexVersion?4:0);
 flagsByGroup[i]=flags;size=checked(size+((flags&1)!=0?n*24:0)+((flags&2)!=0?n*4:0)+((flags&4)!=0?k*4:0));
 }
 var output=new byte[size];int pos=0;WriteInt(output,ref pos,0x43535932);WriteInt(output,ref pos,groups);
 for(int i=0;i<groups;i++){
 var go=dynamicRoot.Children[i];var mesh=go.Filter?.sharedMesh;int n=draw&&go.activeSelf&&mesh!=null&&!(CitizenInstances.Enabled&&go.name=="Citizens")&&!(VehicleInstances.Enabled&&go.name=="Vehicles")?mesh.PositionSpan.Length:0;int k=n>0?mesh.IndexSpan.Length:0;
 int flags=n==0?0:flagsByGroup[i];WriteInt(output,ref pos,i);WriteInt(output,ref pos,n);WriteInt(output,ref pos,k);WriteInt(output,ref pos,flags);
 if(n==0){sent.Remove(i);continue;}
 if((flags&1)!=0){WriteBytes(output,ref pos,MemoryMarshal.AsBytes(mesh.PositionSpan));WriteBytes(output,ref pos,MemoryMarshal.AsBytes(mesh.NormalSpan));}
 if((flags&2)!=0)WriteBytes(output,ref pos,MemoryMarshal.AsBytes(mesh.ColorSpan));if((flags&4)!=0)WriteBytes(output,ref pos,MemoryMarshal.AsBytes(mesh.IndexSpan));
 sent[i]=(mesh.PositionVersion,mesh.ColorVersion,mesh.IndexVersion,n,k);
 }
 if(pos!=size)throw new InvalidOperationException("Dynamic packet size mismatch");
 packetBytes=output.Length;encodeMs=Stopwatch.GetElapsedTime(encode).TotalMilliseconds;return output;
 }
 [JSInvokable] public static byte[] DynamicFrame(int x,int z,float dt,bool draw,bool preview){AdvanceDynamics(x,z,dt,1,draw,preview);return CaptureDynamics();}
 [JSInvokable] public static void ConfigureCitizenInstances(bool enabled,bool verify){CitizenInstances.Enabled=enabled;CitizenInstances.Verify=enabled&&verify;CitizenInstances.Reset();}
 [JSInvokable] public static void ConfigureVehicleInstances(bool enabled,bool verify){VehicleInstances.Enabled=enabled;VehicleInstances.Verify=enabled&&verify;VehicleInstances.Reset();}
 [JSInvokable] public static object VehicleInstanceStats()=>VehicleInstances.Stats();
 [JSInvokable] public static byte[] DynamicFrameCombined(int x,int z,float dt,bool draw,bool preview){return Combine(DynamicFrame(x,z,dt,draw,preview));}
 [JSInvokable] public static byte[] DynamicFrameScheduled(int x,int z,float dt,int steps,bool draw,bool preview,bool capture){if(!CitizenInstances.Enabled||!VehicleInstances.Enabled)throw new InvalidOperationException("Scheduled mode requires both instance systems");AdvanceDynamics(x,z,dt,steps,draw,preview);return capture?Combine(CaptureDynamics()):Array.Empty<byte>();}
 static byte[] Combine(byte[] cpu){var c=CitizenInstances.Enabled?CitizenInstances.Packet(visible):Array.Empty<byte>();var v=VehicleInstances.Enabled?VehicleInstances.Packet(visible):Array.Empty<byte>();var output=new byte[checked(16+cpu.Length+c.Length+v.Length)];int p=0;WriteInt(output,ref p,0x43534931);WriteInt(output,ref p,cpu.Length);WriteInt(output,ref p,c.Length);WriteInt(output,ref p,v.Length);WriteBytes(output,ref p,cpu);WriteBytes(output,ref p,c);WriteBytes(output,ref p,v);return output;}
 [JSInvokable] public static byte[] CitizenInstancePacket()=>CitizenInstances.Packet(visible);
 [JSInvokable] public static object CitizenInstanceStats()=>CitizenInstances.Stats();
 [JSInvokable] public static object DynamicStats()=>new{updateMs,captureMs,encodeMs,packetBytes,groups=dynamicRoot?.Children.Select((g,i)=>new{id=i,name=g.name,vertices=g.Filter?.sharedMesh==null?0:g.Filter.sharedMesh.PositionSpan.Length,triangles=g.Filter?.sharedMesh==null?0:g.Filter.sharedMesh.IndexSpan.Length/3}).ToArray()};
 static void WriteInt(byte[] buffer,ref int offset,int value){BinaryPrimitives.WriteInt32LittleEndian(buffer.AsSpan(offset,4),value);offset+=4;}
 static void WriteBytes(byte[] buffer,ref int offset,ReadOnlySpan<byte> value){value.CopyTo(buffer.AsSpan(offset,value.Length));offset+=value.Length;}
 static int MeshBytes(MeshData m){int n=m.Positions.Length/3;if(m.Positions.Length!=n*3||m.Normals.Length!=n*3||m.Colors.Length!=n*4||m.Surfaces.Length!=n*2)throw new InvalidOperationException("Mesh attribute count mismatch");return checked(12+4*(n*12+m.Indices.Length));}
 static void WriteMesh(byte[] buffer,ref int pos,MeshData m){
 WriteInt(buffer,ref pos,0x43534D31);WriteInt(buffer,ref pos,m.Positions.Length/3);WriteInt(buffer,ref pos,m.Indices.Length);
 WriteBytes(buffer,ref pos,MemoryMarshal.AsBytes(m.Positions.AsSpan()));WriteBytes(buffer,ref pos,MemoryMarshal.AsBytes(m.Normals.AsSpan()));WriteBytes(buffer,ref pos,MemoryMarshal.AsBytes(m.Colors.AsSpan()));WriteBytes(buffer,ref pos,MemoryMarshal.AsBytes(m.Surfaces.AsSpan()));WriteBytes(buffer,ref pos,MemoryMarshal.AsBytes(m.Indices.AsSpan()));
 }
 static byte[] EncodeMesh(MeshData m){var output=new byte[MeshBytes(m)];int pos=0;WriteMesh(output,ref pos,m);return output;}
 [JSInvokable] public static byte[] ChunkBinary(int cx,int cz,int lod)=>EncodeMesh(Chunk(cx,cz,lod));
}