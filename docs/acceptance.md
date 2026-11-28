# APK parity gate — NOT PASSED
Pinned reference: XCity main commit 6ea0cca735e7285b25cd1285d2bbeaf5b9fe1ce1. APK hash and exact source equivalence unknown. No Unity installation or licence needed to compile this port.

| Phase | Implementation | Gate |
|---|---|---|
| 1 | Blazor WebAssembly, independent math adapter, Babylon WebGPU/WebGL fallback | CI build + browser smoke pending |
| 2 | Original simulation linked; build, taxes, funding, loan, undo, snapshot, three IndexedDB slots | Upstream xUnit and browser integration pending |
| 3 | Original procedural building/industrial/tree builders; chunk geometry, map generator | Exact terrain/roads, bridges, vehicles/citizens, LOD parity incomplete |
| 4 | Independent water shader, directional light, shadows, day/night | Five original shaders and post processing not ported; SSIM pending |
| 5 | Camera, touch, catalog, placement, budget, saving, preview | Original interface, overlays, audio, tutorial, animation incomplete |
| 6 | Dirty chunk tracking, limited rebuild budget, coarse terrain, quality toggles, frame-time export | Real device benchmark pending; no FPS guarantee |
| 7 | Measurement scaffold and gate | NOT PASSED |

Required before claiming 1:1:
- Obtain APK and SHA-256, corresponding source commit, fixed seed and saves.
- Compare same camera, time of day, viewport and quality for each reference scene, SSIM >= .98 (no scaling or masking to hide differences), verify vertex/triangle and surface attributes.
- Execute all original xUnit tests and browser end-to-end UI tests, compare deterministic snapshot traces after identical commands.
- APK and browser on same physical phone, same render dimensions and quality, warm-up then >= 10 min timed, report average FPS, p95/p99 frame time, memory and thermals. No lower FPS than native at same quality. Run 60-minute stability test.
- No missing source feature. No release parity label until every gate is verified with raw evidence.
