# Soap Stage 14 defensive review

Baseline is soap-security-review.zip. This patch keeps the supplied branding, versions, installer settings and scan scheduling behaviour. No new dependencies or background file monitoring.

## Controls and changes

- The archive used core:default and no content security policy. The main window now uses a local capability with event subscription, folder selection and Soap commands. The build manifest and soap-ui permission enumerate all 22 handlers. This limits window access. It does not distinguish individual React components within the main window.
- Production scripts, styles and images are local. Production connections are limited to Tauri IPC. Development permits Vite inline code and the local port 1420 WebSocket. Remote development hosts may need separate configuration. Native drag and drop is disabled. Use the folder picker.
- ScanOptions rejects unknown fields. Existing typed modes, scan origins and the scanner's 1–1024 MB file limit remain. Update the Rust and UI contracts together.
- Existing scanner traversal checks reparse points. Custom folder selection now checks each ancestor before scanning and refuses parent steps, symlinks and junctions. Redirected folders may need their direct path. These checks cannot guarantee that the filesystem stays unchanged. Existing quarantine directory checks and verified transfers remain unchanged.
- SQLite keeps foreign keys enabled and disables trusted_schema on the shared history connection. The database remains local and unencrypted. No schema migration, data removal or quarantine changes are included.
- 92 HTTPS-resolved npm lock entries contain integrity metadata and 558 Cargo registry entries contain checksums. Both lockfiles are unchanged. Rust tests now use --locked. Counts cover metadata presence only. No live advisory clearance or package-content validation is claimed.

## Verification

The supplied TypeScript project built against the matching cached dependencies. Node tests passed including three new policy tests. Tauri configuration passed the local CLI JSON schema. SQLite executed the history initialisation SQL in memory with foreign_keys=1 and trusted_schema=0. This did not run the Rust app.

## Windows acceptance checks

1. Run npm ci then npm run verify. Confirm Rust tests, including custom root, scan request and history connection tests. Run npm run bundle:windows for the production build.
2. In development and the installed app, confirm icons, pause/resume, folder selection, history search, scan progress events and Explorer requests. A regular custom folder should scan. A junction should be refused.
3. With disposable data, confirm existing history loads and that quarantine and restore preserve the original file. Verify ClamAV status and definition controls in your environment.
4. If adding a command, update the Rust handler, build manifest and soap-ui permission together. Run npm test again.

No Windows execution, Rust compilation, live ClamAV testing or signing was performed in the review environment.

References: https://v2.tauri.app/security/capabilities/ and https://www.sqlite.org/pragma.html#pragma_trusted_schema
