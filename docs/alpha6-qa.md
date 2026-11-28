# Alpha 6 QA extensions
Source reference preview fixtures recorded in qa/source-cameras.json (offset 240*4). Browser can set these via ?qa=1 and citySkyQA.setUnityCamera(x,y,z,distance,pitch,yaw); fixed shader clock via setDay(mode,time). This is a source fixture, not proof of the APK's camera or same source commit.
- C# math tests for ZXY Euler, LookRotation, length, cross, ray bounds, binary struct layout.
- Repeat 8 ticks from identical snapshot in WASM for deterministic trace.
- Delta and layer packet checks, source-inspired LOD and frustum test.
- CI captures dynamic group counts/vertices, not just a single nonzero group count.
- Native Android benchmark cannot be performed in current environment. ARM64 APK fingerprint in qa/apk-reference.json.
