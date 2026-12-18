import { createResource, createSignal, For, Show, type JSX } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { invoke } from "@tauri-apps/api/core";
import { confirm } from "@tauri-apps/plugin-dialog";
import { useApp } from "../state/app";
import PageHeader from "../components/PageHeader";
import Surface from "../components/Surface";
import Button from "../components/Button";
import { ImportPanel } from "../components/ImportPanel";
import SourceIntegrity from "../components/SourceIntegrity";
import { formatArchiveTimestamp } from "../lib/presentation";

interface OverlapPreview { totalPosts: number; sharedTimePairs: number; textOnlyCandidates: number }
interface Candidate { keptPostId:number; duplicatePostId:number; keptArchiveId:number; duplicateArchiveId:number; createdAt:number; title:string; text:string; links:string }
interface WorkingSet { id: number; name: string; archiveIds: number[] }
export default function WorkingSets(): JSX.Element {
  const app = useApp();
  const navigate=useNavigate();
  const [sets, { refetch }] = createResource(() => invoke<WorkingSet[]>("list_working_sets"));
  const [selected, setSelected] = createSignal<number>();
  const [name, setName] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const [preview, setPreview] = createSignal<OverlapPreview>();
  const [candidates,setCandidates]=createSignal<Candidate[]>([]);
  const [sameAccount, setSameAccount] = createSignal(false);
  const current = () => sets()?.find(s => s.id === selected()) ?? sets()?.[0];
  const members = () => app.archives().filter(a => current()?.archiveIds.includes(a.id));
  const available = () => app.archives().filter(a => !current()?.archiveIds.includes(a.id));
  const run = async (action: () => Promise<void>) => {
    if (busy()) return;
    setBusy(true); setError(""); setPreview(undefined); setCandidates([]);
    try { await action(); await refetch(); }
    catch (e) { setError(String(e)); }
    finally { setBusy(false); }
  };
  const create = (copy: boolean) => run(async () => {
    const id = await invoke<number>("create_working_set", { name: name(), copyFrom: copy ? current()?.id : null });
    setSelected(id); setSameAccount(false); setName("");
  });
  const attach = (id: number, include: boolean) => run(async () => {
    const set = current(); if (!set) return;
    if (!include && !await confirm("Detach this source from this working set? Its indexed records, original files and membership in other working sets are retained.", { title: "Detach source", kind: "warning" })) return;
    await invoke("set_working_set_source", { setId: set.id, archiveId: id, include });
    setSameAccount(false);
  });
  return <div class="mx-auto max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
    <PageHeader title="Working Sets" description="Name collections of Facebook and Instagram downloads and manage their source membership." />
    <p class="my-4 rounded border border-border p-3 text-sm text-muted">Browse consolidated Facebook posts, or each individual source. Reviewed text-only duplicates can be combined without deleting source records. Instagram and media-bearing overlap remain separate.</p>
    <Show when={error()}><p role="alert" class="my-3 text-sm text-red-500">{error()}</p></Show>
    <div class="space-y-5">
      <Surface title="Collection">
        <Show when={sets.loading}><p>Loading collections…</p></Show>
        <Show when={sets.error}><p role="alert">Could not load Working Sets. {String(sets.error)}</p></Show>
        <label class="block text-sm">Working Set
          <select class="mt-1 block w-full rounded border border-border bg-bg p-2" value={current()?.id ?? ""} disabled={busy() || app.ingesting()} onChange={e => { setSelected(Number(e.currentTarget.value)); setPreview(undefined); setCandidates([]); setSameAccount(false); }}>
            <For each={sets.error ? [] : sets() ?? []}>{s => <option value={s.id}>{s.name} (#{s.id})</option>}</For>
          </select>
        </label>
        <label class="mt-3 block text-sm">New or revised name
          <input class="mt-1 block w-full rounded border border-border bg-bg p-2" maxlength={160} value={name()} onInput={e => setName(e.currentTarget.value)} />
        </label>
        <div class="mt-3 flex flex-wrap gap-2">
          <Button disabled={busy() || app.ingesting() || !name().trim()} onClick={() => void create(false)}>Create</Button>
          <Button disabled={busy() || app.ingesting() || !name().trim() || !current()} onClick={() => void create(true)}>Duplicate membership</Button>
          <Button disabled={busy() || app.ingesting() || !name().trim() || !current()} onClick={() => void run(async () => { await invoke("rename_working_set", {setId: current()!.id, name: name()}); setName(""); })}>Rename</Button>
        </div>
      </Surface>
      <Surface title="Sources in this Working Set">
        <Button disabled={busy() || app.ingesting() || !members().some(a=>a.service==="facebook")} onClick={()=>navigate("/posts?workingSet="+current()!.id)}>Browse combined Facebook posts</Button>
        <p class="my-2 text-xs text-muted">Combined timeline, filters, search and exports use this set. Other pages remain scoped to the active source.</p>
        <Show when={members().length} fallback={<p class="text-sm text-muted">No sources attached.</p>}>
          <For each={members()}>{a => <div class="my-2 flex flex-wrap items-center justify-between gap-3 rounded border border-border p-3">
            <div class="min-w-0"><p class="font-medium">{a.displayName || a.username || a.service} · #{a.id} ({a.service})</p><p class="text-xs text-muted">Imported {formatArchiveTimestamp(a.ingestedAt)}</p><details class="break-all text-xs"><summary>Source key</summary>{a.sourcePath}</details></div>
            <div class="flex gap-2"><Button size="sm" disabled={busy() || app.ingesting()} onClick={() => void run(async () => app.setActiveArchive(a.id))}>{app.activeArchiveId() === a.id ? "Active source" : "Browse source"}</Button><Button size="sm" disabled={busy() || app.ingesting()} onClick={() => void attach(a.id,false)}>Detach</Button></div>
          </div>}</For>
        </Show>
      </Surface>
      <Surface title="Attach a registered source">
        <For each={available()} fallback={<p class="text-sm text-muted">All registered sources are already attached.</p>}>{a => <div class="my-2 flex items-center justify-between gap-2"><span>{a.displayName || a.username || a.service} · #{a.id} ({a.service})</span><Button size="sm" disabled={busy() || app.ingesting() || !current()} onClick={() => void attach(a.id,true)}>Append source</Button></div>}</For>
      </Surface>
      <Surface title="Overlap preview">
        <p class="mb-3 text-sm text-muted">Read-only comparison of Facebook posts with the same account and timestamp. The current Facebook importer does not provide native account IDs; explicitly confirm the sources belong to one account before comparing. Matching text-only candidates require review; media are not matched. Pair counts are not unique post counts.</p>
        <label class="mb-3 block text-sm"><input type="checkbox" checked={sameAccount()} disabled={busy() || app.ingesting()} onChange={e => {setSameAccount(e.currentTarget.checked); setPreview(undefined);}} /> I confirm all Facebook sources in this collection belong to the same account.</label>
        <Button disabled={busy() || app.ingesting() || !current()} onClick={() => void run(async () => {setPreview(await invoke<OverlapPreview>("preview_working_set_overlap", {setId: current()!.id, confirmedSameAccount: sameAccount()}));setCandidates(await invoke<Candidate[]>("working_set_merge_candidates",{setId:current()!.id,confirmedSameAccount:sameAccount()}));})}>Compare sources</Button>
        <Show when={preview()}>{p => <p class="mt-3 text-sm">{p().totalPosts} indexed posts · {p().sharedTimePairs} timestamp pairs · {p().textOnlyCandidates} text-only candidates. Preview only; source records are retained.</p>}</Show>
        <For each={candidates()}>{c=><div class="my-3 rounded border border-border p-3">
          <p class="font-medium">{c.title||"Untitled"} · {formatArchiveTimestamp(c.createdAt)}</p>
          <p class="whitespace-pre-wrap break-words">{c.text}</p><p class="break-all text-xs">{c.links}</p>
          <p class="text-xs">Post #{c.keptPostId} (source #{c.keptArchiveId}) and #{c.duplicatePostId} (source #{c.duplicateArchiveId})</p>
          <Button disabled={busy()||app.ingesting()} onClick={()=>void run(async()=>{if(await confirm("Combine these exact text-only observations in this set? Both indexed originals are retained; undo is available.",{title:"Review duplicate",kind:"warning"}))await invoke("merge_working_set_pair",{setId:current()!.id,keptPostId:c.keptPostId,duplicatePostId:c.duplicatePostId,confirmedSameAccount:sameAccount()});})}>Confirm duplicate pair</Button>
        </div>}</For>
        <p class="text-xs text-muted">Up to 200 candidates shown. Compare again after each decision. Media, revisions and ambiguous multi-source groups remain unmerged.</p>
        <Button disabled={busy()||app.ingesting()||!current()} onClick={()=>void run(async()=>{if(await confirm("Undo all reviewed merges in this set?",{title:"Undo merges",kind:"warning"}))await invoke("undo_working_set_merges",{setId:current()!.id});})}>Undo all reviewed merges</Button>
      </Surface>
      <Surface title="Register another archive">
        <p class="mb-3 text-sm text-muted">Choose all ZIP parts of one complete export. You can register additional Facebook or Instagram exports at any time. Each new source receives its own collection; attach it above to another collection if desired. Re-importing the same source refreshes its index.</p>
        <ImportPanel compact onImported={async () => { setPreview(undefined); setCandidates([]); setSameAccount(false); await refetch(); }} />
      </Surface>
      <Show when={app.activeArchiveId() != null}><SourceIntegrity /></Show>
    </div>
  </div>;
}
