# Soap Stage 33

Run from the project root on x64 Windows. Refresh Cargo lockfiles once, then verify and build.

```powershell
cargo check --manifest-path src-tauri/Cargo.toml --features combined
cargo check --manifest-path spritz/src-tauri/Cargo.toml
npm run verify
node scripts/suite.mjs verify
node scripts/suite.mjs combined
```

Close the development app before running `node scripts/suite.mjs build`. Use NSIS 3 and the default Cargo target directories. Set MAKENSIS to the compiler executable if discovery fails. Distribute installer/out/Soap-Setup.exe. The other three installers are build inputs.

Test each option on a clean Windows profile. Shield alone installs Soap Shield. Spritz alone installs Soap Spritz. Both should install Soap with a single Start entry, a single Installed Apps entry and one window. Confirm the two tabs work, exclusions remain independent, and one uninstall removes the app. Confirm an empty selection cannot proceed.

Previous separate installations are not migrated or removed. Review quarantine and back up settings before changing editions. Never publish the Shield update feed as a combined release. Combined updates use the full installer. The combined app shares Shield's identifier and may reuse its data. Spritz-only settings are separate.

Spritz Developer measures known package caches and selected project folders. Results are bounded estimates. Only recognised npm and ServiceHub logs in the Developer tab can be selected for recycling.
