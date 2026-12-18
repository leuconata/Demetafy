/** Legacy media and allImages settings become one preference. Existing text/manual choices stay on demand. */
export function initialShowAllImages(allImages:string|null,legacyMode:string|null):boolean{
 if(legacyMode==='text'||legacyMode==='manual')return false;
 return allImages==='true';
}
export function showInlineImages(auto:boolean,ready:boolean,expanded:boolean):boolean{
 return auto?ready:expanded;
}

export const inlineImagePath=(uri:string)=>/\.(jpg|jpeg|png|gif|webp|avif|bmp)$/i.test(uri);
