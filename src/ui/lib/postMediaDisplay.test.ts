import {it,expect} from 'vitest';
import {initialShowAllImages,showInlineImages} from './postMediaDisplay';
it('starts text-only if Show all images is unchecked or legacy manual/text was selected',()=>{
 expect(initialShowAllImages(null,null)).toBe(false);
 expect(initialShowAllImages('false','auto')).toBe(false);
 expect(initialShowAllImages('true','manual')).toBe(false);
 expect(initialShowAllImages('true','auto')).toBe(true);
});
it('keeps other posts text only and allows individual expansion independently of visibility',()=>{
 expect(showInlineImages(false,true,false)).toBe(false);
 expect(showInlineImages(false,false,true)).toBe(true);
 expect(showInlineImages(false,true,true)).toBe(true);
 expect(showInlineImages(true,false,true)).toBe(false);
 expect(showInlineImages(true,true,false)).toBe(true);
});
