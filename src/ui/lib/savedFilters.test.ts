import {describe,it,expect} from 'vitest';
import {blankDraft,decodeSavedFilters,saveNamedFilter,updateNamedFilter,greatestCriterionId,checkedDraft,SAVED_FILTERS_KEY} from './savedFilters';
import {BACKUP_KEYS, snapshotSettings, applyBackupSettings} from './backup';
import {compileGroup,indexPost,type Group} from './advancedSearch';
const group:Group={id:0,join:'AND',children:[{id:7,join:'OR',children:[{id:8,field:'keyword',op:'exact',value:'Antarctica'},{id:9,field:'keyword',op:'exact',value:'Arctic'}]},{id:10,field:'keyword',op:'exact',value:'kayak'}]};
const draft={...blankDraft(),query:'kayak AND (Arctic OR Antarctica)',month:'1',group};
describe('named saved filters',()=>{
 it('round trips nested groups, search words, dates and future criterion identity',()=>{
  const a=saveNamedFilter([],' Antarctica & Arctic ',draft);
  const b=decodeSavedFilters(JSON.stringify(a));
  expect(b).toEqual([{name:'Antarctica & Arctic',criteria:draft}]);
  expect(greatestCriterionId(b[0]!.criteria.group)).toBe(10);
  const matches=compileGroup(b[0]!.criteria.group);
  expect(matches(indexPost({id:1,createdAt:1,title:'Synthetic',text:'Arctic kayak',media:[],links:[]}))).toBe(true);
  expect(matches(indexPost({id:2,createdAt:1,title:'Synthetic',text:'Arctic walking',media:[],links:[]}))).toBe(false);
 });
 it('rejects duplicate names and only updates the explicitly selected filter',()=>{
  const a=saveNamedFilter([],'Trip',draft);
  expect(()=>saveNamedFilter(a,' TRIP ',draft)).toThrow('already exists');
  const b=saveNamedFilter(a,'Other',blankDraft());
  expect(updateNamedFilter(b,'Trip',blankDraft())[1]).toEqual(b[1]);
  expect(b[0]!.criteria.query).toBe(draft.query);
  expect(()=>updateNamedFilter(b,'missing',draft)).toThrow('Select');
 });
 it('rejects malformed or unsafe-size data, invalid groups, duplicate ids and syntax',()=>{
  expect(()=>decodeSavedFilters('oops')).toThrow();
  expect(()=>decodeSavedFilters('x'.repeat(65537))).toThrow('size');
  expect(()=>checkedDraft({...draft,query:'('})).toThrow();
  expect(()=>checkedDraft({...draft,group:{id:0,join:'AND',children:[{id:1,field:'keyword',op:'exact',value:'x'},{id:1,field:'keyword',op:'exact',value:'y'}]}})).toThrow();
 });
 it('includes the saved filter key in configuration backup and restore',()=>{
  const json=JSON.stringify(saveNamedFilter([],'Test',draft));
  expect(BACKUP_KEYS).toContain(SAVED_FILTERS_KEY);
  expect(snapshotSettings({getItem:key=>key===SAVED_FILTERS_KEY?json:null})).toEqual({[SAVED_FILTERS_KEY]:json});
  const store=new Map<string,string>();applyBackupSettings({[SAVED_FILTERS_KEY]:json},{setItem:(k,v)=>{store.set(k,v);},removeItem:k=>{store.delete(k);}});
  expect(decodeSavedFilters(store.get(SAVED_FILTERS_KEY)!)[0]!.criteria).toEqual(draft);
 });
});
