# D02.5 - Backup and recovery

The discovery preview provides Settings > Backup & recovery. Close other Demetafy instances before backups/upgrades. Choose the default backups directory or any existing trusted local or attached-drive directory. The app creates a unique timestamped directory per backup; failed/incomplete sets remain marked .partial and are not accepted backups. No automatic deletion or retention limit.

Contents:
- index.sqlite: SQLite online backup, including committed WAL data; integrity_check must return ok.
- configuration.json: explicit current WebView settings (appearance, autoplay, downloads, avatar opt-in, cookie file **path**, discovery layout/filter preferences). Cookie contents, unknown WebView keys, source archives, downloaded media and caches are excluded. This JSON is a configuration export, not a copy of browser-internal files.
- manifest.json: identifier, app version, schema, timestamp, reason, integrity result. Backups can contain private messages and paths and are not encrypted by the application. Store securely, preferably on a separate drive.

Open data folder, Open default backups, and Open latest backup this session provide file access; the selected external backup path is shown too. Older external sets can be opened in Explorer at the chosen location. Do not edit a live database. There is no automatic restore/replace in this preview. To recover, close every instance, preserve current index.sqlite, WAL and SHM together in a separate safe backup directory, verify backed-up schema and application identifier, and use an appropriate version of the application for a supervised offline restore. Reapply configuration through Settings from the JSON; do not blindly enable previously opted-in network access. Keep original ZIPs and media backed up separately. Do not mix production and discovery preview indexes.

## Startup policy
Before opening the database for writing, inspect PRAGMA user_version read-only. For an existing older schema, explicitly offer Back up and continue (default recommendation), Continue without backup (warning confirmation), or Exit. The app does not initialize before this choice; failed backup blocks migration. Fresh or same-schema indexes do not prompt. Higher/unsupported schemas or missing index with stray WAL/SHM/journal files are blocked. Recheck schema before migration; run migration sequence and schema marker in one SQLite transaction. No schema number increase in D02.5 (still 8). Future database-changing upgrades MUST increment schema version and implement their migration; no hidden data-changing upgrade steps. Multiple app processes are not locked out globally; close other instances.

## Acceptance gates
- B01: snapshot includes committed WAL, schema unchanged, integrity check, JSON and manifest.
- B02: settings whitelist (no cookie contents), default and external destination, open folders, repeat backup never overwrites prior set.
- B03: older schema prompt; cancel leaves schema unchanged; failure (unwritable folder) blocks upgrade; decline explicitly confirmed.
- B04: upgrade runs after backup, transaction rolls back on failure, newer schema rejected, orphaned recovery files blocked.
- B05: fresh/same schema startup without prompt; verify startup and backup in packaged Win10 preview.
- B06: offline recovery rehearsal on disposable copies, never replace the production index.

## D02.6
Settings > Backup & recovery: choose default/custom root, refresh catalogue, open and verify completed sets. Catalogue metadata is not a fresh integrity check. Automatic startup backups are off by default; daily or weekly uses the default root, if a current-schema backup was recorded within the interval it skips. Failure blocks normal startup until retry or explicit skip. Retention review marks old sets but never deletes automatically. Backup JSON includes scheduling/review preferences.
To restore: close all old Demetafy versions (only cooperating D02.6+ instances share the SQLite exclusive lock), use Restart into recovery mode, reopen, choose the completed SET folder, select database/configuration/both, verify and confirm. The app creates a verified safety backup in the default root before changes. Database replacement uses SQLite online backup transaction and requires matching schema objects and intact live DB; different application identifiers are refused. Configuration restore clears absent supported keys and disables network avatar fetching; source ZIPs, downloaded media, cookies contents are not included. Backup and export files are private, unencrypted; store securely. If recovery fails stop and preserve safety files. Missing/damaged/older index requires documented offline recovery. No automatic deletion or production migration.
