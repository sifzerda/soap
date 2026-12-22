# Soap setup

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

## Stage 54 | Repair and component changes

Use the suite installer under your normal Windows account. Setup preselects a recognised current-user edition. Keep its selection to reinstall the same edition. Use the same or a newer installer. This reinstalls program files and does not repair databases. Back up your data first, review quarantined items and quit the app including the tray.

To change editions, select the desired components. The installer offers to open Windows Installed Apps. Remove the previous edition there. Leave any option to delete application data unchecked. Return to Setup and click Install again. If either step fails, check Installed Apps and use the original installer for recovery. Setup does not run uninstall commands from registry strings. It does not merge settings or make backups. Retaining data depends on the uninstall choices. Shield and combined share com.sifzerda.soap. Standalone Spritz uses com.sifzerda.spritz. Review any manually imported Windows scheduled tasks after a change. ClamAV stays separately installed.

Only standard current-user x64 Soap NSIS registrations are managed. Machine-wide, multiple and unrecognised registrations require manual review. Other Windows accounts, portable copies and direct runs of the internal edition installers are outside this check. The final check reads registration metadata only.

Run node scripts/check-installer.mjs to compile the wrapper in a temporary directory with inert placeholders. This does not run any installer. Build the real wrapper with node scripts/suite.mjs build. Test all three fresh selections and repairs, cancelled switches, conflicting registrations, and the six edition changes in a disposable Windows profile. Verify the single Start entry, saved scan history, preferences, and application launch after each applicable change. Do not publish until these checks pass.

Spritz Developer measures known package caches and selected project folders. Results are bounded estimates. Only recognised npm and ServiceHub logs in the Developer tab can be selected for recycling.

## Stage 48 | ClamAV
The x64 suite installer offers a separate, optional WinGet install for Shield or combined editions. Leave it off for Spritz. Internet and the Windows App Installer WinGet alias are required. ClamAV is maintained and uninstalled separately. The option skips silent installs and avoids replacing an existing or partial installation.

Test on a clean Windows account with Shield, combined and Spritz-only selections. Check cancellation, unavailable WinGet, existing binaries and partial installations. After installation open Shield > Settings > Detection. Recheck, create missing configuration, update definitions, start the engine and enable future scans. Confirm Ready and inspect the ClamAV coverage of a quick scan. An externally managed daemon is outside this workflow.
