import { createSignal, For, Show, onCleanup, createEffect, type JSX } from 'solid-js';
import {Portal} from 'solid-js/web';
import {confirm} from '@tauri-apps/plugin-dialog';
import Button from './Button';
import { serializePosts, saveExport, csvProfile, CSV_COLUMNS, DEFAULT_CSV_COLUMNS, type CsvColumn } from '../lib/postExport';
import { mediaKind, probeMedia, validationSummary, type MediaResult } from '../lib/mediaValidation';
import { vmediaUrlForArchive } from '../lib/media';
import type { FacebookPost } from '../lib/queries';
import {scopedPosts} from '../lib/advancedSearch';
import {renderPages,makePortableZip,postMediaRefs,localMedia,saveBinary,IMAGE_SIZES,IMAGE_SIZE_LABELS,type ImageSize,type PublishOptions} from '../lib/publish';
import {jpegPdf} from '../lib/publishBinary';
function initialColumns():CsvColumn[]{try{const cols=JSON.parse(localStorage.getItem('demetafy.discovery.csvColumns')??'null');if(Array.isArray(cols)){const valid=[...new Set(cols.filter((c:CsvColumn)=>CSV_COLUMNS.includes(c)))] as CsvColumn[];if(valid.length)return valid;}}catch{/* default */}return [...DEFAULT_CSV_COLUMNS];}
export default function PostTools(props:{posts:FacebookPost[]; selected:ReadonlySet<number>;scope:'filtered'|'selected';setScope:(scope:'filtered'|'selected')=>void;archiveId:number;imageSize:ImageSize;captions:boolean;resolvePost:(p:FacebookPost)=>FacebookPost}):JSX.Element{
 const [busy,setBusy]=createSignal(false),[notice,setNotice]=createSignal(''),[results,setResults]=createSignal<MediaResult[]>([]),[total,setTotal]=createSignal(0);
 const [columns,setColumns]=createSignal(initialColumns()),[iso,setIso]=createSignal(localStorage.getItem('demetafy.discovery.csvIso')==='true');
 createEffect(()=>{localStorage.setItem('demetafy.discovery.csvColumns',JSON.stringify(columns()));localStorage.setItem('demetafy.discovery.csvIso',String(iso()));});
 const [size,setSize]=createSignal<ImageSize|''>(''),[landscape,setLandscape]=createSignal(false),[images,setImages]=createSignal(true),[videos,setVideos]=createSignal(false),[preview,setPreview]=createSignal<{urls:string[];landscape:boolean;missing:number}|null>(null);
 const [showDate,setShowDate]=createSignal(true),[showPostNumber,setShowPostNumber]=createSignal(true),[showHeading,setShowHeading]=createSignal(true);
 const [cancelAvailable,setCancelAvailable]=createSignal(false);
 const [validating,setValidating]=createSignal(false);
 const counts=()=>validationSummary(results());
 let controller:AbortController|undefined;let disposed=false;
 function closePreview(){for(const url of preview()?.urls??[])URL.revokeObjectURL(url);setPreview(null);}
 onCleanup(()=>{disposed=true;controller?.abort();closePreview();});
 const chosen=()=>scopedPosts(props.posts,props.selected,props.scope);
 const opts=():PublishOptions=>({size:size()||props.imageSize,landscape:landscape(),images:images(),videos:videos(),captions:props.captions,showDate:showDate(),showPostNumber:showPostNumber(),showHeading:showHeading()});
 async function run(action:'json'|'csv'|'zip'|'pdf'|'print'|'validate'){
  if(busy()||!chosen().length)return;
  const scope=props.scope,archiveId=props.archiveId,snapshot=action==='print'||action==='pdf'||action==='zip'?chosen().map(props.resolvePost):chosen(),options=opts(),csvCols=[...columns()],isoDate=iso();
  const refs=postMediaRefs(snapshot),mediaRefs=refs.size;
  setBusy(true);setNotice(action==='validate'?'Awaiting validation confirmation…':'');
  try{
   if(!await confirm(`${action.toUpperCase()}: ${snapshot.length} ${scope==='selected'?'checked matching':'matching'} posts, ${mediaRefs} unique media references. Continue?`,{title:'Confirm post scope'})){setNotice(action==='validate'?'Validation not started (confirmation declined).':'');return;}
   if(disposed)return;
   controller=new AbortController();const signal=controller.signal;setCancelAvailable(true);
   if(action==='json'||action==='csv'){const text=action==='json'?serializePosts(snapshot,'json'):csvProfile(snapshot,csvCols,isoDate);if(await saveExport(text,action))setNotice('Export saved.');return;}
   if(action==='validate'){
    const targets=[...refs.values()].map(r=>({uri:r.archiveId===undefined?r.uri:("Source #"+r.archiveId+": "+r.uri),src:vmediaUrlForArchive(r.uri,r.archiveId??archiveId),kind:mediaKind(r.uri)}));setResults([]);setTotal(targets.length);
    if(!targets.length){setNotice('Validation not started: no media references in scope.');return;}if(targets.length>100){setNotice(`Validation not started: ${targets.length} unique references. Select or filter to at most 100 per run.`);return;}
    setValidating(true);setNotice('Validation started…');
    for(const [i,target] of targets.entries()){if(signal.aborted)break;setNotice(`Validating ${i+1}/${targets.length}: ${target.uri}`);const result=await probeMedia(target,signal);setResults(old=>[...old,result]);}
    setNotice(signal.aborted?'Validation cancelled; partial results retained.':`Validation complete — ${counts().decoded} decoded, ${counts().failed} failed, ${counts().timeout} timed out, ${counts().unsupported} unsupported. First frame does not prove full playback.`);return;
   }
   if(action==='zip'){
    const out=await makePortableZip(snapshot,options,localMedia(archiveId),signal,setNotice);if(signal.aborted||disposed)return;setCancelAvailable(false);
    if(await saveBinary(out.bytes,'zip'))setNotice(`HTML ZIP saved (${out.missing} unavailable media; see manifest).`);return;
   }
   const out=await renderPages(snapshot,options,localMedia(archiveId),signal,setNotice);
   if(signal.aborted||disposed)return;setCancelAvailable(false);
   if(action==='pdf'){if(await saveBinary(jpegPdf(out.pages,options.landscape),'pdf'))setNotice(`PDF saved: ${out.pages.length} pages; ${out.missing} unavailable images. Raster text is not searchable.`);}
   else {closePreview();setPreview({urls:out.pages.map(p=>URL.createObjectURL(new Blob([p.jpeg.slice().buffer],{type:'image/jpeg'}))),landscape:options.landscape,missing:out.missing});setNotice('Print preview ready.');}
  }catch(e){setNotice(String(e));}finally{controller=undefined;setCancelAvailable(false);setValidating(false);setBusy(false);}
 }
 async function exportValidation(){try{await saveExport(JSON.stringify({formatVersion:1,total:total(),results:results()},null,2),'json',false,'demetafy-media-validation');}catch(e){setNotice(String(e));}}
 function move(column:CsvColumn,delta:number){setColumns(old=>{const next=[...old],i=next.indexOf(column),j=i+delta;if(i>=0&&j>=0&&j<next.length){[next[i],next[j]]=[next[j]!,next[i]!];}return next;});}
 return <details class="border-b border-border p-3 text-sm">
  <summary class="cursor-pointer font-medium">Export, print and validate posts</summary>
  <div class="mt-3 flex flex-wrap items-center gap-2">
   <label>Scope <select disabled={busy()} value={props.scope} onChange={e=>props.setScope(e.currentTarget.value as 'filtered'|'selected')}><option value="filtered">All matching posts</option><option value="selected">Checked matching posts</option></select></label>
   <strong>{chosen().length} posts</strong>
   <For each={([['print','Print'],['pdf','Export PDF'],['zip','HTML ZIP'],['csv','CSV'],['json','JSON'],['validate','Validate images & videos']] as const)}>{([action,label])=><Button size="sm" disabled={busy()||!chosen().length||(action==='csv'&&!columns().length)} onClick={()=>void run(action)}>{label}</Button>}</For>
   <Show when={cancelAvailable()}><Button size="sm" onClick={()=>controller?.abort()}>Cancel</Button></Show>
  </div>
  <Show when={notice()}><p role="status" aria-live="polite" class="mt-2 break-words">{notice()}</p></Show>
  <Show when={validating()}><div class="flex items-center gap-2"><progress aria-label="Media validation progress" value={results().length} max={total()} class="w-full max-w-64"/><span class="whitespace-nowrap">{results().length}/{total()} processed</span></div></Show>
  <Show when={results().length>0}><p>{results().length}/{total()} processed · {counts().decoded} decoded · {counts().failed} failed · {counts().timeout} timed out · {counts().unsupported} unsupported · {counts().cancelled} cancelled</p><Button size="sm" disabled={validating()} onClick={()=>void exportValidation()}>Export validation report</Button><details><summary>Validation details</summary><ul class="max-h-48 overflow-y-auto text-xs"><For each={results()}>{r=><li class="break-all py-1">{r.status}: {r.uri} — {r.detail}</li>}</For></ul></details></Show>
  <div class="flex flex-wrap gap-3 my-2"><label><input type="checkbox" checked={images()} onChange={e=>setImages(e.currentTarget.checked)}/> Include images</label>
   <label><input type="checkbox" checked={videos()} onChange={e=>setVideos(e.currentTarget.checked)}/> Include videos in ZIP</label>
   <label>Print/ZIP image size <select value={size()} onChange={e=>setSize(e.currentTarget.value as ImageSize|'')}><option value="">Use presentation size</option><For each={IMAGE_SIZES}>{v=><option value={v}>{IMAGE_SIZE_LABELS[v]}</option>}</For></select></label>
   <label><input type="checkbox" checked={landscape()} onChange={e=>setLandscape(e.currentTarget.checked)}/> A4 landscape · {landscape()?'297 × 210 mm':'210 × 297 mm'} (width × height)</label></div>
  <fieldset class="flex flex-wrap gap-3 my-2"><legend>Print / PDF / HTML post details</legend>
   <label><input type="checkbox" checked={showDate()} onChange={e=>setShowDate(e.currentTarget.checked)}/> Date and time</label>
   <label><input type="checkbox" checked={showPostNumber()} onChange={e=>setShowPostNumber(e.currentTarget.checked)}/> Post number and source</label>
   <label><input type="checkbox" checked={showHeading()} onChange={e=>setShowHeading(e.currentTarget.checked)}/> Post heading / attribution</label>
  </fieldset>
  <details><summary>CSV column profile</summary><For each={CSV_COLUMNS}>{c=><label class="mr-3"><input type="checkbox" checked={columns().includes(c)} onChange={e=>setColumns(old=>e.currentTarget.checked?[...old,c]:old.filter(v=>v!==c))}/>{c}</label>}</For>
   <For each={columns()}>{c=><div>{c} <button aria-label={'Move '+c+' earlier'} onClick={()=>move(c,-1)}>↑</button> <button aria-label={'Move '+c+' later'} onClick={()=>move(c,1)}>↓</button></div>}</For>
   <label><input type="checkbox" checked={iso()} onChange={e=>setIso(e.currentTarget.checked)}/> UTC ISO date</label><button onClick={()=>setColumns([...DEFAULT_CSV_COLUMNS])}>Reset columns</button>
   <p class="break-words">Header preview: {columns().join(', ')}</p>
  </details>
  <p class="mt-2 text-xs text-muted">PDF/ZIP limit 64 MiB per output, 32 MiB per source media item; split large selections. PDF pages are image-based. Captions follow the presentation setting. Validation checks images and first video frames, up to 100 unique paths.</p>
  <Show when={preview()}>{p=><Portal><section role="dialog" aria-label="Post print preview" class="post-print-preview fixed inset-0 z-[1000] overflow-auto bg-white text-black"><style>{`@media print{@page{size:A4 ${p().landscape?'landscape':'portrait'};margin:0}#app{display:none!important}.post-print-toolbar{display:none!important}.post-print-preview{position:static!important;overflow:visible!important}.post-print-page{width:${p().landscape?'297':'210'}mm!important;height:${p().landscape?'210':'297'}mm!important;break-after:page;display:block;margin:0!important}.post-print-page:last-child{break-after:auto}html,body{height:auto!important;overflow:visible!important;margin:0!important}}`}</style>
   <div class="post-print-toolbar sticky top-0 bg-white p-4 border-b"><strong>Print preview: {p().urls.length} pages; {p().missing} unavailable images</strong> <Button onClick={()=>window.print()}>Open print dialogue</Button> <Button onClick={closePreview}>Close</Button></div>
   <For each={p().urls}>{url=><img class="post-print-page max-w-full mx-auto my-4" src={url} alt="Print page"/>}</For>
  </section></Portal>}</Show>
 </details>;
}
