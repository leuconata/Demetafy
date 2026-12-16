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
