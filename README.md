# Tauri + React + Typescript

This template should help get you started developing with Tauri, React and Typescript in Vite.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)




Tech:

Rust:	Core antivirus engine, filesystem operations and performance
Tauri:	Native Windows desktop application
React	
TypeScript
Tailwind CSS
Zustand: state management
ClamAV:	Existing open-source malware detection engine
YARA-X:	Rule-based malware detection
SQLite:	Scan history, settings and quarantine metadata
Rayon:	Parallel file processing
Tokio:	Asynchronous background operations
Windows API:	Native Windows integration
SHA-256:	File hashing and known malware identification





## Commands

create necessary folders:

```bash

$folders = @(
    "src/components",
    "src/components/layout",
    "src/components/ui",
    "src/components/dashboard",
    "src/components/scanner",
    "src/components/quarantine",
    "src/components/history",
    "src/components/settings",
    "src/pages",
    "src/store",
    "src/hooks",
    "src/services",
    "src/types",
    "src/utils",
    "src/constants",
    "src-tauri/src/commands",
    "src-tauri/src/scanner",
    "src-tauri/src/detection",
    "src-tauri/src/quarantine",
    "src-tauri/src/database",
    "src-tauri/src/models",
    "src-tauri/src/services",
    "src-tauri/src/utils"
)

foreach ($folder in $folders) {
    New-Item -ItemType Directory -Path $folder -Force | Out-Null
}

```

- React component and Zustand store
- Rust filesystem scanning engine
- Tauri's IPC channels to deliver progress updates from Rust to React.
- SHA-256 file hashing and malware detection using Rust
- ClamAV and YARA-X and Native Rust YARA-X integration
- SQLite


npm run verify will run:
1. Frontend unit tests.
2. Rust unit and integration tests.
3. TypeScript type checking.
4. Vite production build.
5. Rust Clippy analysis.





Further Developments:

~~Archive scanning:	Inspect ZIP, RAR and 7z archives with extraction safety limits.~~
~~Detection improvements:	Improve YARA rules, detection classifications and false-positive handling.~~
~~Quarantine improvements:	Add integrity verification, bulk actions, recovery checks and retention settings.~~
~~Scan exclusions:	Exclude specific files, folders and extensions from scans.~~
~~Adaptive resource management:	Automatically adjust scanner concurrency according to available system resources.~~
~~Interactive scan reports:	Charts, detection breakdowns, searchable results and PDF/JSON/CSV exports.~~
~~Notifications:	Native Windows notifications for scan completion, detections and definition updates.~~
~~Scheduled scans:	Daily, weekly and monthly automatic scans.~~
Application updater:	Signed application updates through GitHub Releases.
~~ClamAV distribution:	Simplify engine installation, setup and definition maintenance.~~
Security audit:	Review Tauri permissions, filesystem operations, quarantine handling and dependencies.
~~Incremental scanning;:	Skip previously scanned, unchanged files while invalidating cached results when definitions change.~~

14	Security audit:	Tauri permissions, IPC validation, filesystem safety, dependency review and database security.
15	Scan exclusions:	Individual files, directories, extensions, persistent settings and exclusion management.
16	Quarantine improvements:	Integrity verification, bulk restore/delete, recovery validation and configurable retention.

17	Detection improvements:	Improved YARA rules, confidence levels, detection classifications and false-positive management.
18	Archive scanning:	ZIP, RAR and 7z inspection, nested archive limits, decompression limits and encrypted archive reporting.
19	ClamAV distribution:	Simplified installation, engine health checks, definition management and recovery.

20	Incremental scanning:	SQLite scan cache, file identity validation, definition-based invalidation and forced rescanning.
21	Adaptive resource management:	Dynamic concurrency, CPU and memory awareness, workload throttling and manual overrides.

22	Interactive scan reports:	Charts, detection breakdowns, filtering, searching and PDF, JSON and CSV exports.
~~23	Native notifications:	Windows notifications for completed scans, detections, failures and definition updates.~~
~~24	Scheduled scans:	Daily, weekly and monthly schedules, missed scans and Windows Task Scheduler integration.~~

25	Application updater:	Signed updates, GitHub Releases integration, update preferences and release notes.

## Stage 14 defensive configuration review

See [the review and Windows checklist](SECURITY-REVIEW.md). Run `npm run verify` and exercise the installed app before release.

## Stage 15 scan exclusions

Under Settings → Scan exclusions, pick an exact file, a folder and its descendants, or enter one final extension such as .log. Click the X to remove a rule. The maximum is 256 rules. Entries persist in the local webview profile, including the selected paths. They are not encrypted. Development and installed profiles may differ.

