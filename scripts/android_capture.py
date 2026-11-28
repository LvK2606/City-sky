#!/usr/bin/env python3
"""Collect raw Android hardware evidence; does not generate a parity PASS."""
import argparse, hashlib, json, pathlib, subprocess, time, datetime
p=argparse.ArgumentParser()
p.add_argument("--serial",required=True,help="ADB serial of the authorized physical device")
p.add_argument("--package",required=True)
p.add_argument("--seconds",type=int,choices=(600,3600),default=600)
p.add_argument("--out",type=pathlib.Path,required=True)
p.add_argument("--quality",type=int,choices=range(4),required=True)
p.add_argument("--scenario",required=True)
a=p.parse_args()
a.out.mkdir(parents=True,exist_ok=False)
def adb(*args): return subprocess.check_output(["adb","-s",a.serial,*args],stderr=subprocess.PIPE,timeout=60)
def save(name,*args):
    b=adb(*args);(a.out/name).write_bytes(b);return b
def get(prop): return adb("shell","getprop",prop).decode().strip()
def now(): return datetime.datetime.now(datetime.timezone.utc).isoformat()
if get("ro.kernel.qemu")=="1" or get("ro.boot.qemu")=="1": raise SystemExit("emulator rejected")
if not adb("shell","pidof",a.package).strip(): raise SystemExit("target package is not running")
meta={"device":get("ro.product.model"),"android":get("ro.build.version.release"),"quality":a.quality,"scenario":a.scenario,"package":a.package,"durationRequested":a.seconds,"method":"SurfaceFlinger timestats (histogram; not raw per-frame intervals)","physicalDevice":"tester must attest","start":now()}
save("display.txt","shell","wm","size")
save("thermal-before.txt","shell","dumpsys","thermalservice")
save("memory-before.txt","shell","dumpsys","meminfo",a.package)
save("layers-before.txt","shell","dumpsys","SurfaceFlinger","--list")
save("start.png","exec-out","screencap","-p")
save("foreground-before.txt","shell","dumpsys","activity","activities")
adb("shell","dumpsys","SurfaceFlinger","--timestats","-clear","-enable")
start=time.monotonic()
try:
    time.sleep(a.seconds)
    save("surface-timestats.txt","shell","dumpsys","SurfaceFlinger","--timestats","-dump")
finally:
    adb("shell","dumpsys","SurfaceFlinger","--timestats","-disable")
meta["elapsedSeconds"]=time.monotonic()-start
save("end.png","exec-out","screencap","-p")
save("layers-after.txt","shell","dumpsys","SurfaceFlinger","--list")
save("thermal-after.txt","shell","dumpsys","thermalservice")
save("memory-after.txt","shell","dumpsys","meminfo",a.package)
save("foreground-after.txt","shell","dumpsys","activity","activities")
meta["end"]=now()
meta["sha256"]={x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in a.out.iterdir() if x.is_file()}
(a.out/"metadata.json").write_text(json.dumps(meta,indent=2))
print("Collected raw hardware evidence. Select exact game surface; histogram is diagnostic only; no parity claim.")
