import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';

export const BACKUP_KEYS = [
  'demetafy-theme', 'demetafy-dl-parallel', 'demetafy-cookies-path', 'demetafy-fetch-avatars',
  'demetafy-autoplay', 'demetafy.discovery.side', 'demetafy.discovery.width',
  'demetafy.discovery.collapsed', 'demetafy.discovery.stop', 'demetafy.discovery.media', 'demetafy.discovery.numbers', 'demetafy.discovery.common', 'demetafy.discovery.minCount', 'demetafy.discovery.imageSize', 'demetafy.discovery.allImages', 'demetafy.discovery.captions', 'demetafy.discovery.csvColumns', 'demetafy.discovery.csvIso', 'demetafy.discovery.savedFilters',
  'demetafy-backup-frequency', 'demetafy-backup-review-days',
] as const;

export function snapshotSettings(storage: Pick<Storage, 'getItem'> = localStorage): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of BACKUP_KEYS) {
    const value = storage.getItem(key);
    if (value !== null) result[key] = value;
  }
  return result;
}
export interface StartupStatus { currentSchema: number | null; targetSchema: number; needsBackup: boolean }
export interface BackupResult { folder: string; schemaVersion: number }
export interface BackupLocations { dataDir: string; database: string; backupDir: string }
export const cancelStartup = () => invoke<void>('cancel_startup');
export const startupStatus = () => invoke<StartupStatus>('startup_status');
export const initializeIndex = (status: StartupStatus, decision: 'normal' | 'backup' | 'skip', destination: string | null) =>
  invoke<BackupResult | null>('initialize_index', { expectedSchema: status.currentSchema, decision, settings: snapshotSettings(), destination });
export const createBackup = (destination: string | null) =>
  invoke<BackupResult>('create_backup', { destination, settings: snapshotSettings() });
export const backupLocations = () => invoke<BackupLocations>('backup_locations');
export const openDataFolder = (which: 'data' | 'backups' | 'last') => invoke<void>('open_data_folder', { which });
export async function chooseBackupFolder() {
  const path = await open({ directory: true, multiple: false });
  return typeof path === 'string' ? path : null;
}

export interface BackupManifest { createdUnixMs: number; appIdentifier: string; applicationVersion: string; schemaVersion: number; reason: string }
export interface CatalogEntry { folder: string; manifest: BackupManifest | null; error: string | null }
export type RestoreMode = 'database' | 'configuration' | 'both';
export const RECOVERY_KEY = 'demetafy-recovery-next-start';
export const listBackups = (destination: string | null) => invoke<CatalogEntry[]>('list_backups', { destination });
export const verifyBackup = (folder: string) => invoke<BackupManifest>('verify_backup', { folder });
export const openBackupFolder = (folder: string) => invoke<void>('open_backup_folder', { folder });
export const exitForRecovery = () => invoke<void>('exit_for_recovery');
export const restoreBeforeStartup = (folder: string, mode: RestoreMode) => invoke<{safety: BackupResult; settings: Record<string,string> | null}>('restore_before_startup', {folder, mode, settings: snapshotSettings()});
export const scheduledBackup = (days: number) => invoke<BackupResult | null>('scheduled_backup', {days, settings: snapshotSettings()});
export function applyBackupSettings(settings: Record<string,string>, storage: Pick<Storage,'setItem'|'removeItem'>=localStorage) {
  for (const key of BACKUP_KEYS) {
    if (Object.hasOwn(settings,key)) storage.setItem(key,settings[key]!);
    else storage.removeItem(key);
  }
  // A restored preference must not silently reactivate network access.
  storage.removeItem('demetafy-fetch-avatars');
}
