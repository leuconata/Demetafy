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
    tauri::async_runtime::spawn_blocking(move || audit_paths(paths, media))
        .await
        .map_err(|e| e.to_string())?
}

fn audit_paths(paths: Vec<String>, media: Vec<String>) -> Result<Audit, String> {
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
}
#[tauri::command]
pub fn registered_parts(db: State<'_, Db>, archive_id: i64) -> Result<Vec<String>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT path FROM archive_parts WHERE archive_id=?1 ORDER BY idx").map_err(|e| e.to_string())?;
    let rows = stmt.query_map([archive_id], |r| r.get::<_, String>(0)).map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{io::Write, path::PathBuf, sync::atomic::{AtomicU64, Ordering}};
    use zip::write::SimpleFileOptions;
    use zip::ZipWriter;

    static NEXT: AtomicU64 = AtomicU64::new(0);
    struct Fixture(PathBuf);
    impl Fixture {
        fn new() -> Self {
            let root = std::env::temp_dir().join(format!(
                "demetafy-integrity-test-{}-{}", std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)));
            std::fs::create_dir(&root).unwrap();
            Self(root)
        }
        fn zip(&self, name: &str, entry: &str) -> String {
            let path = self.0.join(name);
            let mut writer = ZipWriter::new(File::create(&path).unwrap());
            writer.start_file(entry, SimpleFileOptions::default()).unwrap();
            writer.write_all(b"synthetic").unwrap();
            writer.finish().unwrap();
            path.to_str().unwrap().to_owned()
        }
    }
    impl Drop for Fixture {
        fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.0); }
    }

    #[test]
    fn combines_parts_and_counts_unique_exact_references_without_writing() {
        let fixture = Fixture::new();
        let a = fixture.zip("a.zip", "media/a.jpg");
        let b = fixture.zip("b.zip", "media/b.jpg");
        let before_a = std::fs::read(&a).unwrap();
        let before_b = std::fs::read(&b).unwrap();
        let result = audit_paths(vec![a.clone(), b.clone()], vec![
            r#"[{"uri":"media/a.jpg"},{"uri":"media/b.jpg"},{"uri":"MEDIA/a.jpg"}]"#.into(),
            r#"[{"uri":"media/a.jpg"}]"#.into(),
        ]).unwrap();
        assert_eq!(result.references, 3);
        assert_eq!(result.located, 2);
        assert_eq!(result.unresolved, vec!["MEDIA/a.jpg"]);
        assert!(result.complete);
        assert_eq!(std::fs::read(a).unwrap(), before_a);
        assert_eq!(std::fs::read(b).unwrap(), before_b);
    }
    #[test]
    fn unreadable_source_is_incomplete() {
        let fixture = Fixture::new();
        let a = fixture.zip("a.zip", "media/a.jpg");
        let missing = fixture.0.join("missing.zip").to_str().unwrap().to_owned();
        let result = audit_paths(vec![a, missing], vec![r#"[{"uri":"media/a.jpg"},{"uri":"media/b.jpg"}]"#.into()]).unwrap();
        assert!(!result.complete);
        assert_eq!(result.located, 1);
        assert_eq!(result.unresolved, vec!["media/b.jpg"]);
        assert!(result.sources[1].error.is_some());
    }
    #[test]
    fn empty_source_set_does_not_claim_completeness() {
        let result = audit_paths(vec![], vec![]).unwrap();
        assert!(!result.complete);
        assert_eq!(result.references, 0);
    }
    #[test]
    fn malformed_media_array_is_rejected() {
        assert!(audit_paths(vec![], vec!["not json".into()]).is_err());
        assert!(audit_paths(vec![], vec!["{}".into()]).is_err());
    }
}
