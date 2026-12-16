import { createSignal, onMount, For, Show, type JSX } from 'solid-js';
import { confirm } from '@tauri-apps/plugin-dialog';
import { listBackups, verifyBackup, openBackupFolder, exitForRecovery, RECOVERY_KEY, type CatalogEntry } from '../lib/backup';
import Button from './Button';
import Surface from './Surface';
import { backupLocations, chooseBackupFolder, createBackup, openDataFolder, type BackupLocations, type BackupResult } from '../lib/backup';

export default function BackupPanel(): JSX.Element {
  const [locations, setLocations] = createSignal<BackupLocations>();
  const [destination, setDestination] = createSignal<string | null>(null);
  const [result, setResult] = createSignal<BackupResult>();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  const [catalog,setCatalog] = createSignal<CatalogEntry[]>([]);
  const [notice,setNotice] = createSignal('');
  const [frequency,setFrequency] = createSignal(localStorage.getItem('demetafy-backup-frequency') ?? '0');
  const [reviewDays,setReviewDays] = createSignal(localStorage.getItem('demetafy-backup-review-days') ?? '90');
  async function refresh() { try { setCatalog(await listBackups(destination())); } catch(e){setError(String(e));} }
  onMount(() => { void backupLocations().then(setLocations).catch(e=>setError(String(e))); void refresh(); });
  async function verify(folder:string) {
    setBusy(true);setError('');setNotice('');
    try { await verifyBackup(folder); setNotice('Integrity and settings verified: '+folder); }
    catch(e){setError(String(e));} finally{setBusy(false);}
  }
  async function recovery() {
    try {
      if (!await confirm('Demetafy will close. Reopen it to select a backup and restore before the index opens. Close other versions first.', {title:'Enter recovery mode',kind:'warning'})) return;
      localStorage.setItem(RECOVERY_KEY,'1'); await exitForRecovery();
    } catch(e){localStorage.removeItem(RECOVERY_KEY);setError(String(e));}
  }
  async function backup() {
    setBusy(true); setError(''); setResult(undefined);
    try { setResult(await createBackup(destination())); await refresh(); } catch(e) { setError(String(e)); }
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
      <Button disabled={busy()} onClick={() => void chooseBackupFolder().then(p=>{if(p) {setDestination(p); void refresh();}}).catch(e=>setError(String(e)))}>Choose backup folder</Button>
      <Button disabled={busy()} onClick={() => {setDestination(null); void refresh();}}>Use default</Button>
      <Button disabled={busy() || !locations()} variant="primary" onClick={() => void backup()}>{busy() ? 'Creating and checking backup…' : 'Back up database and settings'}</Button>
      <Button onClick={() => showFolder('data')}>Open data folder</Button>
      <Button onClick={() => showFolder('backups')}>Open default backups</Button>
      <Button onClick={() => showFolder('last')}>Open latest backup this session</Button>
    </div>
    <Show when={result()}>{r=><p role="status" class="mt-4 break-all text-sm">Verified backup created (schema {r().schemaVersion}): {r().folder}</p>}</Show>
    <Show when={error()}><p role="alert" class="mt-3 break-words text-sm text-red-500">{error()}</p></Show>
    <div class="mt-5 border-t border-border pt-4 space-y-3">
      <h3 class="font-semibold">Backup catalogue and policy</h3>
      <label class="block text-sm">Automatic backup on startup <select class="ml-2 rounded border border-border bg-surface" value={frequency()} onChange={e=>{setFrequency(e.currentTarget.value);localStorage.setItem('demetafy-backup-frequency',frequency());}}><option value="0">Off</option><option value="1">Daily</option><option value="7">Weekly</option></select></label>
      <label class="block text-sm">Review backups older than <select class="ml-2 rounded border border-border bg-surface" value={reviewDays()} onChange={e=>{setReviewDays(e.currentTarget.value);localStorage.setItem('demetafy-backup-review-days',reviewDays());}}><option value="30">30 days</option><option value="90">90 days</option><option value="365">365 days</option></select></label>
      <p class="text-xs text-muted">Scheduled backups use the default folder. Keep all backups; older sets are flagged for manual review, never automatically deleted.</p>
      <div class="flex gap-2"><Button disabled={busy()} onClick={()=>void refresh()}>Refresh list</Button><Button disabled={busy()} onClick={()=>void recovery()}>Restart into recovery mode</Button></div>
      <Show when={notice()}><p role="status" class="break-all text-sm">{notice()}</p></Show>
      <Show when={catalog().length===0}><p class="text-sm text-muted">No backup sets in this folder.</p></Show>
      <div class="max-h-96 overflow-y-auto space-y-2"><For each={catalog()}>{entry=><div class="rounded border border-border p-3 text-sm">
        <p class="break-all">{entry.folder}</p>
        <Show when={entry.manifest} fallback={<p class="text-red-500">{entry.error}</p>}>{m=><>
          <p>{new Date(m().createdUnixMs).toLocaleString()} · Schema {m().schemaVersion} · {m().reason} · {Date.now()-m().createdUnixMs > Number(reviewDays())*86400000 ? 'Review retention' : 'Retain'}</p>
          <div class="mt-2 flex gap-2"><Button disabled={busy()} onClick={()=>void verify(entry.folder)}>Verify</Button><Button disabled={busy()} onClick={()=>void openBackupFolder(entry.folder).catch(e=>setError(String(e)))}>Open</Button></div>
        </>}</Show>
      </div>}</For></div>
    </div>
    <p class="mt-4 text-xs text-muted">Recovery requires an existing compatible, healthy index and creates a safety snapshot before any changes. Keep backups and source ZIPs separately.</p>
  </Surface>;
}
