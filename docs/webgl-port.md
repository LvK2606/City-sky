# XCity WebGL port (City-sky)

Upstream: https://github.com/nikvn2105/XCity — original Unity 2022.3.47f1 project. This port changes only this repository. Preserve upstream credit and confirm distribution terms with the author; no blanket license was found in the compared root tree.

## Design
- Preserve C# simulation, procedural geometry, road graph, assets, scenes, shaders, quality presets, camera controls and original save JSON. Native builds keep their existing threaded saves and screen-resolution behavior.
- WebGL uses synchronous snapshot serialization because managed worker threads are unavailable. A JS bridge queues IndexedDB syncs. Browser storage can fail or be cleared; a completed C# write is not proof of durable IndexedDB commit. Verify reload, delete, and all three slots manually.
- Keep Bloom and color grading; Ultra uses scalable ambient obscurance rather than compute-based MSVO, subject to browser support. Browser controls canvas size, so native resolution scaling does not run on web. No visual equivalence claim until tested.
- WebGL 2 / WASM, no compression for static hosts without custom Content-Encoding, initial heap 128 MB with original growth configuration. Larger transfer size is a tradeoff. Unity 2022.3 officially does not support mobile browsers; Android/iOS browser use is experimental.

## Build and publish
GitHub Actions: Build and verify XCity WebGL. Requires valid Unity activation secrets (UNITY_LICENSE or applicable UNITY_SERIAL/UNITY_EMAIL/UNITY_PASSWORD). For Pages, set Settings > Pages > Build and deployment > Source > GitHub Actions. An artifact XCity-WebGL is produced before browser testing. The Pages job only runs after tests pass. The browser test checks runtime loading, errors and canvas, and records screenshots at two viewport sizes; it is not gameplay or device certification.

Local: install Unity 2022.3.47f1 with WebGL Build Support, open project, File > Build Settings > WebGL > Switch Platform > Build. Serve output over HTTP, not file://.

## Acceptance gates (not yet verified)
- Simulation tests and CompileCheck pass; WebGL IL2CPP compile succeeds.
- Browser loads main menu; no fatal console errors; screenshots are reviewed against same-city APK captures.
- Create city, roads, zoning, utilities, budgets, traffic, day/night, terrain/water and camera input tested; all three saves survive reload, deletion and browser restart.
- Compare identical map, camera, time and quality tier with APK, measure frame times and memory; desktop and actual phone browsers separately. Do not claim APK quality parity or mobile support until measured.
