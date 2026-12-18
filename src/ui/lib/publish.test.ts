import {describe,it,expect} from 'vitest';
import {crc32,zipStored,jpegPdf} from './publishBinary';
import {makePortableZip,portableHtml,wrapLines,normalizeSize,IMAGE_SIZES,imageFraction,fitImage,userImageCaption,publicationMetadata,type PublishOptions} from './publish';
import {csvProfile} from './postExport';
import {parseFacebookPostMedia,type FacebookPost} from './queries';
const post:FacebookPost={id:7,createdAt:1730000000000,title:'Synthetic <script>',text:'Example\nText',links:[],media:[{uri:'media/demo.avif',createdAt:null,caption:'A <caption>'},{uri:'media/missing.jpg',createdAt:null}]};
const opts:PublishOptions={size:'large',landscape:false,images:true,videos:false,captions:true};
const enc=new TextEncoder();
describe('D02.7B publication',()=>{
 it('writes correct ZIP signature, central directory and CRC',()=>{const bytes=enc.encode('123456789');expect(crc32(bytes)).toBe(0xcbf43926);const zip=zipStored([{name:'index.html',bytes}]);const v=new DataView(zip.buffer);expect(v.getUint32(0,true)).toBe(0x04034b50);expect(v.getUint32(zip.length-22,true)).toBe(0x06054b50);expect(v.getUint32(14,true)).toBe(crc32(bytes));});
 it('rejects traversal, duplicate and absolute ZIP paths',()=>{for(const name of ['../a','/a','a/../b'])expect(()=>zipStored([{name,bytes:enc.encode('x')}])).toThrow();expect(()=>zipStored([{name:'a',bytes:enc.encode('a')},{name:'a',bytes:enc.encode('b')}])).toThrow();});
 it('escapes post captions and emits relative images only when packaged',()=>{const html=portableHtml([post],new Map([['media/demo.avif',{uri:'media/demo.avif',path:'assets/images/000001.avif'}]]),opts);expect(html).toContain('src="assets/images/000001.avif"');expect(html).toContain('A &lt;caption&gt;');expect(html).not.toContain('<script>');expect(html).toContain('missing.jpg');expect(portableHtml([post],new Map(),{...opts,captions:false})).not.toContain('A &lt;caption&gt;');});
 it('packages manifest and tracks missing sources',async()=>{const result=await makePortableZip([post],opts,async uri=>{if(uri.includes('missing'))throw new Error('missing');return enc.encode('test bytes');},new AbortController().signal,()=>{});expect(result.missing).toBe(1);const text=new TextDecoder().decode(result.bytes);expect(text).toContain('manifest.json');expect(text).toContain('assets/images/000001.avif');expect(text).toContain('missing/unreadable');});
 it('cancels before packaging',async()=>{const c=new AbortController();c.abort();await expect(makePortableZip([post],opts,async()=>enc.encode('x'),c.signal,()=>{})).rejects.toThrow('cancelled');});
 it('writes real PDF header, image filter, two pages and xref offsets',()=>{const jpeg=new Uint8Array([255,216,255,217]);const pdf=jpegPdf([{jpeg,width:2,height:2},{jpeg,width:2,height:2}],true);const text=new TextDecoder('latin1').decode(pdf);expect(text.startsWith('%PDF-1.4')).toBe(true);expect(text).toContain('/Count 2');expect(text).toContain('/DCTDecode');expect(text).toContain('/MediaBox [0 0 841.89 595.28]');const xref=Number(text.match(/startxref\n(\d+)/)![1]);expect(new TextDecoder().decode(pdf.slice(xref,xref+4))).toBe('xref');});
 it('wraps long Unicode tokens without clipping',()=>{const lines=wrapLines('one two\nabcdefghij',s=>s.length,5);expect(lines).toEqual(['one','two','abcde','fghij']);});
 it('supports CSV column ordering and header count',()=>{expect(csvProfile([post],['title','id','media count'])).toContain('"title","id","media count"\r\n"Synthetic <script>","7","2"');});
 it('retains media captions from JSON and handles old rows',()=>{expect(parseFacebookPostMedia(JSON.stringify(post.media))).toEqual(post.media);});
});

it('offers increasing five-size presets and migrates legacy full size',()=>{expect(IMAGE_SIZES).toEqual(['thumbnail','small','medium','large','xlarge']);expect(normalizeSize('full')).toBe('xlarge');expect(normalizeSize(null)).toBe('thumbnail');expect(IMAGE_SIZES.map(s=>imageFraction[s])).toEqual([.18,.28,.48,.75,1]);});

it('packages identical media paths from distinct sources separately with provenance',async()=>{
 const a={...post,id:1,archiveId:11,media:[{uri:'shared.jpg',createdAt:null}]};
 const b={...a,id:2,archiveId:22};
 const calls:number[]=[];
 const result=await makePortableZip([a,b],opts,async (_uri,source)=>{calls.push(source!);return enc.encode('source-'+source);},new AbortController().signal,()=>{});
 expect(calls).toEqual([11,22]);
 const zip=new TextDecoder().decode(result.bytes);
 expect(zip).toContain('assets/images/000001.jpg');
 expect(zip).toContain('assets/images/000002.jpg');
 expect(zip).toContain('source-11');expect(zip).toContain('source-22');
 expect(zip).toContain('"archiveId": 11');expect(zip).toContain('"archiveId": 22');
});

it('swaps long/short sides for landscape and portrait without stretching or cropping',()=>{
 expect(fitImage(1200,600,400,800)).toEqual({width:400,height:200});
 expect(fitImage(600,1200,400,800)).toEqual({width:200,height:400});
 expect(fitImage(600,1200,400,300)).toEqual({width:150,height:300});
});
it('suppresses exact generated captions, retaining genuine text and fallback',()=>{
 for(const label of ['Mobile Uploads',' mobile  uploads ','Photo Upload','PHOTO UPLOADS','Mobile Upload'])expect(userImageCaption(label)).toBeUndefined();
 expect(userImageCaption('Mobile Uploads','Kayak at sunrise')).toBe('Kayak at sunrise');
 expect(userImageCaption('Photo Upload from the river')).toBe('Photo Upload from the river');
 const p={...post,media:[{uri:'a.jpg',createdAt:null,caption:'Mobile Uploads'},{uri:'b.jpg',createdAt:null,caption:'Photo Upload'},{uri:'c.jpg',createdAt:null,caption:'Actual caption'}]};
 const html=portableHtml([p],new Map(),opts);
 expect(html).not.toContain('Mobile Uploads');expect(html).not.toContain('Photo Upload');expect(html).toContain('Actual caption');
});

it('can independently omit date, post numbers, source and headings without removing post text',()=>{
 const p={...post,archiveId:12,mergedPostId:14,title:'Example Person added 2 new photos.'};
 const noDate={...opts,showDate:false};
 expect(publicationMetadata(p,noDate)).toBe('Post 7 · Source #12 · Merged post #14');
 expect(publicationMetadata(p,{...opts,showPostNumber:false})).not.toContain('Post 7');
 const hidden={...opts,showDate:false,showPostNumber:false,showHeading:false};
 expect(publicationMetadata(p,hidden)).toBe('');
 const html=portableHtml([p],new Map(),hidden);
 expect(html).not.toContain('Example Person');expect(html).not.toContain('<small>');expect(html).not.toContain('Source #12');
 expect(html).toContain('Example\nText');
 expect(portableHtml([p],new Map(),opts)).toContain('Example Person added 2 new photos.');
});
