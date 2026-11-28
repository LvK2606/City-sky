using Microsoft.JSInterop;
using UnityEngine;
using XCity;
namespace CitySky;
public static partial class Bridge {
 [JSInvokable] public static object MathChecks(){
 var cases=new List<object>();void Check(string name,bool pass)=>cases.Add(new{name,pass});
 bool Near(Vector3 a,Vector3 b)=>(a-b).magnitude<0.0001f;
 Check("Euler Y90",Near(Quaternion.Euler(0,90,0)*Vector3.forward,Vector3.right));
 Check("Euler X90",Near(Quaternion.Euler(90,0,0)*Vector3.up,Vector3.forward));
 Check("Euler Z90",Near(Quaternion.Euler(0,0,90)*Vector3.right,Vector3.up));
 Vector3 v=new(.3f,.4f,.7f);Check("Euler ZXY",Near(Quaternion.Euler(32,47,-19)*v,Quaternion.Euler(0,47,0)*(Quaternion.Euler(32,0,0)*(Quaternion.Euler(0,0,-19)*v))));
 Check("LookRotation forward",Near(Quaternion.LookRotation(Vector3.forward,Vector3.up)*Vector3.forward,Vector3.forward));
 Vector3 f=new Vector3(1,.3f,-2).normalized;Check("LookRotation arbitrary",Near(Quaternion.LookRotation(f,Vector3.up)*Vector3.forward,f));
 Check("LookRotation preserves norm",MathF.Abs((Quaternion.LookRotation(f,Vector3.up)*v).magnitude-v.magnitude)<.0001f);
 Check("Cross",Near(Vector3.Cross(Vector3.right,Vector3.up),Vector3.forward));Check("RoundToInt ties even",Mathf.RoundToInt(10.5f)==10&&Mathf.RoundToInt(11.5f)==12);Check("DeltaAngle wrap",Mathf.DeltaAngle(350,10)==20);
 Check("Ray bounds",new Bounds(Vector3.zero,new Vector3(2,2,2)).IntersectRay(new Ray(new Vector3(-3,0,0),Vector3.right),out float d)&&MathF.Abs(d-2)<.0001f);
 Check("Binary struct layout",System.Runtime.InteropServices.Marshal.SizeOf<Vector3>()==12&&System.Runtime.InteropServices.Marshal.SizeOf<Color32>()==4);
 return cases;
 }
 [JSInvokable] public static object TraceChecks(){var snapshot=city.CreateSnapshot();if(!CitySimulation.TryRestore(snapshot,out var a)||!CitySimulation.TryRestore(snapshot,out var b))return new{pass=false,ticks=0,reason="restore failed"};for(int i=0;i<8;i++){a.Tick();b.Tick();}bool pass=System.Text.Json.JsonSerializer.Serialize(a.CreateSnapshot(),Json)==System.Text.Json.JsonSerializer.Serialize(b.CreateSnapshot(),Json);return new{pass,ticks=8,reason=pass?"deterministic":"snapshot mismatch"};}
}