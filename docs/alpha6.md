# Alpha 6 — remove verified transfer/render bottlenecks
Baseline QA run 46130145857 passed 130 C# + 5 JS + software Chromium smoke. Startup-corrected short sample: 7 frames, 1.95 fps, p95 1171.2 ms. Not a phone benchmark.
- Original dynamic arrays are reused without copying into Lists on every update. Binary delta packets send position/normal, color and indices only when their revisions change. Direct span writes replace per-component calls.
- Static terrain, scenery and building geometry now use separate layers; only architecture receives building finish shading. Only scenery and buildings cast static shadows. No pixel-resolution reduction versus previous same quality.
- Map and far geometry use binary packets; static world matrices frozen and pointer-move picking disabled.
- Added bridge/upload/CPU render timing and math-contract checks. CPU render submission time is not GPU execution time.
- Removed invalid map style 3. AOT build is opt-in (`dotnet workload install wasm-tools; dotnet publish Web -c Release -p:CitySkyAot=true -o publish`); must benchmark before defaulting.
- Reference APK identified by SHA-256 in qa/apk-reference.json. APK assembly listing differs from pinned source (postprocess package not listed); exact commit association not verified. No native runtime/device comparison completed.
