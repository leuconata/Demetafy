import { invoke } from '@tauri-apps/api/core';
import { save } from '@tauri-apps/plugin-dialog';
import type { FacebookPost } from './queries';
import { formatArchiveTimestamp } from './presentation';

export type ExportFormat = 'html' | 'json' | 'csv';
const escapeHtml = (s:string) => s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
// Neutralize spreadsheet formula prefixes, including after whitespace.
export const csvCell = (s:string) => '"'+(/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(s) ? "'"+s : s).replace(/"/g,'""')+'"';
export const CSV_COLUMNS=['id','date','title','text','links','media count','media references','source archive','merged post','merged source'] as const;
export type CsvColumn=typeof CSV_COLUMNS[number];
export const DEFAULT_CSV_COLUMNS:CsvColumn[]=['id','date','title','text','links','media references'];
export function csvProfile(posts:readonly FacebookPost[],columns:readonly CsvColumn[],iso=false):string{
 const rows=posts.map(p=>{const stamp=Math.abs(p.createdAt)<10000000000?p.createdAt*1000:p.createdAt;const values:Record<CsvColumn,string>={id:String(p.id),date:iso&&stamp>0&&Number.isFinite(new Date(stamp).getTime())?new Date(stamp).toISOString():formatArchiveTimestamp(p.createdAt,{explainMissing:true}),title:p.title,text:p.text,links:p.links.join('\n'),'source archive':String(p.archiveId??''),'merged post':String(p.mergedPostId??''),'merged source':String(p.mergedArchiveId??''),'media count':String(p.media.length),'media references':p.media.map(m=>m.uri).join('\n')};return columns.map(c=>values[c]);});
 return '\uFEFF'+[columns,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
export function serializePosts(posts:readonly FacebookPost[], format:ExportFormat):string {
  if(format==='json') return JSON.stringify({formatVersion:1,posts},null,2);
  if(format==='csv') return csvProfile(posts,DEFAULT_CSV_COLUMNS);
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\';"><title>Demetafy post export</title><style>@page{size:A4;margin:16mm}body{font:14px/1.55 system-ui,sans-serif;color:#222;max-width:900px;margin:2rem auto;padding:0 1rem}article{border-top:1px solid #aaa;padding:1rem 0;overflow-wrap:anywhere}p{white-space:pre-wrap}h2{font-size:1.1rem}small{color:#555}h2,small{break-after:avoid}li{overflow-wrap:anywhere}@media print{body{margin:0;padding:0}}</style></head><body><h1>Demetafy post export</h1><p>'+posts.length+' posts. Media paths are references; media files are not embedded.</p>'+posts.map(p=>'<article><small>'+escapeHtml(formatArchiveTimestamp(p.createdAt,{explainMissing:true}))+' · Post '+p.id+'</small><h2>'+escapeHtml(p.title||'Post')+'</h2><p>'+escapeHtml(p.text)+'</p>'+ (p.links.length?'<h3>Links</h3><ul>'+p.links.map(l=>'<li>'+escapeHtml(l)+'</li>').join('')+'</ul>':'')+(p.media.length?'<h3>Media references</h3><ul>'+p.media.map(m=>'<li>'+escapeHtml(m.uri)+'</li>').join('')+'</ul>':'')+'</article>').join('')+'</body></html>';
}
export async function saveExport(contents:string, format:ExportFormat, openAfter=false, name='demetafy-posts') {
  const path=await save({defaultPath:name+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+format,filters:[{name:format.toUpperCase(),extensions:[format]}]});
  if(!path)return false;
  await invoke('save_post_export',{path,contents,openAfter});
  return true;
}