Rules apply from the next scan, including scheduled and Explorer scans. Excluded content receives no hashing, ClamAV or YARA checks. Limit exclusions to items you trust. Paths use case-insensitive text matching, so names differing only by case are treated as identical. Alternate aliases such as mapped drives can require separate rules. Drive roots, share roots and wildcard patterns are unsupported.

An excluded directory counts once. Soap does not enumerate its contents. Files counted as excluded are individually encountered files, including a direct file target inside an excluded folder. Other skipped entries are reported separately. Older history is retained without inventing exclusion counts.

### Windows smoke test

Create a disposable folder with keep.txt, one.log, single.txt and a nested folder containing inside.txt. Exclude single.txt, the nested folder and .log. Scan the disposable folder. Expect one included file, two excluded files and one excluded folder. Check the saved history and restart Soap to verify persistence. Remove all three rules and repeat. All four files should now be included. Repeat with a scheduled custom scan if enabled. Use only harmless test data.

## Stage 16 quarantine review

Select one or more records in Quarantine. Verify selected checks the stored size and SHA-256 against the local record and checks whether the original path is available. A matching hash does not establish that a file is safe or that the record itself is authentic. Checks are point-in-time. Existing single-file controls remain available when the selection is empty.

Select due uses the locally saved reminder period. The default is no reminder. Available periods are 7, 14, 30, 60, 90, 180 and 365 days. There is no automatic deletion.

Review the listed paths before confirming RESTORE followed by the selection count, or DELETE followed by the selection count. Selected files are handled sequentially. Each restore uses a preflight and the existing verified transfer. Deletion uses the existing audited removal command for each file. Stopping or leaving the page prevents later operations from starting. It cannot undo completed operations or cancel a native operation in progress. Results are shown per item until dismissed or refreshed. A failed or interrupted action should be checked against the refreshed inventory and removal history.

For Windows acceptance testing, use only disposable benign fixtures. Check Verify selected, create a harmless file at one original path, then verify again. Check the occupied path is reported and the replacement is preserved. Confirm a selection cannot be removed using the wrong count. Run the Rust test suite before using real records.

## Stage 17 detection review

Current results and saved history use the same filters. Severity is a review priority inferred from the signature label. High covers labels suggesting ransomware, spyware, worms, viruses or trojans. Moderate covers remaining named antivirus and exact-signature matches. Review covers heuristic, ambiguous or local-only evidence. Tests are labelled separately. Confidence describes the evidence source, without probability estimates. Inspect the underlying signatures before acting.

Expand a result to mark it Reviewed or Suspected false positive. Choose Needs review to clear it. The local profile stores the review against the complete SHA-256 digest, category, engine list, signature text and applicable YARA-X rule fingerprint. Identical content with identical evidence shares a review across paths. Records with incomplete fingerprints remain visible without saved reviews. Clearing webview data clears reviews. Reviews never suppress future scans, edit historical records, change totals or automatically restore files.

Under Settings → YARA-X → Edit local rules, Append PDF review rules adds two optional marker pairs to the draft. These match some legitimate documents and miss encoded or compressed content. They do not parse PDFs. Check draft compiles without saving. Validate and save selects the set for future scans when YARA-X is enabled. One prior custom source is retained locally. Load previous version puts it back in the editor for validation. Existing limits of 64 rules, 64 KiB source and 8 MiB file content apply.

For verification run npm run verify. The Rust test compiles the same .yar file used by the editor against short inert byte strings. Check the draft, undo it, and confirm your existing selection stays unchanged. In a saved report, mark a finding, filter for it, reset filters and clear its review. Confirm the original match count stays unchanged.

## Stage 18 archive inspection

Soap recognises ZIP, RAR and 7z headers during the existing file read, even for renamed containers. Extensions are fallback hints. Unreadable or oversized files can only be identified by name. Excluded files and unvisited folders do not count. Soap hashes and applies YARA-X to the outer file. It streams the original bytes to ClamAV, which handles unpacking and nested content. No archive members are written by Soap. ClamAV may use its own temporary storage.

### Configure the managed engine

1. Run `npm run archives:check` to preview changes to `%LOCALAPPDATA%\Soap\ClamAV\clamd.conf`. This requires an existing configured installation. It does not query live daemon settings.
2. To opt in, stop the Soap-managed engine and quit Soap. Run `npm run archives:configure`. It backs up the previous config alongside the original before replacement. Restart Soap and its managed engine. If startup fails, stop it and restore the printed backup to clamd.conf. External daemons are outside this configuration tool.
3. Enable ClamAV in Settings. The profile enables archive scanning, heuristic alerts, encrypted archive alerts and limit alerts. It caps scan data at 256 MiB per input, file size at 100 MiB, recursion at 8, members at 5,000 and MaxScanTime at 45 seconds. Existing smaller positive limits are retained. Daemon limits affect other input types too. Soap streams at most 100 MiB per file. These controls reduce resource use but cannot guarantee protection against every archive bomb. Time and alert support vary by engine version and format.

