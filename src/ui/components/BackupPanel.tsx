import { createSignal, onMount, Show, type JSX } from 'solid-js';
import Button from './Button';
import Surface from './Surface';
import { backupLocations, chooseBackupFolder, createBackup, openDataFolder, type BackupLocations, type BackupResult } from '../lib/backup';

export default function BackupPanel(): JSX.Element {
  const [locations, setLocations] = createSignal<BackupLocations>();
  const [destination, setDestination] = createSignal<string | null>(null);
  const [result, setResult] = createSignal<BackupResult>();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  onMount(() => void backupLocations().then(setLocations).catch(e=>setError(String(e))));
  async function backup() {
    setBusy(true); setError(''); setResult(undefined);
    try { setResult(await createBackup(destination())); } catch(e) { setError(String(e)); }
    finally { setBusy(false); }
  }
  const showFolder = (which: 'data' | 'backups' | 'last') => void openDataFolder(which).catch(e=>setError(String(e)));
  return <Surface title="Backup & recovery">
    <p class="text-sm text-muted">Create a separate, verified SQLite snapshot and readable configuration JSON. Backups contain private archive data and settings; keep them on trusted local storage. Source ZIPs, downloaded media and cookie file contents are excluded.</p>
    <div class="my-4 space-y-2 break-all text-sm">
      <p>Database: {locations()?.database ?? 'Checking…'}</p>
      <p>Default backup folder: {locations()?.backupDir ?? 'Checking…'}</p>
      <p>Destination: {destination() ?? 'Default backup folder'}</p>
    </div>
    <div class="flex flex-wrap gap-2">
      <Button disabled={busy()} onClick={() => void chooseBackupFolder().then(p=>{if(p) setDestination(p);}).catch(e=>setError(String(e)))}>Choose backup folder</Button>
      <Button disabled={busy()} onClick={() => setDestination(null)}>Use default</Button>
      <Button disabled={busy() || !locations()} variant="primary" onClick={() => void backup()}>{busy() ? 'Creating and checking backup…' : 'Back up database and settings'}</Button>
      <Button onClick={() => showFolder('data')}>Open data folder</Button>
      <Button onClick={() => showFolder('backups')}>Open default backups</Button>
      <Button onClick={() => showFolder('last')}>Open latest backup this session</Button>
    </div>
    <Show when={result()}>{r=><p role="status" class="mt-4 break-all text-sm">Verified backup created (schema {r().schemaVersion}): {r().folder}</p>}</Show>
    <Show when={error()}><p role="alert" class="mt-3 break-words text-sm text-red-500">{error()}</p></Show>
    <p class="mt-4 text-xs text-muted">Each backup includes index.sqlite, configuration.json and manifest.json. Do not edit or replace the live index while Demetafy is running. Restore is an offline recovery procedure, not an automatic overwrite.</p>
  </Surface>;
}
