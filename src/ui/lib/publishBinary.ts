// Pure bounded file builders: no network, no new packages.
const encoder=new TextEncoder();
const ascii=(s:string)=>encoder.encode(s);
export const MAX_EXPORT_BYTES=64*1024*1024;
export const concat=(parts:readonly Uint8Array[])=>{
 const total=parts.reduce((n,p)=>n+p.length,0);if(total>MAX_EXPORT_BYTES)throw new Error('Export exceeds 64 MiB; choose a smaller post scope.');
 const result=new Uint8Array(total);let offset=0;for(const p of parts){result.set(p,offset);offset+=p.length;}return result;
};
const crcTable=Array.from({length:256},(_,i)=>{let v=i;for(let j=0;j<8;j++)v=v&1?0xedb88320^(v>>>1):v>>>1;return v>>>0;});
export function crc32(bytes:Uint8Array){let v=0xffffffff;for(const b of bytes)v=crcTable[(v^b)&255]!^(v>>>8);return (v^0xffffffff)>>>0;}
export interface ZipEntry {name:string;bytes:Uint8Array}
export function zipStored(entries:readonly ZipEntry[]){
 if(!entries.length||entries.length>65535)throw new Error('Invalid ZIP entry count');
 const local:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0,centralSize=0;const names=new Set<string>();
 for(const {name,bytes} of entries){
  if(!/^[a-zA-Z0-9_./-]+$/.test(name)||name.startsWith('/')||name.split('/').some(x=>x===''||x==='..'||x==='.')||names.has(name))throw new Error('Unsafe or duplicate ZIP name');
  names.add(name);const n=ascii(name),crc=crc32(bytes);const l=new Uint8Array(30);const lv=new DataView(l.buffer);
  lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(12,33,true);lv.setUint32(14,crc,true);lv.setUint32(18,bytes.length,true);lv.setUint32(22,bytes.length,true);lv.setUint16(26,n.length,true);
  const c=new Uint8Array(46);const cv=new DataView(c.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(14,33,true);cv.setUint32(16,crc,true);cv.setUint32(20,bytes.length,true);cv.setUint32(24,bytes.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);
  local.push(l,n,bytes);central.push(c,n);offset+=l.length+n.length+bytes.length;centralSize+=c.length+n.length;
  if(offset+centralSize>MAX_EXPORT_BYTES)throw new Error('ZIP exceeds 64 MiB; export fewer posts.');
 }
 const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);return concat([...local,...central,end]);
}
// One JPEG per complete A4 page, valid PDF /DCTDecode image streams and xref.
// Raster text preserves Unicode and print layout but is not searchable.
export interface PageImage {jpeg:Uint8Array;width:number;height:number}
export function jpegPdf(pages:readonly PageImage[],landscape=false):Uint8Array {
 if(!pages.length||pages.length>250)throw new Error('Choose 1–250 PDF pages.');
 const [w,h]=landscape?[841.89,595.28]:[595.28,841.89];
 const blocks:Uint8Array[]=[ascii('%PDF-1.4\n% Demetafy local export\n')];const offsets=[0];let pos=blocks[0]!.length;
 const append=(data:Uint8Array)=>{blocks.push(data);pos+=data.length;if(pos>MAX_EXPORT_BYTES)throw new Error('PDF exceeds 64 MiB; choose fewer posts.');};
 function object(id:number,parts:Uint8Array[]){offsets[id]=pos;append(ascii(id+' 0 obj\n'));parts.forEach(append);append(ascii('\nendobj\n'));}
 object(1,[ascii('<< /Type /Catalog /Pages 2 0 R >>')]);
 object(2,[ascii('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>3+i*3+' 0 R').join(' ')+'] >>')]);
 pages.forEach((p,i)=>{const id=3+i*3,img=id+1,content=id+2;
  if(p.width<=0||p.height<=0||p.jpeg[0]!==255||p.jpeg[1]!==216)throw new Error('Invalid JPEG page');
  const stream=ascii(`q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q\n`);
  object(id,[ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${content} 0 R >>`)]);
  object(img,[ascii(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`),p.jpeg,ascii('\nendstream')]);
  object(content,[ascii(`<< /Length ${stream.length} >>\nstream\n`),stream,ascii('endstream')]);
 });
 const xref=pos;append(ascii(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));return concat(blocks);
}
