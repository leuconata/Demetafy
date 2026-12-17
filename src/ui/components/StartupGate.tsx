import { createSignal, onMount, Show, type JSX } from 'solid-js';
import { isTauri } from '@tauri-apps/api/core';
import { confirm } from '@tauri-apps/plugin-dialog';
import Button from './Button';
import { RECOVERY_KEY, restoreBeforeStartup, applyBackupSettings, verifyBackup, scheduledBackup, type RestoreMode } from '../lib/backup';
import { applyTheme, resolveTheme } from '../lib/theme';
import { startupStatus, initializeIndex, chooseBackupFolder, cancelStartup, type StartupStatus } from '../lib/backup';

export default function StartupGate(props: { children: JSX.Element }): JSX.Element {
  const [ready, setReady] = createSignal(!isTauri());
  const [status, setStatus] = createSignal<StartupStatus>();
  const [error, setError] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const [recovering,setRecovering] = createSignal(localStorage.getItem(RECOVERY_KEY)==='1');
  const [restoreFolder,setRestoreFolder] = createSignal<string|null>(null);
  const [restoreMode,setRestoreMode] = createSignal<RestoreMode>('both');
  const [notice,setNotice] = createSignal('');
  const [scheduleFailed,setScheduleFailed] = createSignal(false);
  const [restoreFailed,setRestoreFailed] = createSignal(false);
  async function restore() {
    const folder=restoreFolder(); if(!folder||busy())return;
    try {
      if(!await confirm('Restore '+restoreMode()+' from '+folder+'? A safety backup of the current index and settings will be made first. Restored data can supersede later imports and settings.',{title:'Confirm controlled restoration',kind:'warning'}))return;
      setBusy(true);setError('');setRestoreFailed(false);
      const r=await restoreBeforeStartup(folder,restoreMode());
      setNotice('Restore completed. Safety backup: '+r.safety.folder);
      if(r.settings){applyBackupSettings(r.settings);applyTheme(resolveTheme());}
      setRestoreFolder(null);
    } catch(e){setError(String(e));setRestoreFailed(true);} finally{setBusy(false);}
  }
  async function leaveRecovery() { localStorage.removeItem(RECOVERY_KEY);setRecovering(false);await inspect(); }
  const [destination, setDestination] = createSignal<string | null>(null);
  async function start(decision: 'normal' | 'backup' | 'skip') {
    const info = status();
    if (!info || busy()) return;
    setBusy(true); setError('');
    try {
      await initializeIndex(info, decision, destination());
      setReady(true);
    } catch (e) { setError(String(e)); }
    finally { setBusy(false); }
  }
  async function inspect() {
    setError('');setScheduleFailed(false);
    try {
      const info = await startupStatus();
      setStatus(info);
      if (!info.needsBackup && !recovering()) {
        const days=Number(localStorage.getItem('demetafy-backup-frequency')??'0');
        if (days===1||days===7) {
          setBusy(true);
          try { await scheduledBackup(days); } catch(e){setError('Scheduled backup failed: '+String(e));setScheduleFailed(true);return;} finally {setBusy(false);}
        }
        await start('normal');
      }
    } catch (e) { setError(String(e)); }
  }
  onMount(() => { if (!ready()) void inspect(); });
  return <Show when={ready()} fallback={
    <main class="mx-auto max-w-xl p-8">
      <h1 class="text-xl font-semibold text-ink">Demetafy startup</h1>
      <Show when={recovering()}>
        <p class="mt-3 text-sm text-muted">Recovery mode: choose a completed backup for this application. A compatible existing database is required. Source ZIPs and downloaded media are not restored.</p>
        <p class="my-3 break-all text-sm">{restoreFolder()??'No folder selected'}</p>
        <div class="flex flex-wrap gap-2">
          <Button disabled={busy()} onClick={()=>void chooseBackupFolder().then(p=>{if(p){setRestoreFolder(p);setNotice('');}}).catch(e=>setError(String(e)))}>Choose backup set</Button>
          <Button disabled={busy()||!restoreFolder()} onClick={()=>void verifyBackup(restoreFolder()!).then(()=>setNotice('Backup database and configuration verified.')).catch(e=>setError(String(e)))}>Verify</Button>
        </div>
        <label class="my-4 block">Restore <select value={restoreMode()} onChange={e=>setRestoreMode(e.currentTarget.value as RestoreMode)}><option value="both">Database and configuration</option><option value="database">Database only</option><option value="configuration">Configuration only</option></select></label>
        <div class="flex flex-wrap gap-2"><Button disabled={busy()||!restoreFolder()} variant="danger" onClick={()=>void restore()}>Restore selected backup</Button><Button disabled={busy()||restoreFailed()} onClick={()=>void leaveRecovery()}>Continue to application</Button><Button disabled={busy()} onClick={()=>void cancelStartup().catch(e=>setError(String(e)))}>Exit</Button></div>
        <Show when={notice()}><p class="mt-3 break-all text-sm" role="status">{notice()}</p></Show>
      </Show>
      <Show when={!recovering()}><Show when={status()?.needsBackup} fallback={<p class="mt-4 text-muted">Checking the local index before opening it…</p>}>
        <p class="mt-4 text-ink">This version will update your database schema from {status()?.currentSchema} to {status()?.targetSchema}.</p>
        <p class="mt-3 text-muted">Close any other Demetafy windows first. Make a verified backup of your index and settings before continuing. The source archive and downloaded media are not copied or modified.</p>
        <p class="my-4 break-all text-sm text-muted">Destination: {destination() ?? 'Default local backups folder'}</p>
        <div class="flex flex-wrap gap-2">
          <Button disabled={busy()} onClick={() => void chooseBackupFolder().then(p => { if(p) setDestination(p); }).catch(e=>setError(String(e)))}>Choose folder</Button>
          <Button disabled={busy()} onClick={() => setDestination(null)}>Use default</Button>
          <Button disabled={busy()} variant="primary" onClick={() => void start('backup')}>{busy() ? 'Working…' : 'Back up and continue'}</Button>
          <Show when={(status()?.targetSchema ?? 0) < 9}>
          <Button disabled={busy()} variant="danger" onClick={() => void confirm('Continue without a backup? The database may change and earlier versions may not open it.', { title: 'Skip backup', kind: 'warning' }).then(ok=>{if(ok) void start('skip');}).catch(e=>setError(String(e)))}>Continue without backup</Button>
          </Show>
          <Button disabled={busy()} onClick={() => void cancelStartup().catch(e=>setError(String(e)))}>Exit</Button>
        </div>
      </Show>
      </Show>
      <Show when={error()}><p role="alert" class="mt-4 break-words text-sm text-red-500">{error()}</p>
        <p class="text-muted">The application has not opened normally. Resolve the error or close it before trying again.</p><Show when={!recovering()}><Button disabled={busy()} onClick={()=>{localStorage.setItem(RECOVERY_KEY,'1');setRecovering(true);}}>Enter recovery mode</Button></Show>
        <Show when={!recovering() && !status()?.needsBackup}><Button disabled={busy()} onClick={() => void inspect()}>Retry check</Button><Show when={scheduleFailed()}><Button disabled={busy()} onClick={()=>void confirm('Continue without this scheduled backup?',{title:'Skip scheduled backup',kind:'warning'}).then(ok=>{if(ok)void start('normal');})}>Skip scheduled backup</Button></Show></Show>
      </Show>
    </main>
  }>{props.children}</Show>;
}
