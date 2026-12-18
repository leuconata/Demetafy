import {invoke} from '@tauri-apps/api/core';
import {save} from '@tauri-apps/plugin-dialog';
import type {FacebookPost} from './queries';
import {formatArchiveTimestamp} from './presentation';
import {imagePath,videoPath} from './advancedSearch';
import {zipStored,MAX_EXPORT_BYTES,type ZipEntry,type PageImage} from './publishBinary';
const enc=new TextEncoder();
export const htmlEscape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export type ImageSize='thumbnail'|'small'|'medium'|'large'|'xlarge';
export const IMAGE_SIZES:ImageSize[]=['thumbnail','small','medium','large','xlarge'];
export const IMAGE_SIZE_LABELS:Record<ImageSize,string>={thumbnail:'Thumbnail',small:'Small',medium:'Medium',large:'Large',xlarge:'XLarge'};
export const normalizeSize=(value:string|null):ImageSize=>value==='full'?'xlarge':IMAGE_SIZES.includes(value as ImageSize)?value as ImageSize:'thumbnail';
export const imageFraction:Record<ImageSize,number>={thumbnail:.18,small:.28,medium:.48,large:.75,xlarge:1};
// Each preset limits the long dimension, not just the width.
export const presentationEdge:Record<ImageSize,number>={thumbnail:112,small:200,medium:300,large:480,xlarge:1200};
const generatedCaptions=new Set(['mobile upload','mobile uploads','photo upload','photo uploads']);
export function userImageCaption(...values:(string|null|undefined)[]):string|undefined{
 for(const value of values){const clean=value?.trim();if(clean&&!generatedCaptions.has(clean.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,' ')))return clean;}
 return undefined;
}
export function fitImage(width:number,height:number,longEdge:number,maxHeight:number,maxScale=Infinity){
 const scale=Math.min(longEdge/Math.max(width,height),maxHeight/height,maxScale);
 return {width:width*scale,height:height*scale};
}
export type PublishOptions={size:ImageSize;landscape:boolean;images:boolean;videos:boolean;captions:boolean;showDate?:boolean;showPostNumber?:boolean;showHeading?:boolean};
export function publicationMetadata(p:FacebookPost,opts:PublishOptions):string{
 const parts:string[]=[];
 if(opts.showDate!==false)parts.push(formatArchiveTimestamp(p.createdAt,{explainMissing:true}));
 if(opts.showPostNumber!==false){
  parts.push('Post '+p.id);
  if(p.archiveId!==undefined)parts.push('Source #'+p.archiveId);
  if(p.mergedPostId!==undefined)parts.push('Merged post #'+p.mergedPostId);
 }
 return parts.join(' · ');
}
export type MediaReader=(uri:string,sourceId?:number)=>Promise<Uint8Array>;
export const localMedia=(archiveId:number):MediaReader=>async (uri,sourceId)=>new Uint8Array(await invoke<ArrayBuffer>('read_post_media',{archiveId:sourceId??archiveId,uri}));
export const cancelled=(signal:AbortSignal)=>{if(signal.aborted)throw new Error('Export cancelled');};
export async function saveBinary(bytes:Uint8Array,format:'pdf'|'zip'){
 const path=await save({defaultPath:'demetafy-posts-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+format,filters:[{name:format.toUpperCase(),extensions:[format]}]});
 if(!path)return false;await invoke('save_post_binary',{path,contents:Array.from(bytes)});return true;
}
export const mediaKey=(uri:string,archiveId?:number)=>archiveId===undefined?uri:JSON.stringify([archiveId,uri]);
export function postMediaRefs(posts:readonly FacebookPost[]){
 const refs=new Map<string,{uri:string;archiveId?:number}>();
 for(const p of posts)for(const m of p.media)refs.set(mediaKey(m.uri,p.archiveId),{uri:m.uri,archiveId:p.archiveId});
 return refs;
}
export type Asset={uri:string;archiveId?:number;path?:string;error?:string};
export function portableHtml(posts:readonly FacebookPost[],assets:ReadonlyMap<string,Asset>,opts:PublishOptions){
 const w=Math.round(imageFraction[opts.size]*100);
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src \'self\' file:; media-src \'self\' file:"><title>Demetafy posts</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:980px;margin:2em auto;padding:0 1em;color:#222}article{border-top:1px solid #aaa;padding:1em 0}p,figcaption{white-space:pre-wrap;overflow-wrap:anywhere}figure{margin:0;display:inline-block;vertical-align:top;width:'+w+'%;padding:.25em;box-sizing:border-box;container-type:inline-size}img,video{width:auto;height:auto;max-width:100%;max-height:100cqw}figcaption{font-size:.85em}@media print{article{break-inside:auto}figure{break-inside:avoid}}</style></head><body><h1>Demetafy posts</h1><p>'+posts.length+' posts</p>'+posts.map(p=>'<article>'+(publicationMetadata(p,opts)?'<small>'+htmlEscape(publicationMetadata(p,opts))+'</small>':'')+(opts.showHeading!==false&&p.title?'<h2>'+htmlEscape(p.title)+'</h2>':'')+'<p>'+htmlEscape(p.text)+'</p>'+p.links.map(l=>'<p>'+htmlEscape(l)+'</p>').join('')+p.media.map(m=>{
 const asset=assets.get(mediaKey(m.uri,p.archiveId));const value=opts.captions?userImageCaption(m.caption):undefined;const caption=value?'<figcaption>'+htmlEscape(value)+'</figcaption>':'';
 if(!asset?.path)return '<p>Media '+htmlEscape(asset?.error??'not included')+': '+htmlEscape(m.uri)+'</p>'+(value?'<p>'+htmlEscape(value)+'</p>':'');
 return '<figure>'+(videoPath(m.uri)?'<video controls preload="none" src="'+htmlEscape(asset.path)+'"></video>':'<img src="'+htmlEscape(asset.path)+'" alt="'+htmlEscape(m.uri)+'">')+caption+'</figure>';
 }).join('')+'</article>').join('')+'</body></html>';
}
export async function makePortableZip(posts:readonly FacebookPost[],options:PublishOptions,read:MediaReader,signal:AbortSignal,progress:(s:string)=>void){
 const refs=[...postMediaRefs(posts)],assets=new Map<string,Asset>(),entries:ZipEntry[]=[];let cumulative=0,i=0;
 for(const [key,{uri,archiveId}] of refs){cancelled(signal);progress(`Packaging media ${++i}/${refs.length} (${(cumulative/1048576).toFixed(1)} MiB)`);
  if(!(options.images&&imagePath(uri)||options.videos&&videoPath(uri))){assets.set(key,{uri,archiveId,error:'not included'});continue;}
  let data:Uint8Array;
  try{data=await read(uri,archiveId);}catch{assets.set(key,{uri,archiveId,error:'missing/unreadable or over per-file limit'});continue;}
  cancelled(signal);if(!data.length){assets.set(key,{uri,archiveId,error:'empty media'});continue;}cumulative+=data.length;if(cumulative>MAX_EXPORT_BYTES-1024*1024)throw new Error('ZIP exceeds 64 MiB; select fewer posts.');
  const ext=uri.split('.').pop()!.toLowerCase();const path='assets/'+(videoPath(uri)?'videos':'images')+'/'+String(i).padStart(6,'0')+'.'+ext;
  entries.push({name:path,bytes:data});assets.set(key,{uri,archiveId,path});
 }
 cancelled(signal);const missing=[...assets.values()].filter(a=>!a.path&&a.error!=='not included').length;
 entries.unshift({name:'manifest.json',bytes:enc.encode(JSON.stringify({formatVersion:1,postIds:posts.map(p=>p.id),provenance:posts.map(p=>({id:p.id,archiveId:p.archiveId,mergedPostId:p.mergedPostId,mergedArchiveId:p.mergedArchiveId})),media:[...assets.values()]},null,2))});
 entries.unshift({name:'index.html',bytes:enc.encode(portableHtml(posts,assets,options))});
 return {bytes:zipStored(entries),missing};
}
export function wrapLines(text:string,measure:(s:string)=>number,maxWidth:number):string[]{
 const lines:string[]=[];
 for(const paragraph of text.split(/\r?\n/)){
  let line='';for(const token of paragraph.split(/(\s+)/u)){
   if(measure(line+token)<=maxWidth){line+=token;continue;}
   if(line.trim()){lines.push(line.trimEnd());line='';}
   if(measure(token)<=maxWidth){line=token.trimStart();continue;}
   for(const char of token){if(line&&measure(line+char)>maxWidth){lines.push(line);line='';}line+=char;}
  }
  lines.push(line.trimEnd());
 }
 return lines;
}
async function loadImage(bytes:Uint8Array,uri:string):Promise<HTMLImageElement>{
 const ext=uri.split('.').pop()!.toLowerCase(),mime=ext==='jpg'||ext==='jpeg'?'image/jpeg':ext==='tif'?'image/tiff':'image/'+ext;
 const url=URL.createObjectURL(new Blob([bytes.slice().buffer],{type:mime}));const img=new Image();
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{img.src=url;await Promise.race([img.decode(),new Promise<never>((_,rej)=>{timer=setTimeout(()=>rej(new Error('Image decode timed out')),12000);})]);return img;}
 finally{clearTimeout(timer);URL.revokeObjectURL(url);}
}
export async function renderPages(posts:readonly FacebookPost[],opts:PublishOptions,read:MediaReader,signal:AbortSignal,progress:(s:string)=>void){
 // 144 DPI (2 px per point), A4, 16 mm margins, every image fitted proportionally.
 const [width,height]=opts.landscape?[1684,1190]:[1190,1684],margin=90,bottom=height-100,usable=width-2*margin;
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const context=canvas.getContext('2d');if(!context)throw new Error('Canvas unavailable');const ctx:CanvasRenderingContext2D=context;
 const pages:PageImage[]=[];let y=margin,missing=0,total=0,hasContent=false;
 const reset=()=>{ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.fillStyle='#161616';y=margin;hasContent=false;};
 reset();
 async function finish(){if(!hasContent)return;cancelled(signal);ctx.fillStyle='#333';ctx.font='20px sans-serif';ctx.fillText('Demetafy · '+(pages.length+1),margin,height-45);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Page encoding failed')),'image/jpeg',.88));
  const jpeg=new Uint8Array(await blob.arrayBuffer());total+=jpeg.length;if(total>MAX_EXPORT_BYTES-1024*1024||pages.length>=250)throw new Error('PDF exceeds preview size/page limit; select fewer posts.');
  pages.push({jpeg,width,height});reset();}
 async function ensure(n:number){if(y+n>bottom)await finish();}
 async function paragraph(text:string,font:string,lineHeight:number){ctx.font=font;const lines=wrapLines(text,s=>ctx.measureText(s).width,usable);for(const line of lines){await ensure(lineHeight);ctx.font=font;ctx.fillStyle='#161616';ctx.fillText(line,margin,y+lineHeight*.8);y+=lineHeight;hasContent=true;}}
 for(const [i,p] of posts.entries()){
  cancelled(signal);progress(`Rendering post ${i+1}/${posts.length} · ${pages.length} pages`);await ensure(120);
  const metadata=publicationMetadata(p,opts);if(metadata)await paragraph(metadata,'24px sans-serif',32);
  if(opts.showHeading!==false&&p.title)await paragraph(p.title,'bold 32px sans-serif',42);
  if(p.text)await paragraph(p.text,'28px sans-serif',38);
  for(const link of p.links)await paragraph(link,'22px sans-serif',30);
  if(opts.images)for(const m of p.media){
   cancelled(signal);
   if(!imagePath(m.uri)){await paragraph((videoPath(m.uri)?'Video (not playable in print): ':'Media: ')+m.uri,'22px sans-serif',30);continue;}
   let img:HTMLImageElement;
   try{img=await loadImage(await read(m.uri,p.archiveId),m.uri);}catch{missing++;await paragraph('Image unavailable: '+m.uri,'22px sans-serif',30);continue;}
   cancelled(signal);const {width:iw,height:ih}=fitImage(img.naturalWidth,img.naturalHeight,usable*imageFraction[opts.size],bottom-margin-24,1.5);await ensure(ih+16);ctx.drawImage(img,margin,y,iw,ih);y+=ih+16;hasContent=true;
   const caption=opts.captions?userImageCaption(m.caption):undefined;if(caption)await paragraph(caption,'22px sans-serif',30);
  }
  y+=28;
 }
 await finish();return {pages,missing};
}
