//! Read-only inventory and Facebook post reference audit.
use crate::db::Db;
use serde::Serialize;
use std::{collections::HashSet, fs::File};
use tauri::State;
use zip::ZipArchive;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Source { path: String, entries: Option<usize>, error: Option<String> }
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Audit { sources: Vec<Source>, references: usize, located: usize, unresolved: Vec<String>, complete: bool }
#[tauri::command]
pub async fn audit_post_media(db: State<'_, Db>, archive_id: i64) -> Result<Audit, String> {
    let (paths, media) = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        let read = |sql: &str| -> Result<Vec<String>, String> {
            let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
            let rows = stmt.query_map([archive_id], |r| r.get::<_, String>(0)).map_err(|e| e.to_string())?;
            rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
        };
        (read("SELECT path FROM archive_parts WHERE archive_id=?1 ORDER BY idx")?, read("SELECT media FROM posts WHERE archive_id=?1")?)
    };
    tauri::async_runtime::spawn_blocking(move || {
        let mut names = HashSet::new();
        let mut sources = Vec::new();
        for path in paths {
            match File::open(&path).map_err(|e| e.to_string()).and_then(|f| ZipArchive::new(f).map_err(|e| e.to_string())) {
                Ok(zip) => { let entries = zip.len(); names.extend(zip.file_names().map(str::to_owned)); sources.push(Source { path, entries: Some(entries), error: None }); }
                Err(error) => sources.push(Source { path, entries: None, error: Some(error) }),
            }
        }
        let mut refs = HashSet::new();
        for json in media {
            let value: serde_json::Value = serde_json::from_str(&json).map_err(|e| e.to_string())?;
            let items = value.as_array().ok_or("Invalid post media array")?;
            for item in items { if let Some(uri) = item.get("uri").and_then(|v| v.as_str()) { refs.insert(uri.to_owned()); } }
        }
        let references = refs.len();
        let mut unresolved: Vec<_> = refs.into_iter().filter(|r| !names.contains(r)).collect();
        unresolved.sort();
        let complete = !sources.is_empty() && sources.iter().all(|s| s.error.is_none());
        Ok(Audit { sources, references, located: references - unresolved.len(), unresolved, complete })
    }).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn registered_parts(db: State<'_, Db>, archive_id: i64) -> Result<Vec<String>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT path FROM archive_parts WHERE archive_id=?1 ORDER BY idx").map_err(|e| e.to_string())?;
    let rows = stmt.query_map([archive_id], |r| r.get::<_, String>(0)).map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}
