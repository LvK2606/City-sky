# City Sky — independent browser port
Clean web implementation, no Unity editor, licence, runtime or old City-sky code. Reference upstream XCity commit 6ea0cca735e7285b25cd1285d2bbeaf5b9fe1ce1. The import script copies only the upstream simulation, procedural mesh generators and preview fixture; redistribution must be authorized by the upstream rights holder. The renderer, UI, browser persistence and compatibility adapter are new.

## Build
Requirements: .NET 8 SDK, Node 20+, git, network access. Run `node scripts/import.mjs`, `npm install`, `npm run vendor`, `dotnet run --project Web`. Production: `dotnet publish Web -c Release -o publish`; host publish/wwwroot as static files. No Unity credentials. CI builds and tests using the pinned upstream source.

## Scope / acceptance
This is a first integration, not an APK parity release. Original simulation source and procedural building mesh are integrated; terrain, roads, lighting and UI are independent approximations. Original shader effects, exact road renderer, traffic/citizens, sound, overlays, construction animation, save migration UI and mobile GPU parity remain incomplete. No visual or performance parity is asserted. See docs/acceptance.md. 
