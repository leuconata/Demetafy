//! Local backup and pre-migration startup gate. No archive/media/cookie payloads copied.
use crate::db::{self, Db};
use rusqlite::{backup::{Backup, StepResult}, Connection, OpenFlags};
use serde::Serialize;
use std::{collections::BTreeMap, fs, io::Write, path::{Path, PathBuf}, sync::Mutex, time::{Duration, Instant, SystemTime, UNIX_EPOCH}};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_shell::ShellExt;

type Settings = BTreeMap<String, String>;
const KEYS: &[&str] = &["demetafy-theme", "demetafy-dl-parallel", "demetafy-cookies-path", "demetafy-fetch-avatars", "demetafy-autoplay", "demetafy.discovery.side", "demetafy.discovery.width", "demetafy.discovery.collapsed", "demetafy.discovery.stop", "demetafy.discovery.media"];

pub struct Startup { pub dir: PathBuf, pub lock: Mutex<()>, pub last: Mutex<Option<PathBuf>> }
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupInfo { current_schema: Option<i64>, target_schema: i64, needs_backup: bool }
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupInfo { folder: String, schema_version: i64 }
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Locations { data_dir: String, database: String, backup_dir: String }
fn err(e: impl std::fmt::Display) -> String { e.to_string() }
fn path_text(path: &Path) -> Result<String, String> { path.to_str().map(str::to_owned).ok_or_else(|| "Non-Unicode path".into()) }
fn readonly(path: &Path) -> Result<Connection, String> { Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(err) }
fn inspect(path: &Path) -> Result<StartupInfo, String> {
    let current_schema = match fs::metadata(path) {
        Ok(m) if m.is_file() => Some(readonly(path)?.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0)).map_err(err)?),
        Ok(_) => return Err("Index path is not a file".into()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            for ext in ["sqlite-wal", "sqlite-shm", "sqlite-journal"] {
                if path.with_extension(ext).try_exists().map_err(err)? { return Err("Index is missing but SQLite recovery files exist. Stop and recover your index first.".into()); }
            }
            None
        },
        Err(e) => return Err(err(e)),
    };
    if current_schema.is_some_and(|v| v > db::SCHEMA_VERSION || v < 0) { return Err("Database schema is not supported by this version. Use a compatible application; index not opened for writing.".into()); }
    Ok(StartupInfo { current_schema, target_schema: db::SCHEMA_VERSION, needs_backup: current_schema.is_some_and(|v| v < db::SCHEMA_VERSION) })
}
fn validate_decision(status: &StartupInfo, expected: Option<i64>, decision: &str) -> Result<(), String> {
    if status.current_schema != expected { return Err("Index changed since startup inspection. Restart and review the backup prompt.".into()); }
    if status.needs_backup && !matches!(decision, "backup" | "skip") { return Err("Database migration requires an explicit backup decision".into()); }
    if !status.needs_backup && decision != "normal" { return Err("Unexpected startup decision".into()); }
    Ok(())
}
fn checked_settings(settings: Settings) -> Result<Settings, String> {
    if settings.len() > KEYS.len() || settings.iter().any(|(k,v)| !KEYS.contains(&k.as_str()) || v.len() > 65536) { return Err("Unsupported configuration key or value".into()); }
    Ok(settings)
}
fn write_json(path: &Path, value: &serde_json::Value) -> Result<(), String> {
    let mut f = fs::OpenOptions::new().write(true).create_new(true).open(path).map_err(err)?;
    f.write_all(&serde_json::to_vec_pretty(value).map_err(err)?).map_err(err)?;
    f.sync_all().map_err(err)
}
fn integrity(conn: &Connection) -> Result<(), String> {
    let mut stmt = conn.prepare("PRAGMA integrity_check").map_err(err)?;
    let rows = stmt.query_map([], |r| r.get::<_, String>(0)).map_err(err)?;
    let result = rows.collect::<Result<Vec<_>, _>>().map_err(err)?;
    if result != ["ok"] { return Err("Backup failed SQLite integrity_check".into()); }
    Ok(())
}
fn snapshot(source: &Connection, root: &Path, settings: Settings, identifier: &str, version: &str, reason: &str) -> Result<BackupInfo, String> {
    let settings = checked_settings(settings)?;
    let schema: i64 = source.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(err)?;
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_millis();
    // Exclusive directory creation. Incomplete backups retain .partial name, never overwrite an existing set.
    let leaf = format!("demetafy-{stamp}-{}-schema-{schema}", std::process::id());
    let staging = root.join(format!("{leaf}.partial"));
    let final_dir = root.join(&leaf);
    if final_dir.try_exists().map_err(err)? { return Err("Backup name already exists; retry".into()); }
    fs::create_dir(&staging).map_err(err)?;
    let db_path = staging.join("index.sqlite");
    let mut dest = Connection::open(&db_path).map_err(err)?;
    {
        let backup = Backup::new(source, &mut dest).map_err(err)?;
        let started = Instant::now();
        loop {
            match backup.step(256).map_err(err)? {
                StepResult::Done => break,
                StepResult::More => {},
                StepResult::Busy | StepResult::Locked => std::thread::sleep(Duration::from_millis(50)),
                _ => return Err("Unexpected SQLite backup status".into()),
            }
            if started.elapsed() > Duration::from_secs(600) { return Err("Backup timed out; no completed backup created".into()); }
        }
    }
    dest.execute_batch("PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;").map_err(err)?;
    integrity(&dest)?;
    let copied_schema: i64 = dest.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(err)?;
    if copied_schema != schema { return Err("Database schema changed during backup".into()); }
    dest.close().map_err(|(_,e)| err(e))?;
    fs::OpenOptions::new().write(true).open(&db_path).map_err(err)?.sync_all().map_err(err)?;
    write_json(&staging.join("configuration.json"), &serde_json::json!({"formatVersion":1,"settings":settings}))?;
    write_json(&staging.join("manifest.json"), &serde_json::json!({"formatVersion":1,"createdUnixMs":stamp,"appIdentifier":identifier,"applicationVersion":version,"schemaVersion":schema,"reason":reason,"integrityCheck":"ok","excluded":["source archives","downloaded media","cookie file contents","WebView cache"]}))?;
    // Unique destination checked above; no existing completed backup is deliberately replaced.
    fs::rename(&staging, &final_dir).map_err(err)?;
    Ok(BackupInfo { folder: path_text(&final_dir)?, schema_version: schema })
}
fn root(dir: &Path, destination: Option<String>) -> Result<PathBuf, String> {
    if let Some(destination) = destination {
        let p = PathBuf::from(destination);
        if !p.is_absolute() || !p.is_dir() { return Err("Select an existing absolute backup directory".into()); }
        p.canonicalize().map_err(err)
    } else {
        let p = dir.join("backups"); fs::create_dir_all(&p).map_err(err)?; p.canonicalize().map_err(err)
    }
}
#[tauri::command]
pub fn startup_status(state: State<'_, Startup>) -> Result<StartupInfo, String> {
    let _lock = state.lock.lock().map_err(err)?; inspect(&state.dir.join("index.sqlite"))
}
#[tauri::command]
pub async fn initialize_index(app: AppHandle, expected_schema: Option<i64>, decision: String, settings: Settings, destination: Option<String>) -> Result<Option<BackupInfo>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<Startup>();
        let _lock = state.lock.lock().map_err(err)?;
        if app.try_state::<Db>().is_some() { return Ok(None); }
        let path = state.dir.join("index.sqlite");
        let status = inspect(&path)?;
        validate_decision(&status, expected_schema, &decision)?;
        let backup = if status.needs_backup {
            match decision.as_str() {
                "backup" => Some(snapshot(&readonly(&path)?, &root(&state.dir, destination)?, settings, &app.config().identifier, &app.package_info().version.to_string(), "before-migration")?),
                "skip" => None,
                _ => return Err("Database migration requires an explicit backup decision".into()),
            }
        } else if decision == "normal" { None } else { return Err("Unexpected startup decision".into()); };
        // Recheck before opening for writing. A failed backup never reaches this line.
        if inspect(&path)?.current_schema != expected_schema { return Err("Index schema changed during backup; restart".into()); }
        if let Some(ref info) = backup { *state.last.lock().map_err(err)? = Some(PathBuf::from(&info.folder)); }
        let conn = db::open(&path_text(&path)?).map_err(err)?;
        if !app.manage(Db(Mutex::new(conn))) { return Err("Index already initialized".into()); }
        Ok(backup)
    }).await.map_err(err)?
}
#[tauri::command]
pub fn cancel_startup(app: AppHandle) -> Result<(), String> {
    let state = app.state::<Startup>();
    let _lock = state.lock.try_lock().map_err(err)?;
    if app.try_state::<Db>().is_some() { return Err("Index already initialized".into()); }
    app.exit(0);
    Ok(())
}
#[tauri::command]
pub async fn create_backup(app: AppHandle, settings: Settings, destination: Option<String>) -> Result<BackupInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let startup = app.state::<Startup>();
        let db = app.try_state::<Db>().ok_or("Index is not initialized")?;
        let conn = db.0.lock().map_err(err)?;
        let result = snapshot(&conn, &root(&startup.dir, destination)?, settings, &app.config().identifier, &app.package_info().version.to_string(), "manual")?;
        *startup.last.lock().map_err(err)? = Some(PathBuf::from(&result.folder));
        Ok(result)
    }).await.map_err(err)?
}
#[tauri::command]
pub fn backup_locations(state: State<'_, Startup>) -> Result<Locations, String> {
    Ok(Locations { data_dir: path_text(&state.dir)?, database: path_text(&state.dir.join("index.sqlite"))?, backup_dir: path_text(&state.dir.join("backups"))? })
}
#[tauri::command]
pub fn open_data_folder(app: AppHandle, which: String) -> Result<(), String> {
    let state = app.state::<Startup>();
    let path = match which.as_str() { "data" => state.dir.clone(), "backups" => root(&state.dir, None)?, "last" => state.last.lock().map_err(err)?.clone().ok_or("No backup created in this session")?, _ => return Err("Unknown folder".into()) };
    #[allow(deprecated)]
    app.shell().open(path_text(&path)?, None).map_err(err)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn backup_includes_committed_wal_and_preserves_source_and_config() {
        let root = std::env::temp_dir().join(format!("demetafy-backup-test-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let path = root.join("live.sqlite");
        let c = Connection::open(&path).unwrap();
        c.execute_batch("PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; CREATE TABLE sample(x); INSERT INTO sample VALUES (42); PRAGMA user_version=7;").unwrap();
        assert!(inspect(&path).unwrap().needs_backup);
        let prefs = BTreeMap::from([("demetafy-theme".into(), "dark".into())]);
        let result = snapshot(&readonly(&path).unwrap(), &root, prefs, "test.preview", "0.1.0", "test").unwrap();
        let dest = PathBuf::from(result.folder);
        let b = readonly(&dest.join("index.sqlite")).unwrap();
        assert_eq!(b.query_row("SELECT x FROM sample", [], |r| r.get::<_, i64>(0)).unwrap(), 42);
        assert_eq!(result.schema_version, 7);
        assert!(dest.join("configuration.json").is_file());
        assert!(dest.join("manifest.json").is_file());
        assert_eq!(inspect(&path).unwrap().current_schema, Some(7));
        assert!(checked_settings(BTreeMap::from([("token".into(), "secret".into())])).is_err());
        c.execute_batch("PRAGMA user_version=999;").unwrap();
        assert!(inspect(&path).is_err());
        drop(b); drop(c); fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn migration_requires_explicit_decision_and_matching_schema() {
        let older = StartupInfo { current_schema: Some(7), target_schema: 8, needs_backup: true };
        assert!(validate_decision(&older, Some(7), "normal").is_err());
        assert!(validate_decision(&older, Some(6), "backup").is_err());
        assert!(validate_decision(&older, Some(7), "backup").is_ok());
        assert!(validate_decision(&older, Some(7), "skip").is_ok());
        let current = StartupInfo { current_schema: Some(8), target_schema: 8, needs_backup: false };
        assert!(validate_decision(&current, Some(8), "normal").is_ok());
        assert!(validate_decision(&current, Some(8), "backup").is_err());
    }
    #[test]
    fn missing_index_with_recovery_files_is_not_new_database() {
        let root = std::env::temp_dir().join(format!("demetafy-backup-missing-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let path = root.join("index.sqlite");
        assert!(inspect(&path).unwrap().current_schema.is_none());
        fs::write(path.with_extension("sqlite-wal"), b"synthetic").unwrap();
        assert!(inspect(&path).is_err());
        fs::remove_dir_all(root).unwrap();
    }
}
