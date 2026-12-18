import {describe,it,expect} from 'vitest';
import {indexPost,compileGroup,validateGroup,emptyGroup,editNode,bulkSelection,scopedPosts,snapshotChecks,displayedPosts,buildKeywords,filterKeywords,type Group} from './advancedSearch';
import type {FacebookPost} from './queries';
const post=(id:number,text:string,month:number):FacebookPost=>({id,title:'Synthetic',text,createdAt:new Date(2025,month-1,12).getTime(),media:[],links:[]});
const fixture=[post(1,'Antarctica kayak',1),post(2,'Arctic kayak',3),post(3,'Antarctic kayak',1),post(4,'Antarctica walking',3),post(5,'Arctic kayak',2)];
const tree:Group={id:0,join:'AND',children:[{id:1,join:'OR',children:[{id:2,field:'month',op:'exact',value:'1'},{id:3,field:'month',op:'exact',value:'3'}]},{id:4,join:'OR',children:[{id:5,field:'keyword',op:'exact',value:'Antarctica'},{id:6,field:'keyword',op:'exact',value:'Arctic'}]},{id:7,field:'keyword',op:'exact',value:'kayak'}]};
describe('D02.7A advanced discovery',()=>{
 it('matches nested month/keyword OR and AND',()=>expect(fixture.map(indexPost).filter(compileGroup(tree)).map(p=>p.post.id)).toEqual([1,2]));
 it('matches directional LIKE and exact token distinctly',()=>{
  const g=(op:'exact'|'contains',value:string):Group=>({id:0,join:'AND',children:[{id:1,field:'keyword',op,value}]});
  expect(fixture.map(indexPost).filter(compileGroup(g('exact','Antarctic'))).map(p=>p.post.id)).toEqual([3]);
  expect(fixture.map(indexPost).filter(compileGroup(g('contains','Antarctic'))).map(p=>p.post.id)).toEqual([1,3,4]);
 });
 it('removes a condition without changing applied tree',()=>{const draft=editNode(tree,2,()=>null);expect(tree.children).not.toEqual(draft.children);expect(fixture.map(indexPost).filter(compileGroup(draft)).map(p=>p.post.id)).toEqual([2]);});
 it('rejects incomplete groups/values',()=>{expect(validateGroup(emptyGroup())).toBe('');expect(validateGroup({id:0,join:'AND',children:[{id:1,join:'OR',children:[]}]})).not.toBe('');});
 it('retains hidden selections and scopes export',()=>{const all=bulkSelection(new Set([5]),[1,2,3],'all');expect([...all]).toEqual([5,1,2,3]);const reverse=bulkSelection(new Set([5,1]),[1,2,3],'reverse');expect([...reverse]).toEqual([5,2,3]);expect(scopedPosts(fixture.slice(0,3),reverse,'selected').map(p=>p.id)).toEqual([2,3]);expect([...bulkSelection(reverse,[1,2,3],'clear')]).toEqual([5]);});
 it('builds a 14,576-word synthetic index and filters noise',async()=>{const rows=[post(1,Array.from({length:14576},(_,i)=>'term'+i).join(' ')+' from 123',1)];const entries=await buildKeywords(rows.map(indexPost),()=>false);const result=filterKeywords(entries,{excluded:'from synthetic',ignoreNumbers:true,minCount:1,search:'term',sort:'alpha'});expect(result).toHaveLength(14576);expect(filterKeywords(entries,{excluded:'from synthetic',ignoreNumbers:true,minCount:1,search:'123',sort:'count'}).some(([word])=>word==='123')).toBe(false);});
 it('cancels background index',async()=>expect(await buildKeywords(fixture.map(indexPost),()=>true)).toEqual([]));
});

it('retains checked-view membership until deliberately refreshed, while exports use live checks',()=>{
 let live=new Set([1,2,3]);
 let displayed=snapshotChecks(live);
 const initially=displayedPosts(fixture,'selected',displayed);
 expect(displayedPosts(fixture,'filtered',displayed)).toBe(fixture);
 live=bulkSelection(live,[2],'clear');
 expect(displayedPosts(fixture,'selected',displayed)).toEqual(initially);
 expect(scopedPosts(fixture,live,'selected').map(p=>p.id)).toEqual([1,3]);
 live=bulkSelection(live,[2],'all');
 expect(scopedPosts(fixture,live,'selected')).toEqual(initially);
 live=bulkSelection(live,[2],'clear');
 displayed=snapshotChecks(live);
 expect(displayedPosts(fixture,'selected',displayed).map(p=>p.id)).toEqual([1,3]);
});