### Interpret results

See Engine coverage in the current or saved report. Each candidate has one outer result. No match means ClamAV returned OK. It does not prove every member was decoded. Support varies by installed build, especially RAR. Recognised encrypted archive and limit alerts count as incomplete checks, without creating a malware finding by themselves. The scanner cannot infer unreported limits or identify the exact member from the stream response. Independent local findings remain visible. File actions apply to the entire container. Up to 200 paths and verdicts are saved per scan, favouring alerts. Earlier reports remain readable. Pausing stops Soap's work and excludes the pause from the verdict timeout. A daemon already processing submitted bytes can continue independently.

### Windows acceptance checks

Run npm run verify. Use disposable, harmless samples. Scan a ZIP containing another ZIP, a RAR, a 7z and a renamed copy of a ZIP. Confirm header recognition and compare the saved report. Check a password-protected ZIP with archive alerts enabled. Repeat with ClamAV disabled and verify unchecked counts. Check pause, resume and cancel with a folder of test archives. The archive profile does not activate filesystem monitoring.

ClamAV reference https://docs.clamav.net/manual/Development/libclamav.html

## Stage 19 guided ClamAV setup

ClamAV is a separate Windows installation. Soap does not package third-party executables or automatically download an installer. If both clamd.exe and freshclam.exe already exist under C:\Program Files\ClamAV, skip installation.

1. In PowerShell run `npm run clamav:install` from the project folder. This invokes Windows Package Manager interactively for Cisco.ClamAV. If the package is unavailable, use the official Windows installer at https://www.clamav.net/downloads. The installed app also shows the direct WinGet command in Settings. Keep the default install directory.
2. In Settings → ClamAV setup, choose Recheck. The checklist distinguishes a separately managed engine from the managed instance. An external engine can respond independently of the local installation. Control its lifecycle separately.
3. With the local daemon stopped, choose Create missing files and folders. The managed location is %LOCALAPPDATA%\Soap\ClamAV. Defaults use a local-only TCP listener at 127.0.0.1 port 3310, the Stage 18 archive profile, a database directory, logs and the public FreshClam mirror. Existing files are preserved. Use an ordinary local filesystem with hard links such as NTFS. Linked setup directories are rejected.
4. Choose Update definitions. This needs a network connection. Let FreshClam finish. If an update fails, inspect logs\freshclam.log and respect any indicated retry time. Use Virus definitions for update schedules and checksum checks. An age over 72 hours prompts a check and is not proof of database failure.
5. Choose Start engine, then enable ClamAV for scans. Check the loaded daily version against the on-disk version. A mismatch after updating may require restarting the managed engine. Check logs\clamd.log if startup fails. Run a custom scan on harmless files and inspect engine coverage.

### Repair and recovery

Soap checks expected executable locations, folder and config presence, local listener settings, the managed database path, mirror presence and database headers. It does not validate every daemon option, installer authenticity or engine version. Back up private mirror and custom settings before repair. Files meeting the setup checks are preserved.

Review repair → Back up and repair replaces invalid regular configuration files only, creates missing configuration and saves the original beside its replacement as clamd.conf.<id>.bak or freshclam.conf.<id>.bak. Changes are per file. If interrupted, inspect both configs and the backup folder before continuing. Repair does not erase definitions, quarantine or history. To revert, stop the engine and exit Soap. Copy the matching .bak file back to its original name, preserving the new file separately. Recheck before restarting. Reapply private mirror settings before any update.

Run npm run verify on Windows. Test first-time setup, rechecking with valid custom settings, repair with a disposable configuration, definition updates and startup. Test an independently managed engine without stopping it. The Rust suite uses temporary fixtures, never your actual configuration.

## Stage 20 incremental scanning

**Opt in** under Settings → Incremental scanning. Manual and scheduled scans can reuse eligible no-match results. Scan without cache runs the selected scope with fresh checks, bypassing both cache reads and writes. Exclusions and size limits still apply. Explorer requests always bypass the cache.

