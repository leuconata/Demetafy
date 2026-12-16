# D02.2 - Baseline integration and verification
Date: 2026-12-17 (Australia).
Status: development preview; not accepted, no installer.

## Source provenance
The full 186-file upstream source tree was reconstructed from GitHub, with every blob verified. The resulting tree hash was 8dbcaa8ed9cad133c322d705767a3af8d55b14f4, exactly matching upstream commit a6bfa27524f5cdc853fc3475c42cbcbfed0f3506. The three saved enhancement patches were applied and committed sequentially with index and reverse-applicability checks and whitespace checks. Application changes: 11 files, 312 insertions, 49 deletions. No D02.2 runtime feature changes, schema modifications, dependency or version changes. Desktop version remains 0.1.0; D02.2 is a development milestone.

## Test results
| Verification | Result |
|---|---|
| D01, D02, D02.1 patch apply and reverse checks | Passed individually |
| Node and UI TypeScript type checking | Passed both |
| Existing Vitest suite | 250/250 passed |
| Added discovery regression tests | 20/20 passed |
| Full combined suite | 270/270 passed, 36 files |
| ESLint | Passed |
| Vite production frontend build | Passed, 111 modules |
| Rust compilation / tests | Not run: cargo unavailable |
| Tauri Windows build / installer | Not run: native toolchain and verified sidecar unavailable |
| Native app and isolated-index acceptance | Not run |

Node 24.24.0; locked dependency versions. pnpm 11.25 downloaded dependencies and passed supply-chain checks but returned ERR_PNPM_IGNORED_BUILDS (esbuild 0.28.0 lifecycle script unapproved), so the pnpm wrapper commands did not launch. The installed local tsc, vitest, eslint and vite executables were run directly, without approving or executing the blocked lifecycle script. Generated pnpm-workspace.yaml was excluded. No dependency changes committed.

## Acceptance register
- D02.2-T01: exact source baseline and original main preservation - source passed; remote main to be checked after publication.
- D02.2-T02: apply and reverse check all three patches - passed.
- D02.2-T03: full frontend typecheck, regression suite, lint and build - passed using direct tools.
- D02.2-T04: build Rust + Windows installer with verified sidecar - open.
- D02.2-T05: check preview identifier/index isolation; synthetic import and media audit, verify unavailable sources and no writes - open.
- D02.2-T06: panel persistence, scrolling, archive switching and ResizeObserver; Facebook and Instagram regression - open.
- D02.2-T07: verify original D01, D02 and D02.1 UI acceptance tests and owner approval - open.

Windows frontend-only GitHub Actions workflow proposed in integration branch; successful workflow run is not claimed. Native gates, privacy-safe diagnostics, original WB-03/WB-34, and outstanding enhancement requirements remain open. The audit does not prove ZIP completeness, decode media or repair references.

## D02.3 - Windows native CI
D02.2 frontend workflow passed on Windows on push and PR; evidence is in PR #1. Native preview workflow now configured; execution evidence recorded in the PR after the run. Explicit discovery-only guard and six new native regression tests added. See NATIVE_WINDOWS.md for acceptance gates. Native installer remains an unsigned test candidate until owner validation.

## D02.3.1 - Native build correction
First native CI (run 49905090201; job 153802549236) passed frontend gates and sidecar/notice checks, then failed compiling the preview configuration test with E0283 (generic Tauri runtime not inferred). The correction explicitly types the generated context as Context<Wry>, retaining both config assertions and all isolation safeguards. No runtime feature, schema, dependency or version change. Fresh native CI must pass before packaging and Windows 10 acceptance; no installer was produced by the first run.

## D02.5 - database/configuration backup and startup migration gate
D02.3.1 native CI passed 80 Rust tests, but NSIS packaging failed as pnpm removed the -- argument separator; invoke the pinned Tauri CLI JS entry directly with node and retain --locked. Added manual verified SQLite snapshot + configuration JSON + manifest, folder access, pre-migration choice, unsupported-schema check and transactional migrations. Existing schema stays 8. No source data or cookie contents copied; no automated restore. Frontend checks: 272 tests passed, TypeScript, lint, build passed; new native tests and Windows packaging/runtime acceptance pending. See BACKUP_RECOVERY.md.

## D02.6 - recovery management, Facebook post export and media validation
D02.5 native Windows run 49912608543 succeeded including unsigned NSIS artifact 17053142583. No Windows 10 owner acceptance yet. D02.6 adds catalogue, verification, startup daily/weekly backups, retention review without deletion, exclusive instance lock for cooperating versions, explicit pre-initialization database/configuration restoration and safety backup. Controlled restore requires a healthy existing current-schema index with matching schema objects; malformed or missing live index needs offline recovery. Facebook Posts now exports checked matching or all matching posts to HTML, CSV and JSON; printable A4 HTML opens local browser for Ctrl+P/PDF. No media embedded. Local WebView validation decodes images/first video frame, at most 100 unique references per run with cancellation and JSON evidence; does not assert entire video playback or checksum integrity. Frontend 279 tests in 39 files; TS/lint/build passed. New native tests and installer/runtime acceptance pending. Schema 8 and package 0.1.0 unchanged.
