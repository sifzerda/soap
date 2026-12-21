# Soap for Windows

Soap is the suite. Setup selects Shield by default. Select Spritz as well, or select Spritz and clear Shield. Unchecked apps already installed remain in place. The two components launch and uninstall separately. If a later component fails, the earlier installation remains.

## Build on Windows x64

From the Soap root with the existing npm dependencies, Tauri Windows tools and Rust installed, run each command after the preceding one succeeds.

```powershell
npm run verify
node scripts/suite.mjs build
```

The build runs Spritz checks, generates its Cargo.lock on first use, builds both NSIS packages and invokes the NSIS 3 compiler. Commit spritz/src-tauri/Cargo.lock after the first successful build. If MakeNSIS is unavailable, install NSIS 3 and point $env:MAKENSIS to the absolute path of makensis.exe. The build also searches the Tauri cache and standard NSIS installation folders.

Distribute installer/out/Soap-Setup.exe. Both applications use the existing Soap icon. Separate setup executables remain under installer/out. Use a clean test machine for all three selections. Test that no selection is blocked, that cancelling works, and that uninstalling one component leaves the other usable.

## Development

Run npm run tauri dev for Shield. Run node scripts/suite.mjs dev for Spritz. Run node scripts/suite.mjs verify to verify Spritz independently. The shared source files remain in the root tree. Spritz has its own permissions, data directory and exclusions. Re-enter any exclusions needed in Spritz. It can send reviewed files to the Windows Recycle Bin. Shield retains the existing engines and quarantine restrictions. No new adware database is included.

## Release and migration

The suite command makes a local installer. It does not sign the suite or publish updates. Existing npm run bundle:windows builds Shield alone. The existing signed updater is only for Shield. Never replace the Shield updater asset with the suite installer. Spritz updates require re-running setup with Spritz selected. The new Windows display name may create a separate installation entry beside earlier Soap builds. Test upgrades before distribution. Keep backups of history, quarantined items and signing credentials. Shield retains the original application identifier. Do not remove existing application data during migration.
