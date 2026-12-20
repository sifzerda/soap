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


