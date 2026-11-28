# Alpha 5 — visual and UI remediation
- Original Unity quality profile defines four levels and render scales 0.6, 0.8, 1.0, 1.0. Babylon pipeline now uses four corresponding levels, ACES, contrast, bloom, vignette, and capability-gated SSAO2 on Ultra. Values are approximations, not pixel-identical to Unity PPv2 or MSVO.
- Distant zoom now retains lightweight buildings and roads across the whole map, with hysteresis at the transition; full original frustum-aware far-block scheduler remains unported.
- Tutorial implements the five original simulation conditions; visual layout differs from Unity.
- Simulation clock uses elapsed time and dynamic frame requests target 30Hz, with static chunk work at lower cadence. Real frame rate may be lower; this is not a benchmark.
- CI software browser is not a physical GPU. Build success, smoke screenshots and exact APK comparison are separate gates.
