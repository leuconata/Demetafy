import {emptyGroup,fieldOperators,isGroup,validateGroup,type Group,type Node,type Field,type Operator} from './advancedSearch';
import {compileExpression} from './postDiscovery';
export const SAVED_FILTERS_KEY='demetafy.discovery.savedFilters';
export interface FilterDraft {query:string;month:string;year:string;from:string;to:string;radius:number;group:Group}
export interface SavedFilter {name:string;criteria:FilterDraft}
const key=(name:string)=>name.trim().normalize('NFKC').toLocaleLowerCase();
const fields:Field[]=['keyword','title','text','month','year','date','media'];
const record=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
function checkedGroup(value:unknown):Group{
 const ids=new Set<number>();let count=0;
 function visit(v:unknown,depth:number):Node{
  if(!record(v)||!Number.isSafeInteger(v.id)||Number(v.id)<0||ids.has(Number(v.id))||depth>6||++count>200)throw new Error('Invalid saved criterion tree.');
  const id=Number(v.id);ids.add(id);
  if(Array.isArray(v.children)){
   if(!['AND','OR','NOT'].includes(String(v.join)))throw new Error('Invalid group operator.');
   return {id,join:v.join as Group['join'],children:v.children.map(c=>visit(c,depth+1))};
  }
  if(!fields.includes(v.field as Field)||!fieldOperators(v.field as Field).includes(v.op as Operator)||typeof v.value!=='string'||v.value.length>1000)throw new Error('Invalid saved criterion.');
  return {id,field:v.field as Field,op:v.op as Operator,value:v.value};
 }
 const tree=visit(value,0);if(!isGroup(tree)||tree.id!==0)throw new Error('Invalid root group.');
 const err=validateGroup(tree);if(err)throw new Error(err);return tree;
}
export function checkedDraft(value:unknown):FilterDraft{
 if(!record(value)||typeof value.query!=='string'||value.query.length>4000||typeof value.month!=='string'||typeof value.year!=='string'||typeof value.from!=='string'||typeof value.to!=='string'||typeof value.radius!=='number')throw new Error('Invalid filter settings.');
 if(!/^(?:[1-9]|1[0-2])?$/.test(value.month)||!/^(?:\d{4})?$/.test(value.year)||![value.from,value.to].every(s=>/^(?:\d{4}-\d{2}-\d{2})?$/.test(s))||!Number.isInteger(value.radius)||value.radius< -1||value.radius>30||(value.from&&value.to&&value.from>value.to))throw new Error('Invalid filter dates.');
 compileExpression(value.query);
 return {query:value.query,month:value.month,year:value.year,from:value.from,to:value.to,radius:value.radius,group:checkedGroup(value.group)};
}
export const blankDraft=():FilterDraft=>({query:'',month:'',year:'',from:'',to:'',radius:-1,group:emptyGroup()});
export function greatestCriterionId(n:Node):number{return isGroup(n)?Math.max(n.id,...n.children.map(greatestCriterionId)):n.id;}
export function decodeSavedFilters(raw:string|null):SavedFilter[]{
 if(!raw)return [];
 if(new TextEncoder().encode(raw).length>65536)throw new Error('Saved filters exceed the backup size limit.');
 const values:unknown=JSON.parse(raw);if(!Array.isArray(values)||values.length>50)throw new Error('Invalid saved filter list.');
 const names=new Set<string>();return values.map(v=>{
  if(!record(v)||typeof v.name!=='string'||!key(v.name)||v.name.length>80||names.has(key(v.name)))throw new Error('Invalid or duplicate saved filter name.');
  names.add(key(v.name));return {name:v.name,criteria:checkedDraft(v.criteria)};
 });
}
export function saveNamedFilter(filters:readonly SavedFilter[],name:string,criteria:FilterDraft):SavedFilter[]{
 const clean=name.trim();if(!clean||clean.length>80)throw new Error('Enter a name (1–80 characters).');
 if(filters.some(f=>key(f.name)===key(clean)))throw new Error('That filter name already exists. Choose a different name or use Update selected.');
 return decodeSavedFilters(JSON.stringify([...filters,{name:clean,criteria}]));
}
export function updateNamedFilter(filters:readonly SavedFilter[],name:string,criteria:FilterDraft):SavedFilter[]{
 if(!filters.some(f=>f.name===name))throw new Error('Select a saved filter to update.');
 return decodeSavedFilters(JSON.stringify(filters.map(f=>f.name===name?{name,criteria}:f)));
}
