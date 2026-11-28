# XCity Native Web — foundation, not feature-complete
No Unity activation or editor is required. The Blazor .NET WASM app links the original C# simulation, procedural map and four geometry sources directly rather than translating them. Babylon.js renders their vertex buffers. The original project remains in Assets and can still be built independently with Unity.

Build: Node 22 and .NET 8 SDK; in WebNative run npm install && npm run build, then dotnet publish -c Release -o publish-web (or from repo root use workflow commands). Serve published wwwroot over HTTP. GitHub Pages must be configured to use GitHub Actions; alternatively host the artifact as static files.

Implemented as initial port: original rules, building catalogue, map seed, local chunk geometry, original building and tree factories, basic road and zone rendering, mouse camera, three IndexedDB saves, undo, loan, residential tax and HUD. Browser smoke checks initial geometry, road cost, snapshot and save reload. Not yet replicated: original road/coast mesh, water shader, atmospheric sky, surface material shader, full-world LOD, animated traffic/citizens, all original menus, overlays, bridge grading, audio, construction animation, mobile quality or APK screenshot equivalence. Do not claim complete parity. Remaining renderers must be ported and validated against original geometry and matched APK scenes.

Original project: https://github.com/nikvn2105/XCity (read-only reference). Distribution remains subject to upstream permission and asset licenses.

Phase 2/3 update: original road/bridge/coast/lot/scenery geometry extracted from CityChunkRenderer; near/overview building LOD, original preview city, GLSL water wave port, day/night palette and service overlay. Shader material parity and performance are not yet certified. Browser CI captures populated preview day/night. 

Phase 4 initial: full tax/funding controls, bridge tool, delete slot, and moving vehicles/pedestrians from original mesh factories using the original road graph. Routing is a browser-specific visual approximation (no original per-agent AI, limb/wheel animation or emergency dispatch). It is not full gameplay parity.

Visual QA after 0f69a60: fixed ArcRotateCamera retargeting that reset radius and pitch, added whole-map terrain backdrop, expanded near detail, clamped camera bounds and corrected sidebar overflow. CI checks radius, atlas and UI bounds and captures a close-up. GitHub Pages deployment is opt-in via ENABLE_GITHUB_PAGES=true after enabling Pages in repo settings; default production target is Vercel. A successful CI without Pages is a build/test result, not a deployment result.

Visual QA follow-up: ported original architecture surface categories, mortar and roof seams, contact shading, reflected glass, vertex wind and deterministic window/light emission using a Babylon material plugin. Browser gate additionally measures screenshot light pixels and day/night luminance; this is not a substitute for same-view APK comparison.

Mobile boot recovery: explicit startup overlay before any JS/WASM, retry with integrity, visible error details, responsive menu, device-adaptive render quality and safe WebGL1 mode. Partial trimming retains XCity.Web and tests JSON save/load. CI cold-starts a separate emulated Android Pixel 5 in portrait and checks recoverable script failure. Emulation is not physical Android validation.


Upstream parity candidate (2026-11-28): imports source core/schema 16, original road types, terrace and coast mesh methods, save import/export. Browser/physical APK comparison not yet certified. Keep Babylon.js because this existing project already implements the hybrid architecture; no Unity runtime required.

Candidate adds procedural WebAudio (explicit mute/unmute), schema-16 save import (raw or native envelope), road-type browser test and frame/interop percentile telemetry. Moving traffic is still a simplified route visualization, not native vehicle logic. FPS from software Chromium is diagnostic only.
