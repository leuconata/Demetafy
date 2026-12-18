mod archive;
mod backup;
mod post_export;
mod avatars;
mod db;
mod downloader;
mod downloads;
mod media;
mod integrity;
mod working_sets;

use std::sync::Mutex;
use tauri::Manager;

#[cfg(feature = "discovery-preview")]
fn validate_discovery_data_dir(identifier: &str, dir: &std::path::Path) -> Result<(), &'static str> {
    if identifier != "com.demetafy.discovery"
        || dir.file_name().and_then(|name| name.to_str()) != Some("com.demetafy.discovery")
    {
        return Err("Discovery preview refused a non-discovery data directory");
    }
    Ok(())
}

#[cfg(all(test, feature = "discovery-preview"))]
mod discovery_isolation_tests {
    use super::*;
    #[test]
    fn preview_config_has_expected_identifier_and_distinct_binary() {
        let context: tauri::Context<tauri::Wry> = tauri::generate_context!();
        assert_eq!(context.config().identifier, "com.demetafy.discovery");
        assert_eq!(context.config().main_binary_name.as_deref(), Some("demetafy-discovery"));
    }
    #[test]
    fn accepts_only_discovery_identifier_and_directory() {
        use std::path::Path;
        assert!(validate_discovery_data_dir("com.demetafy.discovery", Path::new("root/com.demetafy.discovery")).is_ok());
        assert!(validate_discovery_data_dir("com.demetafy.app", Path::new("root/com.demetafy.discovery")).is_err());
        assert!(validate_discovery_data_dir("com.demetafy.discovery", Path::new("root/com.demetafy.app")).is_err());
        assert!(validate_discovery_data_dir("com.demetafy.discovery", Path::new("root/com.demetafy.discovery-other")).is_err());
    }
}

/// Dev-only: the WebView forwards `console`/errors here so frontend failures
/// show up in the terminal log without opening devtools. Gated by import.meta.env.DEV
/// on the JS side; harmless in release (just never called).
#[tauri::command]
fn dev_log(level: String, message: String) {
    match level.as_str() {
        "error" => log::error!("[ui] {message}"),
        "warn" => log::warn!("[ui] {message}"),
        _ => log::info!("[ui] {message}"),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .register_uri_scheme_protocol("vmedia", |ctx, request| media::handle(ctx, request))
        .register_uri_scheme_protocol("dmedia", |ctx, request| downloads::handle(ctx, request))
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            // Open the index in the per-user app data dir and apply migrations.
            let dir = app.path().app_data_dir()?;
            // Fail before creating directories or opening the database if a
            // discovery build was accidentally compiled with production config.
            #[cfg(feature = "discovery-preview")]
            validate_discovery_data_dir(&app.config().identifier, &dir)
                .map_err(std::io::Error::other)?;
            std::fs::create_dir_all(&dir)?;
            let instance = backup::instance_guard(&dir).map_err(std::io::Error::other)?;
            app.manage(backup::Startup { dir, lock: Mutex::new(()), last: Mutex::new(None), _instance: Mutex::new(instance) });
            app.manage(archive::Archives::default());
            app.manage(media::MediaArchive::default());
            app.manage(downloader::DownloadEngine::default());

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            backup::startup_status,
            backup::initialize_index,
            backup::cancel_startup,
            backup::create_backup,
            backup::backup_locations,
            backup::open_data_folder,
            backup::list_backups, backup::verify_backup, backup::open_backup_folder,
            backup::exit_for_recovery, backup::restore_before_startup, backup::scheduled_backup,
            post_export::save_post_export, post_export::read_post_media, post_export::save_post_binary,
            archive::archive_open,
            archive::archive_list_entries,
            archive::archive_read_text,
            archive::archive_has_entry,
            archive::archive_close,
            db::ingest_write,
            db::query_overview,
            db::query_profile,
            db::query_saved_items,
            db::query_collections,
            db::query_archives,
            working_sets::list_working_sets,
            working_sets::working_set_merge_candidates,
            working_sets::merge_working_set_pair,
            working_sets::undo_working_set_merges,
            working_sets::query_working_set_posts,
            working_sets::preview_working_set_overlap,
            working_sets::create_working_set,
            working_sets::rename_working_set,
            working_sets::set_working_set_source,
            db::delete_archive,
            db::query_threads,
            db::query_thread_detail,
            db::query_self_sender,
            db::query_profile_changes,
            db::query_stories,
            db::query_reposts,
            db::query_own_posts,
            db::query_posts,
            db::query_albums,
            db::query_connections,
            db::query_share_rows,
            db::query_saved_download_stats,
            db::query_search,
            db::query_feed,
            db::query_avatars,
            avatars::fetch_ig_avatar,
            avatars::fetch_ig_avatars,
            downloads::download_dir,
            downloader::ytdlp_status,
            downloader::enqueue_downloads,
            downloader::download_queue_snapshot,
            downloader::clear_finished_downloads,
            downloader::cancel_downloads,
            downloader::retry_failed_downloads,
            dev_log,
            integrity::audit_post_media,
            integrity::registered_parts,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