The first successful eligible scan populates a separate scan-cache.sqlite database beside soap.db. A cached candidate requires the same recorded path, file length and modification time. Soap reads all bytes, rechecks metadata, computes SHA-256 and checks the current built-in signature list before reusing the previous engine result. It does not rely on timestamps alone. A changed digest triggers fresh engine checks. Recognised ZIP, RAR and 7z archives, files over 8 MiB, errors, incomplete engine checks and matches are ineligible. Other container formats may still be eligible.

The cache is limited to 100,000 entries and 24 hours from insertion. An eligible scan discards entries for other engine policies. The policy incorporates configured engine choices, local rule source, size limit, built-in detection code and, for managed ClamAV, engine version, configuration and installed definition fingerprints. External engines and unverifiable ClamAV configurations fall back to fresh checks. At least one eligible engine is required. Inspect the engine coverage panel for the fallback reason. Definition checks run at scan start. Avoid manually replacing the database or configuration while a scan is active.

Hashed totals include rechecked bytes. Reused counts are separate from current engine verdicts. Reuse can reduce engine work, but hashing the definition files and reading the cache can add startup cost. No speedup is guaranteed. Results are stored locally as path/metadata fingerprints, file digests, policy fingerprints and timestamps. The database is not encrypted or protected from modification by the same Windows user. Disable reuse and clear the cache if local state is untrusted. Clearing it does not touch history, source files or quarantine.

### Acceptance checks

Run npm run verify. With managed ClamAV configured or YARA-X enabled alone, scan a small folder of harmless plain text files twice. Compare saved and reused counts. Change one file and rescan. Use Scan without cache to verify zero hits, then change the local rule source or update definitions and check the next incremental scan. Check a ZIP and a known test finding never contribute a hit. Verify Settings → Clear cache leaves history and quarantine intact.

## Stage 21 adaptive resource management

Select Adaptive on Scan or under Settings → Scanner. Balanced remains the default. The selection applies from the next scan. Fixed Low, Balanced and High modes retain their previous limits of one, two and four workers. Direct single-file scans always use one.

Adaptive mode keeps a pool of up to four workers, bounded by available parallelism. The coordinator limits the number of outstanding files. Already dispatched files finish normally when the target drops. No filesystem watcher, system service or background sampler is added.

Windows system CPU and RAM readings are sampled during progress updates at least one second apart. These are system load readings, not per-process measurements or hard CPU/RAM quotas. CPU requires two samples. Short scans can show a dash. Saved reports contain the last readings, selected limit, ceiling and number of adjustments. Old reports remain readable.

- Start at up to two workers, or one if memory load is at least 85%.
- Reduce to one at 90% CPU or 85% memory. At 75% CPU or 78% memory, reduce the limit by one per sample.
- Allow one more worker after three consecutive readings at or below 55% CPU and 69% memory. Otherwise hold the limit. Missing readings prevent increases.
- At one worker, use the existing low-mode traversal throttle. Resume resets the CPU baseline.

Stage 21 also removes the nested conditional reported by Clippy during ClamAV configuration validation. A second DatabaseDirectory remains invalid.

### Windows acceptance checks

Run npm run verify. Choose Adaptive, use the same harmless folder and cache settings for each test, and watch worker limits during a longer scan. Exercise pause, resume and cancellation. Compare completed file and detection totals with Balanced, open the saved report and check that the last sample is visible. Measure throughput on your PC before choosing a preferred mode.

## Stage 22 — Interactive reports

History charts cover the current page of up to 25 scans. Select a bar to open a report. Compare scans lets you search other pages. Check the scope and scan settings before interpreting differences.

JSON, CSV and print include the complete saved results even when filters hide findings. Review exports for sensitive file paths before sharing. For PDF, choose Microsoft Print to PDF in the Windows print dialog.

The cache count now uses SQLite's signed 64-bit integer type. No database migration is needed.

### Windows checks

Run npm run verify, then npm run tauri dev. Open a historical scan and a new scan. Switch chart metrics, compare the scans, filter findings and check that exports still contain every saved finding. Check a multi-page print preview for long paths and confirm that closing it restores the report.

## Stage 23 — Windows notifications

In Settings, choose which alerts to receive. All are initially off. Use Send test notification to request a single alert without changing preferences. Only fixed messages are used. No file paths, signatures or raw error messages are sent.

A scan sends at most one alert when it returns. Findings take priority over ordinary completion. Cancelled scans can report findings but never ordinary completion. A successful daily definition version change can trigger an alert whether checked manually or automatically.

Run npm run verify and npm run bundle:windows. Install the build and use its Start menu shortcut. Check test delivery with Windows notifications enabled. Check that selected preferences persist after restart, a completed scan produces one alert, cancellation without findings is silent and unchanged definition checks are silent. A successful request does not guarantee that Windows displays a banner.

