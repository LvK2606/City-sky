using Microsoft.JSInterop;
using XCity;
using UnityEngine;
namespace CitySky;
public static partial class Bridge {
 static Transform dynamicRoot;
 static ConstructionSystem construction;static VehicleSystem vehicles;static CitizenSystem citizens;static CityEmergencySystem emergencies;static IndustrialSmokeSystem smoke;static HelicopterSystem helicopters;static WatercraftSystem ships;
 static WorldView view;static bool hasView,visible,previewSeed;
 static void InitDynamics(){dynamicRoot=new Transform();var m=new Material();construction=new ConstructionSystem(city,new BuildingChunkRenderer((x,z)=>dirty.Add((x/8)*64+z/8)),4,m,dynamicRoot);vehicles=new(city,4,m,dynamicRoot);citizens=new(city,4,m,dynamicRoot);emergencies=new(city,4,m,dynamicRoot);smoke=new(city,construction,4,m,dynamicRoot);helicopters=new(city,4,m,dynamicRoot);ships=new(city,4,m,dynamicRoot);vehicles.SetEmergencySystem(emergencies);helicopters.SetEmergencySystem(emergencies);hasView=false;previewSeed=false;visible=false;}
 static void ShutdownDynamics(){construction?.Dispose();vehicles?.Dispose();citizens?.Dispose();emergencies?.Dispose();smoke?.Dispose();helicopters?.Dispose();ships?.Dispose();construction=null;dynamicRoot=null;}
 [JSInvokable] public static byte[] DynamicFrame(int x,int z,float dt,bool draw,bool preview){
 if(dynamicRoot==null)return Array.Empty<byte>();x=Math.Clamp(x,0,511);z=Math.Clamp(z,0,511);var next=new WorldView(x,z);
 if(!hasView||!next.SameAnchor(view)){view=next;hasView=true;vehicles.SetView(view);citizens.SetView(view);emergencies.SetView(view);smoke.SetView(view);helicopters.SetView(view);ships.SetView(view);}
 if(preview&&!previewSeed){previewSeed=true;construction.SeedPreviewSites();emergencies.SetPreviewMode(true);}
 if(draw!=visible){visible=draw;vehicles.SetVisible(draw);citizens.SetVisible(draw);emergencies.SetVisible(draw);smoke.SetVisible(draw);helicopters.SetVisible(draw);ships.SetVisible(draw);construction.SetVisible(draw);}
 dt=Math.Clamp(dt,0,.1f);construction.Update(dt,draw,view);
 if(draw&&dt>0){emergencies.Update(dt);vehicles.Update(dt);citizens.Update(dt);smoke.Update(dt);helicopters.Update(dt);ships.Update(dt);}
 using var stream=new System.IO.MemoryStream();using var w=new System.IO.BinaryWriter(stream);w.Write(0x43535931);w.Write(dynamicRoot.Children.Count);
 for(int i=0;i<dynamicRoot.Children.Count;i++){var go=dynamicRoot.Children[i];var mesh=go.Filter?.sharedMesh;w.Write(i);int n=draw&&go.activeSelf&&mesh!=null?mesh.Vertices.Count:0;w.Write(n);int indexCount=n>0?mesh.Triangles.Count:0;w.Write(indexCount);if(n==0)continue;
 foreach(var p in mesh.Vertices){w.Write(p.x);w.Write(p.y);w.Write(p.z);}foreach(var p in mesh.Normals){w.Write(p.x);w.Write(p.y);w.Write(p.z);}foreach(var p in mesh.Colors){w.Write(p.r);w.Write(p.g);w.Write(p.b);w.Write(p.a);}foreach(int idx in mesh.Triangles)w.Write(idx);}
 return stream.ToArray();
 }
 [JSInvokable] public static byte[] ChunkBinary(int cx,int cz,int lod){var m=Chunk(cx,cz,lod);using var stream=new System.IO.MemoryStream();using var w=new System.IO.BinaryWriter(stream);int n=m.Positions.Length/3;w.Write(0x43534D31);w.Write(n);w.Write(m.Indices.Length);foreach(float v in m.Positions)w.Write(v);foreach(float v in m.Normals)w.Write(v);foreach(float v in m.Colors)w.Write(v);foreach(float v in m.Surfaces)w.Write(v);foreach(int v in m.Indices)w.Write(v);return stream.ToArray();}
}