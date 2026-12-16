import { createSignal, onMount, Show, type JSX } from 'solid-js';
import { isTauri } from '@tauri-apps/api/core';
import { confirm } from '@tauri-apps/plugin-dialog';
import Button from './Button';
import { startupStatus, initializeIndex, chooseBackupFolder, cancelStartup, type StartupStatus } from '../lib/backup';

export default function StartupGate(props: { children: JSX.Element }): JSX.Element {
  const [ready, setReady] = createSignal(!isTauri());
  const [status, setStatus] = createSignal<StartupStatus>();
  const [error, setError] = createSignal('');
  const [busy, setBusy] = createSignal(false);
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
    setError('');
    try {
      const info = await startupStatus();
      setStatus(info);
      if (!info.needsBackup) await start('normal');
    } catch (e) { setError(String(e)); }
  }
  onMount(() => { if (!ready()) void inspect(); });
  return <Show when={ready()} fallback={
    <main class="mx-auto max-w-xl p-8">
      <h1 class="text-xl font-semibold text-ink">Demetafy startup</h1>
      <Show when={status()?.needsBackup} fallback={<p class="mt-4 text-muted">Checking the local index before opening it…</p>}>
        <p class="mt-4 text-ink">This version will update your database schema from {status()?.currentSchema} to {status()?.targetSchema}.</p>
        <p class="mt-3 text-muted">Close any other Demetafy windows first. Make a verified backup of your index and settings before continuing. The source archive and downloaded media are not copied or modified.</p>
        <p class="my-4 break-all text-sm text-muted">Destination: {destination() ?? 'Default local backups folder'}</p>
        <div class="flex flex-wrap gap-2">
          <Button disabled={busy()} onClick={() => void chooseBackupFolder().then(p => { if(p) setDestination(p); }).catch(e=>setError(String(e)))}>Choose folder</Button>
          <Button disabled={busy()} onClick={() => setDestination(null)}>Use default</Button>
          <Button disabled={busy()} variant="primary" onClick={() => void start('backup')}>{busy() ? 'Working…' : 'Back up and continue'}</Button>
          <Button disabled={busy()} variant="danger" onClick={() => void confirm('Continue without a backup? The database may change and earlier versions may not open it.', { title: 'Skip backup', kind: 'warning' }).then(ok=>{if(ok) void start('skip');}).catch(e=>setError(String(e)))}>Continue without backup</Button>
          <Button disabled={busy()} onClick={() => void cancelStartup().catch(e=>setError(String(e)))}>Exit</Button>
        </div>
      </Show>
      <Show when={error()}><p role="alert" class="mt-4 break-words text-sm text-red-500">{error()}</p>
        <p class="text-muted">The application has not opened normally. Resolve the error or close it before trying again.</p>
        <Show when={!status()?.needsBackup}><Button disabled={busy()} onClick={() => void inspect()}>Retry check</Button></Show>
      </Show>
    </main>
  }>{props.children}</Show>;
}
