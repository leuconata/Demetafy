# Demetafy enhancement requirements (D02.2 reconciliation)
Provisional carry-forward IDs; reconcile with the D01 detailed register (92 requirements, 76 planned acceptance tests, 21 work packages). No user acceptance inferred.

| ID | Requirement | D02.2 baseline status |
|---|---|---|
| DEM-001 | Auto-discover related archive ZIPs | Open; manual multipart selection exists |
| DEM-002 | Incomplete archive warnings | Partial; D02.1 single-ZIP warning |
| DEM-003 | New or merge account | Open; same-export re-import exists |
| DEM-004 | Extracted folder source | Open |
| DEM-005 | Validate Facebook post references | D02.1 read-only exact-path audit; native runtime unverified |
| DEM-006 | Repair references | Open |
| DEM-007 | Unified date/keyword search | Partial D02; date filters local, global active archive only |
| DEM-008 | Boolean search | D02.1 Posts implementation; global Boolean open |
| DEM-009 | Keyword counts | D02 implementation; unit tests added |
| DEM-010 | Drag splitters | D02.1 width slider only; drag open |
| DEM-011 | Navigation / layout | Partial layout; navigation open |
| DEM-012 | Persistent diagnostics | Open; dev console exists |
| DEM-013 | Log management | Open |
| DEM-014 | ResizeObserver error | Unverified |
| DEM-015 | Integration / regression / acceptance | Integration and frontend verification; native and user acceptance open |

Existing upstream audit remains authoritative for upstream quality findings, including WB-03 and WB-34. Do not close these from frontend test results.

D02.3 supplements DEM-005 and DEM-015 with native ZIP-audit, preview-isolation, sidecar checksum and Windows NSIS build gates; see NATIVE_WINDOWS.md. Windows 10 runtime and owner acceptance remain separate.

D02.3.1: DEM-015 native test compilation correction (E0283); original test and all acceptance gates remain required. First native CI failed before packaging; retest pending.

## D02.5 backup / recovery
| ID | Requirement | Status |
|---|---|---|
| DEM-016 | Manual verified SQLite and configuration backups, access folders | Implemented; native and runtime verification pending |
| DEM-017 | Offer pre-migration backup at startup; failure blocks migration; reject newer schema | Implemented; native and runtime verification pending |
| DEM-018 | Offline recovery documentation and supervised rehearsal | Documented; rehearsal outstanding |

## D02.6
| ID | Requirement | Status |
|---|---|---|
| DEM-019 | Backup catalogue, open and manual verify | Implemented; Windows acceptance open |
| DEM-020 | Daily/weekly startup backup and retention review | Implemented; automatic deletion deliberately excluded |
| DEM-021 | Restore matching-schema database/config independently; safety backup first | Implemented; native and disposable rehearsal pending |
| DEM-022 | Facebook post export all matching/checked matching in HTML/CSV/JSON | Implemented; frontend tests passed; native dialogs pending |
| DEM-023 | A4 print and PDF via default browser | Implemented; text and references only; actual printing pending |
| DEM-024 | Local image/first-video-frame validation, cancellation and report | Implemented; classifier/cancellation tests passed; WebView decode UAT pending |
| DEM-025 | Media embedding, complete video decode, CRC audit and Instagram equivalent | Open |

## D02.7 approved scope
D027-R01–R06: draft and applied search; nested Boolean criteria and field operators; responsive keyword index and configurable exclusions; top search target; matching-set bulk checks; consistent checked/all scope. Implemented in local preview, frontend automated checks passed, Windows acceptance outstanding.
D027-R07–R10: scalable post images, native print and PDF, portable media HTML ZIP, configurable CSV. In progress; no change to production data, schema or main.