## Stage 24 — Signed application updates for Windows x64

This stage assumes a public sifzerda/soap repository and x64 NSIS installations. The Settings panel checks manually. It rechecks the requested version, downloads with progress, and uses Tauri's signature verification before installation. Installation can close Soap. Finish scans and maintenance first. A missing latest.json can cause an HTTP error before the first release.

### One-time setup

Run these commands in PowerShell from the project root. Cargo needs to resolve the new updater plugin once. Review and commit Cargo.lock. If you already have an updater signing key, reuse its public file and skip generation. Never replace an existing private key.

```powershell
cargo check --manifest-path src-tauri/Cargo.toml
npm run verify
New-Item -ItemType Directory -Force "$HOME\.tauri" | Out-Null
npm run tauri -- signer generate -w "$HOME\.tauri\soap.key"
npm run updates:key -- "$HOME\.tauri\soap.key.pub"
```

Set a password when prompted. Back up the private key and password securely outside Git. Only the public key belongs in tauri.conf.json. Keep it for subsequent versions. Loss of the signing key can require manual reinstall. Build and install this first configured version manually. Older builds cannot self-update.

### Build each signed release

Choose a new stable version, for example 0.1.1 after 0.1.0. Keep src-tauri/tauri.conf.json, src-tauri/Cargo.toml and package.json aligned. Update package-lock.json with npm install --package-lock-only --ignore-scripts and refresh Cargo.lock with cargo check --manifest-path src-tauri/Cargo.toml after a version change.

```powershell
$credential = Read-Host "Signing password" -AsSecureString
try {
    $env:TAURI_SIGNING_PRIVATE_KEY = "$HOME\.tauri\soap.key"
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = [System.Net.NetworkCredential]::new("", $credential).Password
    npm run updates:bundle
} finally {
    Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY, Env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD -ErrorAction SilentlyContinue
    $credential.Dispose()
}
```

Only after a successful build, attach both files from dist/releases/vVERSION to a GitHub release tagged vVERSION. Use the exact names Soap-x64-setup.exe and latest.json. Publish as latest when ready. No publishing is automated. The signature is embedded in latest.json. Tauri update signatures are separate from Windows Authenticode publisher signing.

### Windows smoke test

Install the earlier configured build. Check Settings → Soap updates against a newer release signed by the same key. Confirm the displayed version and click Download and install. Reopen Soap and check again. Verify no newer release is offered. Confirm that active scans disable installation. Use a separate test repository for negative signature tests, never a production release.





./////////////////////////////////

can i just give you the zip folder 

PS C:\Users\tydam\bootcamp\soap> $kit = "$HOME\Downloads\soap-security-repair-v2"
>> 
>> Expand-Archive "$kit.zip" -DestinationPath $kit -Force                                                        
>>                                                                                                               
>> node "$kit\repair.cjs" --check                                                                                
Project markers 29=yes 33=no 35=no 39=no 45=no 49=no 51=no 52=no 53=no 54=no 55=no                               
Branch development/security                                                                                      
Mixed layout. No changes made. Unmatched files: src-tauri/combined.conf.json, shield/recovery/manifest.json, spritz/privacy-extension/manifest.json
PS C:\Users\tydam\bootcamp\soap> git status
>> git branch -a
>> git log --oneline --decorate -15
On branch development/security
Your branch is up to date with 'origin/development/security'.

Changes to be committed:
  (use "git restore --staged <file>..." to unstage)
        modified:   README.md

Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
        modified:   README.md
        modified:   package.json

  development/core
  development/refactor
* development/security
  feature/clamav
  master
  remotes/origin/HEAD -> origin/master
  remotes/origin/development/core
  remotes/origin/development/refactor
  remotes/origin/development/security
  remotes/origin/feature/clamav
  remotes/origin/master
75834ba (HEAD -> development/security, origin/development/security) package.json
615b958 adding spritz functions
05c9b03 adding spritz
e5f2d82 development
f0edebe Consolidate Git exclusions and protect signing credentials
09ac16d Add archive recognition, ClamAV inspection limits and archive coverage reporting
b82d3da Improve detection classification, evidence, false-positive reviews and YARA rule management
a072bf3 Add persistent scan exclusions and quarantine integrity and bulk management
2fae170 Harden Tauri permissions, scan validation and database configuration
cbc5925 Finalise Soap branding and native Windows icons
d17cbb8 icons
cf7415f (origin/master, origin/HEAD, master) merge feature into master
334e6f3 (feature/clamav) Merge refactoring into feature/clamav
fa48936 (origin/development/refactor, development/refactor) md
177521f Complete Soap refactor and consolidate regression testing


 