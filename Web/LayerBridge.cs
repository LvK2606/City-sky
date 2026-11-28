using Microsoft.JSInterop;
using XCity;
using UnityEngine;
namespace CitySky;
public static partial class Bridge {
 [JSInvokable] public static byte[] MapBinary()=>EncodeMesh(Map());
 [JSInvokable] public static byte[] FarBinary()=>EncodeMesh(FarBuildings());
 [JSInvokable] public static byte[] ChunkLayers(int cx,int cz,int lod){
 var surface=new MeshBuilder();var props=new MeshBuilder();var arch=new MeshBuilder(true);
 if(cx>=0&&cz>=0&&cx<64&&cz<64){
 var ground=new GroundPort(city,surface,infoView,props);
 for(int x=cx*8;x<cx*8+8;x++)for(int z=cz*8;z<cz*8+8;z++){
 ground.Cell(x,z,lod==0);var cell=city.GetCell(x,z);
 if(cell.Type==CellType.Empty||cell.Type==CellType.Road||!WorldTerrain.IsLand(x,z)||construction?.IsSiteActive(x,z)==true)continue;
 var center=new Vector3((x+.5f)*4,WorldTerrain.SurfaceY(x,z),(z+.5f)*4);int turn=Turn(x,z,cell);
 if(cell.Level<=0&&cell.Type>=CellType.Residential&&cell.Type<=CellType.Industrial)BuildingMeshFactory.BuildGroundwork(arch,x,z,cell.Type,turn,center);
 else if(lod==0)BuildingMeshFactory.Build(arch,x,z,cell,turn,center);else BuildingMeshFactory.BuildOverview(arch,cell,turn,center);
 }}
 var layers=new[]{Export(surface),Export(props),Export(arch)};int size=4;foreach(var layer in layers)size=checked(size+4+MeshBytes(layer));
 var output=new byte[size];int pos=0;WriteInt(output,ref pos,0x43534c31);foreach(var layer in layers){WriteInt(output,ref pos,MeshBytes(layer));WriteMesh(output,ref pos,layer);}if(pos!=size)throw new InvalidOperationException("Layer packet size mismatch");return output;
 }
}