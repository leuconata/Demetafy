import {describe,it,expect} from 'vitest';
import {mediaKind,mediaTargets,probeMedia,validationSummary,validationDimensions} from './mediaValidation';
describe('media validation',()=>{
  it('classifies case insensitive formats and does not guess unknown types',()=>{expect(mediaKind('a.JPG')).toBe('image');expect(mediaKind('b.MP4')).toBe('video');expect(mediaKind('c.heic')).toBe('unsupported');});
  it('deduplicates exact paths but preserves case-sensitive references',()=>expect(mediaTargets(['a.jpg','a.jpg','A.jpg'],x=>'local:'+x).map(x=>x.src)).toEqual(['local:a.jpg','local:A.jpg']));
  it('reports cancelled and unsupported without opening a resource',async()=>{const c=new AbortController();expect((await probeMedia({uri:'a',src:'local:a',kind:'unsupported'},c.signal)).status).toBe('unsupported');c.abort();expect((await probeMedia({uri:'a.jpg',src:'local:a',kind:'image'},c.signal)).status).toBe('cancelled');});
});

it('reports all validation outcomes separately and labels actual dimensions',()=>{
 const statuses=['decoded','failed','timeout','unsupported','cancelled'] as const;
 expect(validationSummary(statuses.map(status=>({uri:'synthetic.jpg',kind:'image',status,detail:''})))).toEqual({decoded:1,failed:1,timeout:1,unsupported:1,cancelled:1});
 expect(validationDimensions(800,400)).toBe('800 × 400 px (width × height; landscape)');
 expect(validationDimensions(400,800)).toBe('400 × 800 px (width × height; portrait)');
});
