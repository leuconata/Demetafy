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
