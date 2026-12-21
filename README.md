# Tauri + React + Typescript

This template should help get you started developing with Tauri, React and Typescript in Vite.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)





Technology	Purpose
Rust	Core antivirus engine, filesystem operations and performance
Tauri	Native Windows desktop application
React	User interface
TypeScript	Type safety and frontend logic
Tailwind CSS	Styling
Zustand	Application state management
Lucide React	Interface icons
ClamAV	Existing open-source malware detection engine
YARA-X	Rule-based malware detection
SQLite	Scan history, settings and quarantine metadata
Rayon	Parallel file processing
Tokio	Asynchronous background operations
Windows API	Native Windows integration
SHA-256	File hashing and known malware identification

6. Recommended Rust libraries
Library	Purpose
walkdir	Recursive directory scanning
rayon	Multithreaded processing
tokio	Asynchronous operations
sha2	SHA-256 hashing
rusqlite	SQLite database
serde	Data serialisation
notify	Filesystem change monitoring
windows	Windows API access
yara-x	Malware detection rules
reqwest	Downloading definition updates
tracing	Application logging
thiserror	Error handling
uuid	Unique quarantine identifiers

8. How difficult would it be?
Application scope	Difficulty
Basic file scanner	3/10
Known malware hash scanner	4/10
ClamAV-powered antivirus	5/10
Multi-engine malware scanner	6/10
Quarantine and restoration system	6/10
Real-time antivirus	8/10
Kernel-level protection	10/10
Commercial antivirus competitor	10/10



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

Archive scanning:	Inspect ZIP, RAR and 7z archives with extraction safety limits.
Detection improvements:	Improve YARA rules, detection classifications and false-positive handling.
Quarantine improvements:	Add integrity verification, bulk actions, recovery checks and retention settings.
Scan exclusions:	Exclude specific files, folders and extensions from scans.
Adaptive resource management:	Automatically adjust scanner concurrency according to available system resources.
Interactive scan reports:	Charts, detection breakdowns, searchable results and PDF/JSON/CSV exports.
Notifications:	Native Windows notifications for scan completion, detections and definition updates.
Scheduled scans:	Daily, weekly and monthly automatic scans.
Application updater:	Signed application updates through GitHub Releases.
ClamAV distribution:	Simplify engine installation, setup and definition maintenance.
Security audit:	Review Tauri permissions, filesystem operations, quarantine handling and dependencies.
Incremental scanning;:	Skip previously scanned, unchanged files while invalidating cached results when definitions change.





14	Security audit:	Tauri permissions, IPC validation, filesystem safety, dependency review and database security.
15	Scan exclusions:	Individual files, directories, extensions, persistent settings and exclusion management.
16	Quarantine improvements:	Integrity verification, bulk restore/delete, recovery validation and configurable retention.

17	Detection improvements:	Improved YARA rules, confidence levels, detection classifications and false-positive management.
18	Archive scanning:	ZIP, RAR and 7z inspection, nested archive limits, decompression limits and encrypted archive reporting.
19	ClamAV distribution:	Simplified installation, engine health checks, definition management and recovery.

20	Incremental scanning:	SQLite scan cache, file identity validation, definition-based invalidation and forced rescanning.
21	Adaptive resource management:	Dynamic concurrency, CPU and memory awareness, workload throttling and manual overrides.

22	Interactive scan reports:	Charts, detection breakdowns, filtering, searching and PDF, JSON and CSV exports.
23	Native notifications:	Windows notifications for completed scans, detections, failures and definition updates.
24	Scheduled scans:	Daily, weekly and monthly schedules, missed scans and Windows Task Scheduler integration.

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
