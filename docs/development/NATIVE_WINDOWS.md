# D02.3 Windows native preview

Build on the integrated D02.2 feature branch, not main. Windows Server 2022 x64 CI; Node 24, pnpm 10.11.0, Rust 1.100.1; locked dependency graphs. NSIS current-user installer only, unsigned. Product version remains 0.1.0; development milestone and commit ID identify the candidate. The previous discovery config and original production config are untouched.

The release overlay sets a distinct product name, executable name and identifier. The `discovery-preview` feature guards both the identifier and resolved app-data directory suffix before any index open. New tests check compiled config and directory rejection. This is a logical isolation guard, not a test of user-created junctions or a complete Windows installation/runtime test.

The read-only media audit was extracted into a testable helper, without changing its algorithm. Synthetic ZIP tests cover multipart exact paths, unique references, missing source, empty source list, invalid JSON and no ZIP writes. No new dependencies or database migrations.

## Sidecar
Pinned immutable release 2026.12.12, Windows x64 executable. SHA-256: 4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6 (official GitHub asset digest). `scripts/prepare-windows-sidecar.ps1` downloads to temporary files, checks pinned SHA-256 and only moves verified files into place, including upstream licence and notices. No archive/cookies are supplied and no media recovery is invoked.

Source: https://github.com/yt-dlp/yt-dlp/releases/tag/2026.12.12
Source files: https://github.com/yt-dlp/yt-dlp/tree/2026.12.12
Tauri Windows bundling: https://v2.tauri.app/distribute/windows-installer/

## Acceptance
- T01: pinned sidecar and notice digests match in CI.
- T02: frontend checks and Rust test suite pass on Windows (compiled preview context).
- T03: NSIS x64 installer built and SHA-256 artifact staged; no GitHub Release, no auto-merge.
- T04: owner verifies hash, installs discovery preview alongside production, confirms distinct app name and data directory, and verifies production untouched.
- T05: synthetic Facebook ZIP import, audit missing paths and persistence; then accepted local-copy test. No production data transfer.
- T06: D01/D02/D02.1 regression, ResizeObserver, Windows 10 and approval.

Download the workflow artifact only after a successful run. Keep the draft pull request unmerged. A signed and accepted release remains a later decision.
