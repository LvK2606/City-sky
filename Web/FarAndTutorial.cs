using Microsoft.JSInterop;
using XCity;
using UnityEngine;
namespace CitySky;
public static partial class Bridge{
 [JSInvokable] public static MeshData FarBuildings(){var b=new MeshBuilder(true);foreach(int idx in city.OccupiedIndices){int x=idx/512,z=idx%512;var c=city.GetCell(x,z);float y=WorldTerrain.SurfaceY(x,z);float px=x*4+2,pz=z*4+2;b.SetFrame(Vector3.zero,0);
 if(c.Type==CellType.Road){if(city.TryGetBridgeProfile(x,z,out var bp))y=bp.Middle;b.AddFlatQuad(px-2,pz-2,px+2,pz+2,y+.05f,new Color32(62,73,84,255));continue;}if(c.Level<=0||!WorldTerrain.IsLand(x,z))continue;
 var (walls,roof,width)=c.Type switch{CellType.Residential=>(new Color32(173,156,131,255),new Color32(116,86,73,255),2.65f),CellType.Commercial=>(new Color32(106,140,148,255),new Color32(145,154,151,255),2.73f),CellType.Industrial=>(new Color32(145,142,130,255),new Color32(111,118,120,255),3.10f),CellType.School=>(new Color32(201,186,147,255),new Color32(88,129,124,255),2.98f),CellType.CivicService=>(new Color32(189,191,177,255),new Color32(97,121,132,255),3.06f),_=>(new Color32(159,154,141,255),new Color32(84,90,93,255),3.02f)};
 float height=Math.Max(1.5f,c.Height);b.AddSimpleBox(new Vector3(px,y+.1f+height*.5f,pz),new Vector3(width,height,width*.86f),walls,roof);}
 return Export(b);}
 [JSInvokable] public static int Tutorial(){bool road=false,power=false,res=false,business=false,water=false;foreach(int idx in city.OccupiedIndices){int x=idx/512,z=idx%512;var c=city.GetCell(x,z);road|=c.Type==CellType.Road;power|=c.Type==CellType.PowerPlant&&city.Roads.HasRoadAccess(x,z);res|=c.Type==CellType.Residential;business|=c.Type==CellType.Commercial||c.Type==CellType.Industrial;water|=c.Model==BuildingModel.WaterPump;}return !road?0:!power?1:!res?2:!business?3:!water?4:5;}
}