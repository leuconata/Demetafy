import { createResource, createSignal, For, Show, type JSX } from 'solid-js';
import { invoke } from '@tauri-apps/api/core';
import { useApp } from '../state/app';
import Surface from './Surface';
interface Audit { sources: {path:string; entries:number|null; error:string|null}[]; references:number; located:number; unresolved:string[]; complete:boolean }
export default function SourceIntegrity(): JSX.Element {
  const app = useApp();
  const [parts] = createResource(()=>app.activeArchiveId() ?? false, id=>invoke<string[]>('registered_parts',{archiveId:id}));
  const [result,setResult] = createSignal<{id:number; audit:Audit}>();
  const [busy,setBusy] = createSignal(false);
  const [error,setError] = createSignal('');
  const current = () => { const r=result(); return r?.id===app.activeArchiveId()?r?.audit:undefined; };
  async function run() { const id=app.activeArchiveId(); if(id==null||busy())return; setBusy(true);setError('');setResult(undefined);try{setResult({id,audit:await invoke<Audit>('audit_post_media',{archiveId:id})});}catch(e){setError(String(e));}finally{setBusy(false);} }
  return <Surface class="mt-6 !p-5" title="Archive sources and integrity">
    <p class="text-sm text-muted">Registered ZIP parts for the selected archive. Validation checks exact Facebook post media paths, not decoding or archive completeness.</p>
    <Show when={parts.error}><p role="alert">Could not read source register.</p></Show>
    <ul class="my-3 text-sm"><For each={parts.error?[]:parts()??[]}>{path=><li class="break-all py-1">{path}</li>}</For></ul>
    <button class="rounded border border-border p-2" disabled={busy()} onClick={run}>{busy()?'Checking ZIP directories…':'Validate post media references'}</button>
    <Show when={error()}><p role="alert">{error()}</p></Show>
    <Show when={current()}>{a=><div class="mt-3 space-y-2 text-sm">
      <p>{a().located} of {a().references} unique references located; {a().unresolved.length} unresolved.</p>
      <p>{a().complete?'All registered parts readable; unregistered parts not checked.':'Incomplete audit: one or more sources could not be read.'}</p>
      <For each={a().sources}>{s=><p class="break-all">{s.path}: {s.error??`${s.entries} entries`}</p>}</For>
      <details><summary>Unresolved paths</summary><pre class="max-h-64 overflow-auto whitespace-pre-wrap break-all">{a().unresolved.join('\n')}</pre></details>
    </div>}</Show>
  </Surface>;
}
