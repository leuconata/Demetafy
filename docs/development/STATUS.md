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

## D02.7A - advanced search and selection
Local feature/d02-7 from D02.6 reconstructed commit 6f69c48; no production schema or archive changes. Draft/apply/all/clear and nested criteria; paged keyword list and cancellable background counting; scoped post search, selection and checked-only display. New configuration keys covered by backup allowlists. TypeScript, lint, frontend build and 286 Vitest tests passed (40 files), including 14,576 synthetic terms. Native UI/benchmark and CI not yet verified.

## D02.7B - publication and caption display
Separate native WebView print request (preview, explicit print click) and actual PDF output via bounded raster A4 pages. PDF text is not searchable; Windows WebView print/native output remains unverified. HTML ZIP includes relative media, manifest with missing references, local-only reads from explicitly scoped archive, safe filenames, cancellation between media reads, and 64 MiB output / 32 MiB per-media bound. Images decode into proportionate print pages; video is a labelled reference in PDF, optional file in ZIP. CSV profiles and presentation sizing saved and covered by backup. Optional image captions use explicitly indexed description/caption from newly imported post media JSON, or unambiguous album-photo description/title by exact URI for existing indexes; no schema change. Comments are not indexed and cannot reliably be associated with posts, so deferred pending representative sanitized comment structures/identity design; no speculative association. Frontend 296 tests in 41 files passed before final hardening. Native Rust build/Windows print acceptance pending.
Owner clarified five image presets: Thumbnail, Small, Medium, Large and XLarge; no cropping, full aspect ratio. Presentation and export share these presets; persisted legacy Full maps to XLarge.

## D02.7C - regression and acceptance rehearsal
Final local TypeScript (Node/UI), ESLint, Vite and 297/297 Vitest tests in 41 files passed. Independent synthetic binary rehearsal: pdfinfo recognized two A4 pages, PDF 1.4; pdfimages recognized two embedded JPEG image objects. Python ZIP testzip passed and extracted two images byte-identical. This verifies serialization, not native Canvas/WebView rendering or print layout. Synthetic acceptance archive prepared with 7 posts, two valid photos (wide/tall), one missing reference, explicit captions; no private data. Windows native tests, UI timings, print/PDF layout, archive/Instagram regression and actual owner acceptance still open. CI workflow allows isolated feature/d02-7 tests only; existing integration-branch installer workflow remains gated and unchanged for that branch. No installer publication or main merge authorised.

## D02.8 partial development checkpoint
On isolated feature/d02-8 derived from feature/d02-7; owner approved D02.8 and preceding modifications. Schema 9 adds independent working_sets and working_set_sources, with per-source initial sets. New source registration moved out of Settings; names, duplicated membership, attach/detach and source selection. Read-only comparison candidates only; combined scope, true reconciliation/merge, folder intake, relocation and comments remain open. No production migration, native runtime acceptance, or release. Python SQLite rehearsal verified schema-8 backup, transaction migration, source registration, idempotent sharing/detach, restoration and unchanged synthetic source marker. This is not the native backup-command or Windows end-to-end test. D02.7 297 automated tests retained; final checks recorded in checkpoint notes.

## 18 December D02.8 test candidate
Schema 10 extends named sets with explicitly reviewed, reversible exact text-only post pairs. Combined Facebook timeline loads only set members and carries archive and merged-pair provenance. Source ID participates in media viewer, validation, ZIP and PDF resolution. Other surfaces remain source scoped. Exact media-bearing overlap, unknown comments, folder archives, relocation, multi-way/edited revision reconciliation and native Windows UAT remain open. Candidate packaging enabled only on isolated discovery branch, after CI; no main merge or production release.

## D02.8 owner UAT correction candidate
Prior source 42fc048 and Windows native workflow 50211527551 produced artifact 17189386643. The follow-up implements D028-U01–U06 (stable checked selection, deferred checked-only refresh, progress/outcome summary, long-edge media sizing, generated caption suppression, optional publication metadata). Local Node/UI TypeScript, ESLint, Vite, 303/303 Vitest tests in 41 files passed. No schema, dependency, settings schema, production data or source archive change. Native Windows runtime and owner UAT not yet verified; previous open scope remains open.

## D02.8 additional owner UAT corrections
Stable Apply/All handler avoids reading reactive draft state during the search panel's DOM construction; Vite-transformed output confirms direct handler reference. Explicit keyword disclosure, lazy background index and stable filtering; automatic versus individual inline image expansion; named complete filter drafts with local configuration backup/restore allowlist on frontend and Rust. 309/309 Vitest tests in 43 files, TypeScript, lint and frontend production build passed. Chromium executable unavailable in local environment; actual focus/caret, media expansion and keyword panel interaction require native Windows UAT. No schema or source archive changes. Prior UAT and limitations remain open.
