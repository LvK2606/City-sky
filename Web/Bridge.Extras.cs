using Microsoft.JSInterop;
using XCity;
using UnityEngine;
namespace CitySky;
public static partial class Bridge {
 [JSInvokable] public static byte[] Shore(){
 const int n=512;const float max=11f,diag=1.4142135f;var d=new float[n*n];
 for(int z=0;z<n;z++)for(int x=0;x<n;x++)d[z*n+x]=WorldTerrain.IsLand(x,z)?0:max+1;
 for(int z=0;z<n;z++)for(int x=0;x<n;x++){int i=z*n+x;float v=d[i];if(v<=0)continue;if(x>0)v=Math.Min(v,d[i-1]+1);if(z>0){v=Math.Min(v,d[i-n]+1);if(x>0)v=Math.Min(v,d[i-n-1]+diag);if(x<n-1)v=Math.Min(v,d[i-n+1]+diag);}d[i]=v;}
 for(int z=n-1;z>=0;z--)for(int x=n-1;x>=0;x--){int i=z*n+x;float v=d[i];if(v<=0)continue;if(x<n-1)v=Math.Min(v,d[i+1]+1);if(z<n-1){v=Math.Min(v,d[i+n]+1);if(x<n-1)v=Math.Min(v,d[i+n+1]+diag);if(x>0)v=Math.Min(v,d[i+n-1]+diag);}d[i]=v;}
 var rgba=new byte[n*n*4];for(int z=0;z<n;z++)for(int x=0;x<n;x++){int i=z*n+x;byte v=(byte)MathF.Round(Math.Clamp(1-d[i]/max,0,1)*255);rgba[i*4]=v;rgba[i*4+1]=v;rgba[i*4+2]=v;rgba[i*4+3]=255;}return rgba;
 }
 [JSInvokable] public static object Inspect(int x,int z){if(x<0||z<0||x>=512||z>=512)return null;var c=city.GetCell(x,z);return new{type=c.Type.ToString(),model=c.Model.ToString(),level=c.Level,landValue=city.GetLandValue(x,z),water=city.HasWater(x,z),sewage=city.HasSewage(x,z),happiness=city.GetHappiness(x,z),traffic=city.GetTrafficLoad(x,z)};}
}