import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';

export const BACKUP_KEYS = [
  'demetafy-theme', 'demetafy-dl-parallel', 'demetafy-cookies-path', 'demetafy-fetch-avatars',
  'demetafy-autoplay', 'demetafy.discovery.side', 'demetafy.discovery.width',
  'demetafy.discovery.collapsed', 'demetafy.discovery.stop', 'demetafy.discovery.media',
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