D027-R07–R10 local preview implementation: configurable image presentation; raster PDF and WebView print preview, HTML ZIP with media + manifest, CSV column order/profile. Preview output size ceiling 64 MiB, per-media 32 MiB, PDF 250 pages; split larger selections, future streaming export needed. No native verification claimed.
D027-R11 (owner requested): optional per-image captions beneath images, respecting display/export settings. Explicit caption/description in post media JSON (new imports); exact URI album description/title when unambiguous. No post text substituted for missing captions.
D027-R12 (owner requested): optional comments and reply threads beneath posts when supplied by archive and reliably associated. Pending source-structure evidence and association design; no schema change authorised. Preserve original text, author/date when present; never infer association by text or date alone; clearly distinguish missing archive data from no comments.
D027-R07 clarification: exactly five named presentation presets Thumbnail, Small, Medium, Large, XLarge (full width), no cropping/truncation and preserve aspect ratio. Default print/HTML inherits selected size, override available; migrate old Full preference to XLarge without schema change.

## D02.8 approved scope
- D028-R01: Named source collections, create/rename/copy/attach/detach and all-service repeat registration. Partial implementation, native acceptance pending; active browse scope is still individual source. No source files deleted.
- D028-R02: Schema 9, verified backup mandatory before migration; one initial set per existing archive. Synthetic SQL rehearsal passed.
- D028-R03: Conservative read-only overlap candidate preview (same nonempty Facebook ID or explicit account confirmation where IDs absent, timestamp; text-only candidate counts). Actual merge, provenance reconciliation, conflict review and combined post browsing/export **open**.
- D028-R04: Remove source membership without deleting indexed data or original files. Implemented; native acceptance pending. Reattach via registered source. Source relocation, folder intake, actual consolidated removal counts, persistent active set and shared set browsing **open**.
- D028-R05: D02.7 comments still pending source structure and safe association; all prior acceptance requirements retained.

D028-R03 partial completion: set-scoped Facebook timeline, source-aware publication/validation and separate reversible reviewed exact text-only pair consolidation. Disjoint pairs with ambiguous repeated observations withheld. Conflicting IDs cannot be overridden; explicit same-account confirmation needed when IDs absent. Media-bearing and changed observations preserved as separate rows. Full merge acceptance remains open.

## D02.8 owner UAT corrections (18 December)
- D028-U01: Check/uncheck preserves current timeline position and mounted post identity; all-matching list is independent of check state. Local implementation; Windows UAT pending.
- D028-U02: Checked-only list retains unchecked rows until Refresh checked list or deliberate change of search/scope; bulk checks affect displayed IDs, exports/validation use current live checked scope. Local implementation; Windows UAT pending.
- D028-U03: Media validation visibly reports start, progress, current reference, completion/cancellation/error and outcome totals. Retain 100-reference safety limit and first-frame limitation. Local implementation; Windows UAT pending.
- D028-U04: Scale by long edge with aspect ratio retained, landscape and portrait dimensions swapped proportionately; A4 orientation width/height explicit. Local implementation; Windows visual UAT pending.
- D028-U05: Suppress exact Meta default Mobile Upload(s) and Photo Upload(s) captions, case/whitespace insensitive, including indexed and album fallback; retain actual captions and original structured data. Local implementation; Windows UAT pending.
- D028-U06: Independent default-on print/PDF/HTML options for date/time, post number/source, and post heading/attribution. Hiding heading hides all titles, not body text or images. JSON/CSV and ZIP provenance manifest unaffected. Local implementation; Windows UAT pending.

## D02.8 follow-up search usability (owner UAT)
- D028-U07: Search draft and keyword filter controls retain focus and caret while typing; draft only applies explicitly. Stable event binding corrected; compiler output checked; Windows UI acceptance pending.
- D028-U08: Keyword index explicit expand/collapse; lazy asynchronous build, cached sorted eligible list, responsive substring filter, visible loading/error/empty counts, 50-row pages. Windows UI acceptance pending.
- D028-U09: Show all images checked = lazy automatic images for visible posts; unchecked = text-only timeline with per-post Show images/Hide images and full media viewer. No duplicate media mode control. Restore old settings conservatively; export scope/image options remain separate.
- D028-U10: Named saved complete filter drafts (Boolean search, dates, anniversary, nested groups); save, recall without applying, explicitly update or delete, persist in backed-up local configuration; no index schema change. Maximum 50 saved filters and 64 KiB UTF-8 total; validated group tree and unique names. No independently insertable reusable subgroups in this iteration.
