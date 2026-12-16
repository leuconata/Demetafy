import { describe, expect, it } from 'vitest';
import { serializePosts,csvCell } from './postExport';
import type { FacebookPost } from './queries';
const post:FacebookPost={id:42,createdAt:1700000000,title:'<script>alert(1)</script>',text:'First\n"quote" & café',links:['javascript:alert(1)'],media:[{uri:'media/a.jpg',createdAt:null}]};
describe('post exports',()=>{
  it('preserves the complete post in JSON',()=>expect(JSON.parse(serializePosts([post],'json')).posts).toEqual([post]));
  it('escapes archive HTML and does not create active links',()=>{const s=serializePosts([post],'html');expect(s).toContain('&lt;script&gt;');expect(s).not.toContain('<script>');expect(s).not.toContain('href=');expect(s).toContain('media/a.jpg');});
  it('includes text and media references in CSV with CRLF and formula protection',()=>{const s=serializePosts([post],'csv');expect(s).toContain('""quote""');expect(s).toContain('\r\n');expect(csvCell(' =1+2')).toBe('"\' =1+2"');expect(csvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');});
});
