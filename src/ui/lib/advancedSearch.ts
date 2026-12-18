import type { FacebookPost } from './queries';
import { words, postDate, dayKey, postWords } from './postDiscovery';

export type Field = 'keyword'|'title'|'text'|'month'|'year'|'date'|'media';
export type Operator = 'exact'|'contains'|'starts'|'phrase'|'before'|'after';
export type Criterion = { id: number; field: Field; op: Operator; value: string };
export type Group = { id: number; join: 'AND'|'OR'|'NOT'; children: Node[] };
export type Node = Criterion | Group;
export const isGroup = (n: Node): n is Group => 'children' in n;
export const emptyGroup = (): Group => ({id:0,join:'AND',children:[]});
export const fieldOperators = (field: Field): Operator[] => field==='date'?['exact','before','after']:field==='month'||field==='year'||field==='media'?['exact']:['exact','contains','starts','phrase'];
export function editNode(group:Group,id:number,edit:(n:Node)=>Node|null):Group {
  if(group.id===id) return (edit(group) as Group|null) ?? emptyGroup();
  return {...group,children:group.children.flatMap(n=>{
    if(n.id===id){const next=edit(n);return next?[next]:[];}
    return [isGroup(n)?editNode(n,id,edit):n];
  })};
}
export interface IndexedPost {post:FacebookPost; tokens:Set<string>; text:string; date:Date}
export const indexPost = (post:FacebookPost):IndexedPost => {
  const tokens=postWords(post);
  return {post,tokens:new Set(tokens),text:tokens.join(' '),date:postDate(post.createdAt)};
};
export function validateGroup(group:Group,root=true):string {
  if(!root&&!group.children.length)return 'Remove or complete empty groups.';
  for(const n of group.children){
    if(isGroup(n)){const e=validateGroup(n,false);if(e)return e;continue;}
    if(!n.value.trim())return 'Complete all criteria before applying.';
    if(n.field==='month'&&!/^(?:[1-9]|1[0-2])$/.test(n.value))return 'Choose a month.';
    if(n.field==='year'&&!/^\d{4}$/.test(n.value))return 'Enter a four-digit year.';
    if(n.field==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(n.value))return 'Choose a date.';
    if(!fieldOperators(n.field).includes(n.op))return 'Choose a valid operator.';
    if(n.field==='media'&&!['image','video','none'].includes(n.value))return 'Choose a media type.';
    if(['keyword','title','text'].includes(n.field)&&!words(n.value).length)return 'Enter a word or phrase.';
  }
  return '';
}
export const videoPath = (uri:string)=> /\.(mp4|mov|m4v|webm|avi|mkv|3gp)$/i.test(uri);
export const imagePath = (uri:string)=> /\.(jpg|jpeg|png|gif|webp|avif|bmp|heic|heif|tiff?)$/i.test(uri);
export function compileGroup(group:Group):(p:IndexedPost)=>boolean {
  const tests=group.children.map(n=>{
    if(isGroup(n))return compileGroup(n);
    const value=words(n.value).join(' ');
    return (p:IndexedPost)=>{
      if(n.field==='month')return p.date.getMonth()+1===Number(n.value);
      if(n.field==='year')return p.date.getFullYear()===Number(n.value);
      if(n.field==='date'){const day=dayKey(p.date);return n.op==='before'?day<n.value:n.op==='after'?day>n.value:day===n.value;}
      if(n.field==='media')return n.value==='none'?p.post.media.length===0:p.post.media.some(m=>n.value==='video'?videoPath(m.uri):imagePath(m.uri));
      const tokens=n.field==='keyword'?p.tokens:new Set(words(n.field==='title'?p.post.title:p.post.text));
      const text=n.field==='keyword'?p.text:words(n.field==='title'?p.post.title:p.post.text).join(' ');
      if(n.op==='exact')return value.split(' ').every(w=>tokens.has(w));
      if(n.op==='phrase')return (' '+text+' ').includes(' '+value+' ');
      if(n.op==='starts')return [...tokens].some(w=>w.startsWith(value));
      return text.includes(value);
    };
  });
  return p=>!tests.length|| (group.join==='OR'?tests.some(t=>t(p)):group.join==='NOT'?!tests.some(t=>t(p)):tests.every(t=>t(p)));
}
export function bulkSelection(current:ReadonlySet<number>,matching:readonly number[],action:'all'|'reverse'|'clear'):Set<number>{
  const next=new Set(current);
  for(const id of matching){if(action==='clear'||(action==='reverse'&&next.has(id)))next.delete(id);else next.add(id);}
  return next;
}
export function scopedPosts(posts:readonly FacebookPost[],checked:ReadonlySet<number>,scope:'filtered'|'selected'):FacebookPost[]{
  return posts.filter(p=>scope==='filtered'||checked.has(p.id));
}
// Display snapshots are independent of the live checked scope used for exports.
export function snapshotChecks(checked:ReadonlySet<number>):ReadonlySet<number>{return new Set(checked);}
export function displayedPosts(posts:FacebookPost[],scope:'filtered'|'selected',snapshot:ReadonlySet<number>):FacebookPost[]{
 return scope==='filtered'?posts:scopedPosts(posts,snapshot,'selected');
}
export type KeywordCounts = [string,number][];
export function filterKeywords(entries:KeywordCounts,options:{excluded:string;ignoreNumbers:boolean;minCount:number;search:string;sort:'alpha'|'count'}):KeywordCounts{
  const excluded=new Set(words(options.excluded));const search=options.search.normalize('NFKC').toLocaleLowerCase();
  return entries.filter(([w,n])=>w.length>=2&&!excluded.has(w)&&(!options.ignoreNumbers||!/^\p{N}+$/u.test(w))&&n>=options.minCount&&w.includes(search))
    .sort((a,b)=>options.sort==='count'?b[1]-a[1]||a[0].localeCompare(b[0]):a[0].localeCompare(b[0]));
}
export async function buildKeywords(posts:readonly IndexedPost[],cancelled:()=>boolean):Promise<KeywordCounts>{
  const counts=new Map<string,number>();
  for(let i=0;i<posts.length;i++){
    for(const word of posts[i]!.tokens)counts.set(word,(counts.get(word)??0)+1);
    if(i%50===0){await new Promise<void>(r=>setTimeout(r,0));if(cancelled())return [];}
  }
  return [...counts];
}
