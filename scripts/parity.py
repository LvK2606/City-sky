#!/usr/bin/env python3
"""Fail-closed APK/Web parity comparator. Requires python -m pip install pillow numpy scikit-image."""
import argparse, json, math, pathlib, sys
import numpy as np
from PIL import Image
from skimage.metrics import structural_similarity
p=argparse.ArgumentParser()
p.add_argument("manifest",type=pathlib.Path)
a=p.parse_args()
root=a.manifest.resolve().parent
data=json.loads(a.manifest.read_text())
failures=[]; results=[]
def require(ok,message):
    if not ok: failures.append(message)
def safe_path(s):
    return (root/s).resolve()
require(bool(data.get("apkSha256")) and len(data["apkSha256"])==64 and all(c in "0123456789abcdefABCDEF" for c in data["apkSha256"]),"APK SHA-256 missing or invalid")
require(data.get("sourceCommit")=="cd7fb87bd3810ce513a632796f4f01f6f995076c","APK code-level reference commit mismatch")
require(data.get("webSourceCommit")==data.get("sourceCommit"),"Web and APK source commits differ")
require(data.get("apkSha256","").lower()=="305e2d02718bbb8b9b67d62987d8ae17dc2bf5e3def151b84d6f00c4c22f94e6","Wrong supplied APK")
scenes=data.get("scenes",[])
required={(s,q) for s in ("close-day","close-night","coast-day","far-day") for q in range(4)}
require(required.issubset({(x.get("name"),x.get("quality")) for x in scenes}),"Missing fixed camera/quality combinations")
for case in scenes:
    label=f"{case.get('name')}/q{case.get('quality')}"
    try:
        require(case.get("apkCamera")==case.get("webCamera") and bool(case.get("apkCamera")),label+": camera mismatch")
        require(case.get("apkSeed")==case.get("webSeed") and case.get("apkSeed") is not None,label+": seed mismatch")
        require(case.get("apkTime")==case.get("webTime") and case.get("apkTime") is not None,label+": time mismatch")
        ref=np.asarray(Image.open(safe_path(case["apkImage"])).convert("RGB"))
        web=np.asarray(Image.open(safe_path(case["webImage"])).convert("RGB"))
        if ref.shape!=web.shape: failures.append(label+": resolution mismatch");continue
        score=float(structural_similarity(ref,web,data_range=255,channel_axis=2))
        require(score>=.98,label+f": SSIM {score:.5f} below .98")
        results.append({"case":label,"ssim":score,"resolution":[int(ref.shape[1]),int(ref.shape[0])]})
    except Exception as e: failures.append(label+": "+str(e))
for case in data.get("performance",[]):
    label=str(case.get("name"))
    ref=case.get("apk",{});web=case.get("web",{})
    for key in ("device","resolution","quality","scenario","thermalStart"):
        require(bool(ref.get(key) is not None) and ref.get(key)==web.get(key),label+": mismatch "+key)
    require(ref.get("physicalDevice") is True and web.get("physicalDevice") is True,label+": not physical device")
    def stats(x):
        frames=np.array(x["frameTimesMs"],dtype=float)
        if len(frames)==0 or not np.all(np.isfinite(frames)) or np.any(frames<=0): raise ValueError("invalid frame times")
        if frames.sum()<600000: raise ValueError("recording shorter than 10 min")
        return 1000/frames.mean(),float(np.quantile(frames,.95)),float(np.quantile(frames,.99))
    try:
        rf,r95,r99=stats(ref);wf,w95,w99=stats(web)
        require(wf>=rf,label+": FPS regression")
        require(w95<=r95 and w99<=r99,label+": frame-time regression")
        results.append({"case":label,"apkFps":rf,"webFps":wf,"apkP95Ms":r95,"webP95Ms":w95,"apkP99Ms":r99,"webP99Ms":w99})
    except Exception as e: failures.append(label+": "+str(e))
require(len(data.get("performance",[]))>=4,"Need physical-device performance records at all four quality levels")
require({x.get("web",{}).get("quality") for x in data.get("performance",[])}.issuperset(range(4)),"Missing performance quality level")
require(data.get("stabilityMinutes",0)>=60 and data.get("crashes") == 0,"60-minute zero-crash evidence missing")
require(data.get("featureParityVerified") is True and bool(data.get("featureEvidence")),"Feature-parity evidence missing")
require(data.get("simulationTraceVerified") is True and bool(data.get("simulationTraceEvidence")),"Deterministic simulation evidence missing")
print(json.dumps({"status":"FAIL" if failures else "PASS","results":results,"failures":failures,"note":"Metadata and manual feature flags are supplied by tester; this tool cannot independently attest device identity."},indent=2))
sys.exit(1 if failures else 0)
