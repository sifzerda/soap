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