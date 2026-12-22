# ˚.• ݁‧🧼˚.• ݁‧ Soap: Shield Virus Scanner + Spritz System Maintenance

## Releases

Version 0.1.0 is available for [download](https://github.com/sifzerda/soap/releases/latest)

## Table of Contents

- [Releases](#releases)
- [Description](#description)
- [Badges](#badges)
- [Visuals](#visuals)
- [Installation](#installation)
- [Tech](#tech)
- [Support](#support)
- [Contributing](#contributing)
- [Authors and Acknowledgment](#authors-and-acknowledgment)
- [License](#license)
- [Project Status](#project-status)
- [Tasks](#tasks)

## Description

Soap is a 2-in-1 lightweight program containing Shield: antivirus and malware removal tool, and Spritz: a system cleanup and maintenance tool. The app is available as a downloadable executable for installation and offline use on desktop. The installation allows users to select whether to install Shield and Spritz, or either separately. If the user downloads either separately, the Soap app will exclusively feature that tool for use. 

A fullstack app built with React front-end, Rust backend scan system, desktop app bundling with Tauri. It uses a local database of recognized malicious file hashes using SQLite. Zustand store 

### Features:

- Windows installer

🛡️➕ Shield:

- Quick scan, full scan, custom scan
- Quarantining or permanent deletion of confirmed threats
- Scan results UI, serialized serde_json scan reports saved in SQLite (rusqlite library) database
- Zustand store: Persistent scan history, settings, scan scheduling, scan exclusions, notifications
- Background monitoring
- Archive scanning: scan ZIP, RAR and 7z archives before content extraction.
- Detection classifications and false positive handling
- Quarantine viruses or suspicious files: integrity verification, bulk actions (restore/delete), recovery checks, and retention settings
- Scan exclusions: exclude specific files, folders, and extensions from scans
- Adaptive resource management:	Automatically adjust scanner concurrency according to available system resources.
- Interactive scan reports:	Charts, detection breakdowns, searchable results and PDF/JSON/CSV exports.
- Notifications: Native Windows notifications for scan completion, detections and definition updates.
- Scan scheduling: Automate daily, weekly and monthly scans.
- Application updater: Check for updates through GitHub releases
- ClamAV distribution: engine installation, setup and definition maintenance.- Incremental scanning;:	Skip previously scanned, unchanged files while invalidating cached results when definitions change.

🧴🫟 Spritz

- System cleaning, storage management, privacy and maintenance
- Registry of cleanup file categories (.temp, .dmp, .wer, thumbnail caches, recycle bin files etc)
- Multi-Browser cleaner: Chrome, Edge, Firefox, Brave, Opera, Vivaldi
- Browser setting preservation: open browsers mid-scan, customized file selection, password and autofill, cookie and history
- Automatic cache folder discovery
- Running application detection
- Existing cleanup exclusions and history, protected files
- Disk Analyzer
- Duplicate file finder
- Startup Manager: Startup and Scheduled Task Review
- Multi-Application uninstaller
- Residual File and Folder Detection: Detection of potentially abandoned application folders
- Browser Privacy Cleaner
- Shield Adware and PUP Detection, Adware and PUP Database
- Browser Hijacker and Network Configuration Review

## Badges

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)

![JavaScript](https://img.shields.io/badge/javascript-%23323330.svg?style=for-the-badge&logo=javascript&logoColor=%23F7DF1E) ![TypeScript](https://img.shields.io/badge/typescript-%23007ACC.svg?style=for-the-badge&logo=typescript&logoColor=white) ![Rust](https://img.shields.io/badge/rust-%23000000.svg?style=for-the-badge&logo=rust&logoColor=white) ![Tauri](https://img.shields.io/badge/tauri-%2324C8DB.svg?style=for-the-badge&logo=tauri&logoColor=white) ![GitHub](https://img.shields.io/badge/github-%23121011.svg?style=for-the-badge&logo=github&logoColor=white) ![HTML5](https://img.shields.io/badge/html5-%23E34F26.svg?style=for-the-badge&logo=html5&logoColor=white) ![TailwindCSS](https://img.shields.io/badge/tailwindcss-%2338B2AC.svg?style=for-the-badge&logo=tailwind-css&logoColor=white) ![ESLint](https://img.shields.io/badge/ESLint-4B3263?style=for-the-badge&logo=eslint&logoColor=white) ![React](https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB) ![Vite](https://img.shields.io/badge/vite-%23646CFF.svg?style=for-the-badge&logo=vite&logoColor=white) ![Zustand](https://img.shields.io/badge/zustand-%234A4A4A.svg?style=for-the-badge&logo=zustand&logoColor=white) ![SQLite](https://img.shields.io/badge/sqlite-%2307405E.svg?style=for-the-badge&logo=sqlite&logoColor=white) ![YAML](https://img.shields.io/badge/yaml-%23CB171E.svg?style=for-the-badge&logo=yaml&logoColor=white) ![Jest](https://img.shields.io/badge/jest-%23C21325.svg?style=for-the-badge&logo=jest&logoColor=white) ![Windows](https://img.shields.io/badge/windows-%230078D6.svg?style=for-the-badge) ![Tokio](https://img.shields.io/badge/Tokio-000000.svg?style=for-the-badge&logo=Tokio&logoColor=white)

## Visuals

![pic1](https://github.com/user-attachments/...)
![pic2](https://github.com/user-attachments/...)
![pic3](https://github.com/user-attachments/...)

## Installation

Download the installer from the latest release link, [above](#releases)

## Tech

- [React](https://reactjs.org/)
- [TypeScript](https://www.typescriptlang.org/): Type safety and frontend logic
- [Tauri](https://tauri.app/): Native Windows desktop application
- [Vite](https://vitejs.dev/): Production build
- [TailwindCSS](https://tailwindcss.com/)
- [Zustand](https://github.com/pmndrs/zustand): State management
- [Rust](https://www.rust-lang.org/): Core antivirus engine, filesystem operations and performance
- [ClamAV](https://www.clamav.net/): Existing open-source malware detection engine
- [YARA-X](https://virustotal.github.io/yara-x/): Rust-based Malware detection engine
- [SQLite](https://www.sqlite.org/): Scan history, settings and quarantine metadata
- [Rayon](https://github.com/rayon-rs/rayon): Parallel file processing
- [Tokio](https://tokio.rs/): Asynchronous background operations
- [Windows API](https://learn.microsoft.com/en-us/windows/win32/): Native Windows integration
- [SHA-256](https://csrc.nist.gov/pubs/fips/180-4/upd1/final): File hashing and known malware identification
- [Yaml](https://yaml.org/)
- [Jest](https://jestjs.io/)

## Support

For support, users can contact me through my portfolio contact form: [here](https://next-portfolio-sifzerdas-projects.vercel.app/contact)

## Contributing

Any contributions you make are greatly appreciated.

If you have a suggestion that would make this better, please fork the repo and create a pull request. You can also simply open an issue with the tag "enhancement". 
1.	Fork the Project
2.	Create your Feature Branch (git checkout -b feature/NewFeature)
3.	Commit your Changes (git commit -m 'Add some NewFeature')
4.	Push to the Branch (git push origin feature/NewFeature)
5.	Open a Pull Request

## Authors and Acknowledgment

The author acknowledges and credits those who have contributed to this project, including:

- ClamAV
- YARA-X

## License

Distributed under the Apache License v2.0. See LICENSE.txt for more information.

## Project Status

This project is complete, but will undergo further development to enable:

- USB scan
- Context menu scans (select a file in Windows Explorer)
- System tray integration

## DEV Commands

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

```bash
npm run verify
```
will run: 
1. Frontend unit tests.
2. Rust unit and integration tests.
3. TypeScript type checking.
4. Vite production build.
5. Rust Clippy analysis.