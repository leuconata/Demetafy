import { createSignal, For, Show, onCleanup, type JSX } from 'solid-js';
import Button from './Button';
import { serializePosts, saveExport, type ExportFormat } from '../lib/postExport';
import { mediaTargets, probeMedia, type MediaResult } from '../lib/mediaValidation';
import { vmediaUrl } from '../lib/media';
import type { FacebookPost } from '../lib/queries';

export default function PostTools(props:{posts:FacebookPost[]; selected:ReadonlySet<number>}):JSX.Element{
  const [scope,setScope]=createSignal<'filtered'|'selected'>('filtered');
  const [busy,setBusy]=createSignal(false);
  const [notice,setNotice]=createSignal('');
  const [results,setResults]=createSignal<MediaResult[]>([]);
  const [total,setTotal]=createSignal(0);
  let controller:AbortController|undefined;
  const chosen=()=>scope()==='filtered'?props.posts:props.posts.filter(p=>props.selected.has(p.id));
  onCleanup(()=>controller?.abort());
  async function exportPosts(format:ExportFormat,print=false){
    setBusy(true);setNotice('');
    try {if(await saveExport(serializePosts(chosen(),format),format,print))setNotice(print?'Printable HTML opened in your browser. Use Ctrl+P to print or save as PDF.':'Export saved.');}
    catch(e){setNotice(String(e));}finally{setBusy(false);}
  }
  async function validate(){
    const targets=mediaTargets(chosen().flatMap(p=>p.media.map(m=>m.uri)),vmediaUrl);
    setResults([]);setTotal(targets.length);setNotice('');
    if(!targets.length){setNotice('No media references in scope.');return;}
    if(targets.length>100){setNotice('Select or filter to at most 100 unique references per validation run.');return;}
    controller=new AbortController();setBusy(true);
    try {
      for(const target of targets){
        if(controller.signal.aborted)break;
        const r=await probeMedia(target,controller.signal);
        setResults(old=>[...old,r]);
      }
      setNotice(controller.signal.aborted?'Validation cancelled; partial results retained.':'Validation finished. A decoded video first frame does not prove complete playback.');
    }finally{setBusy(false);controller=undefined;}
  }
  async function exportValidation(){
    try{await saveExport(JSON.stringify({formatVersion:1,total:total(),results:results()},null,2),'json',false,'demetafy-media-validation');}catch(e){setNotice(String(e));}
  }
  return <details class="border-b border-border p-3 text-sm">
    <summary class="cursor-pointer font-medium">Export, print and validate posts</summary>
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <label>Scope <select disabled={busy()} value={scope()} onChange={e=>setScope(e.currentTarget.value as 'filtered'|'selected')}><option value="filtered">All matching posts</option><option value="selected">Checked matching posts</option></select></label>
      <span>{chosen().length} posts</span>
      <Button size="sm" disabled={busy()||!chosen().length} onClick={()=>void exportPosts('html',true)}>Print / PDF</Button>
      <Button size="sm" disabled={busy()||!chosen().length} onClick={()=>void exportPosts('html')}>HTML</Button>
      <Button size="sm" disabled={busy()||!chosen().length} onClick={()=>void exportPosts('csv')}>CSV</Button>
      <Button size="sm" disabled={busy()||!chosen().length} onClick={()=>void exportPosts('json')}>JSON</Button>
      <Button size="sm" disabled={busy()||!chosen().length} onClick={()=>void validate()}>Validate images &amp; videos</Button>
      <Show when={busy()&&controller}><Button size="sm" onClick={()=>controller?.abort()}>Cancel validation</Button></Show>
    </div>
    <p class="mt-2 text-xs text-muted">Exports include post text, dates, links and media references, not media files. Validation loads images and first video frames locally (up to 100 unique paths); unsupported codecs, missing files and timeouts are not proof of corruption.</p>
    <Show when={notice()}><p role="status" class="mt-2 break-words">{notice()}</p></Show>
    <Show when={results().length>0}>
      <p class="mt-2">{results().length}/{total()} checked · {results().filter(r=>r.status==='decoded').length} decoded · {results().filter(r=>r.status!=='decoded').length} other outcomes</p>
      <Button size="sm" disabled={busy()} onClick={()=>void exportValidation()}>Export validation report</Button>
      <ul class="max-h-48 overflow-y-auto text-xs"><For each={results()}>{r=><li class="break-all py-1">{r.status}: {r.uri} — {r.detail}</li>}</For></ul>
    </Show>
  </details>;
}
