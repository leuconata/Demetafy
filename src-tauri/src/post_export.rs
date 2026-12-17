//! Explicit local export, never overwrite an existing file.
use std::{fs::OpenOptions, io::Write, path::PathBuf};
use tauri::AppHandle;
use tauri_plugin_shell::ShellExt;
#[tauri::command]
pub async fn save_post_export(app: AppHandle, path: String, contents: String, open_after: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let p = PathBuf::from(&path);
        if !p.is_absolute() || !matches!(p.extension().and_then(|s| s.to_str()), Some("html" | "json" | "csv")) || contents.len() > 64 * 1024 * 1024 {
            return Err("Choose a new HTML, JSON or CSV file under 64 MiB".into());
        }
        let mut f = OpenOptions::new().write(true).create_new(true).open(&p).map_err(|e| format!("Export could not create a new file (existing files are not overwritten): {e}"))?;
        f.write_all(contents.as_bytes()).and_then(|_| f.sync_all()).map_err(|e| format!("Export incomplete: {e}"))?;
        drop(f);
        if open_after {
            #[allow(deprecated)]
            app.shell().open(path, None).map_err(|e| format!("Export saved; could not open it: {e}"))?;
        }
        Ok(())
    }).await.map_err(|e| e.to_string())?
}

/// Read only registered archive entries for an immutable archive selection.
#[tauri::command]
pub async fn read_post_media(app: AppHandle, archive_id: i64, uri: String) -> Result<tauri::ipc::Response, String> {
    if uri.is_empty() || uri.len() > 4096 { return Err("Invalid media reference".into()); }
    tauri::async_runtime::spawn_blocking(move || {
        crate::media::export_media(&app, archive_id, &uri).map(tauri::ipc::Response::new)
    }).await.map_err(|e| e.to_string())?
}

/// Separate binary output, using the same explicit create-new safety policy.
#[tauri::command]
pub async fn save_post_binary(path: String, contents: Vec<u8>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || save_binary_file(PathBuf::from(path), &contents))
        .await.map_err(|e| e.to_string())?
}
fn save_binary_file(p: PathBuf, contents: &[u8]) -> Result<(), String> {
    let signature_ok = match p.extension().and_then(|s|s.to_str()) {
        Some("pdf") => contents.starts_with(b"%PDF-"),
        Some("zip") => contents.starts_with(b"PK\x03\x04"),
        _ => false,
    };
    if !p.is_absolute() || !signature_ok || contents.len() > 64*1024*1024 {
        return Err("Choose a new PDF/ZIP file, up to 64 MiB".into());
    }
    let mut f = OpenOptions::new().write(true).create_new(true).open(&p)
        .map_err(|e|format!("Export could not create a new file: {e}"))?;
    if let Err(e) = f.write_all(contents).and_then(|_| f.sync_all()) {
        drop(f);
        // Only remove the new file created by this operation.
        let _ = std::fs::remove_file(&p);
        return Err(format!("Export incomplete: {e}"));
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn binary_exports_validate_signature_and_never_overwrite() {
        let path=std::env::temp_dir().join(format!("demetafy-d027-{}-{}.pdf",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        assert!(save_binary_file(path.clone(),b"bad").is_err());
        assert!(!path.exists());
        save_binary_file(path.clone(),b"%PDF-1.4\n").unwrap();
        assert!(save_binary_file(path.clone(),b"%PDF-1.5\n").is_err());
        assert_eq!(std::fs::read(&path).unwrap(),b"%PDF-1.4\n");
        std::fs::remove_file(path).unwrap();
    }
}
