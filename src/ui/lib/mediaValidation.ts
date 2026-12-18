export type MediaKind = 'image'|'video'|'unsupported';
export interface MediaTarget {uri:string;src:string;kind:MediaKind}
export interface MediaResult {uri:string;kind:MediaKind;status:'decoded'|'failed'|'timeout'|'unsupported'|'cancelled';detail:string}
export function validationSummary(results:readonly MediaResult[]){
  const counts={decoded:0,failed:0,timeout:0,unsupported:0,cancelled:0};
  for(const result of results)counts[result.status]++;
  return counts;
}
export function validationDimensions(width:number,height:number){return `${width} × ${height} px (width × height; ${width>height?'landscape':height>width?'portrait':'square'})`;}
export function mediaKind(uri:string):MediaKind {
  if(/\.(jpe?g|png|gif|webp|avif|bmp|ico)$/i.test(uri))return 'image';
  if(/\.(mp4|mov|webm|m4v)$/i.test(uri))return 'video';
  return 'unsupported';
}
export function mediaTargets(uris:readonly string[], url:(path:string)=>string):MediaTarget[] {
  return [...new Set(uris)].map(uri=>({uri,src:url(uri),kind:mediaKind(uri)}));
}
export function probeMedia(target:MediaTarget,signal:AbortSignal, timeoutMs=15000):Promise<MediaResult> {
  const result=(status:MediaResult['status'],detail:string):MediaResult=>({uri:target.uri,kind:target.kind,status,detail});
  if(signal.aborted)return Promise.resolve(result('cancelled','Cancelled'));
  if(target.kind==='unsupported')return Promise.resolve(result('unsupported','File type not tested'));
  return new Promise(resolve=>{
    const media=target.kind==='image'?new Image():document.createElement('video');
    let done=false;
    const finish=(status:MediaResult['status'],detail:string)=>{
      if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',abort);
      media.onerror=null;
      if(media instanceof HTMLVideoElement){media.onloadeddata=null;media.pause();media.removeAttribute('src');media.load();}
      else {media.onload=null;media.removeAttribute('src');}
      resolve(result(status,detail));
    };
    const abort=()=>finish('cancelled','Cancelled');
    const timer=setTimeout(()=>finish('timeout','No decoded frame within time limit'),timeoutMs);
    signal.addEventListener('abort',abort,{once:true});
    media.onerror=()=>finish('failed','Could not load or decode; missing or unsupported/corrupt');
    if(media instanceof HTMLVideoElement){
      media.preload='auto';media.muted=true;
      media.onloadeddata=()=>finish(media.videoWidth>0?'decoded':'failed',media.videoWidth>0?validationDimensions(media.videoWidth,media.videoHeight)+'; first frame decoded; full playback not checked':'No video frame');
    }else media.onload=()=>finish(media.naturalWidth>0?'decoded':'failed',validationDimensions(media.naturalWidth,media.naturalHeight)+'; image loaded');
    media.src=target.src;
  });
}
