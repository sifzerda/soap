# Soap Stage 50 defensive review

Scope covers the Stage 49 source snapshot and Stage 50 changes. Treat the Windows release as pending verification. This review covers configuration, existing safeguards and regression tests. It does not certify installed binaries or clear dependencies against current advisories.

## Findings and changes

- The supplied root ignore file omitted local environment files, signing material and databases. Added root rules. The index check counts tracked paths matching these patterns without printing file contents or filenames. It does not inspect arbitrary file contents, Git history or files outside the repository. Keep private keys outside the repository. Review previously tracked sensitive files separately. Ignoring files does not untrack them.
- Shield and combined expose their native commands to the local main window. Spritz has a separate capability. Existing IPC registration tests compare each manifest and command set. The new tests pin the window permissions, inherited configuration and optional browser permissions. Combined modules share one window and trust boundary.
- Existing Rust tests cover custom root validation, link handling, destination conflicts, hash verification, confirmation and interrupted quarantine removal. Diagnostics tests cover omitted text fields, log rotation and write failures. No native tests ran in the packaging environment.
- History and incremental cache now request SQLite secure_delete ON and trusted_schema OFF. History retains foreign key checks. The initialisation SQL was checked with in-memory SQLite. This is local unencrypted storage. The change does not erase existing records, journals or backups, and can add write overhead.
- The supplied npm inventory has 92 registry packages with integrity metadata and six bundled packages. The main Cargo snapshot has 558 registry checksum entries. Offline checks review metadata format and approved sources only. Recheck after refreshing lockfiles.
- The snapshot lacks a Spritz Cargo.lock and its main lock lacks tauri-plugin-updater. The updater public key is blank. The release check treats these and unavailable Git metadata as pending. Your repository may already contain the missing configuration.
- Release scripts stage separate Shield and combined feeds. Existing tests cover edition URLs, signing key metadata and optional ClamAV setup. They do not execute a Windows installer or verify a real signed release.

## Windows acceptance checklist

Run from the Soap root. Review any lockfile changes before committing.

1. Run npm run security:check. Inspect any tracked-file warning locally using git ls-files. Resolve warnings before release. Do not share private values.
2. Run cargo check --manifest-path src-tauri/Cargo.toml --features combined and cargo check --manifest-path spritz/src-tauri/Cargo.toml.
3. Run npm run verify and node scripts/suite.mjs verify. Include the native quarantine, database, scan cache, diagnostics, custom targets and scan options tests.
4. When preparing a signed release configure the existing matching public key using npm run updates:key -- "C:\path\soap.key.pub". Run npm run security:release from a Git checkout. This manual release check does not publish files.
5. For current dependency advisories run npm audit and, with cargo-audit installed, cargo audit --file src-tauri/Cargo.lock and cargo audit --file spritz/src-tauri/Cargo.lock. These checks require network access and may contact registry or advisory services. Review findings before changing versions.
6. Use a disposable Windows test profile. Check normal folder selection, cancelled scans, quarantine verification and conflict handling with harmless fixtures. Review logs for unexpected personal information. Test Shield, Spritz and combined setup and the signed update flow in a test release environment. Confirm Spritz-only does not install ClamAV and combined upgrades retain both modules.
