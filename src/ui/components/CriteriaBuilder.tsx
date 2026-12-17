import {For,Show,Index,type JSX} from 'solid-js';
import {type Group,type Node,type Criterion,type Field,type Operator,isGroup,fieldOperators} from '../lib/advancedSearch';
const fields:Field[]=['keyword','title','text','month','year','date','media'];
const operators:Record<Operator,string>={exact:'Exact',contains:'Contains (LIKE)',starts:'Starts with',phrase:'Exact phrase',before:'Before',after:'After'};
export default function CriteriaBuilder(props:{group:Group; change:(id:number,edit:(n:Node)=>Node|null)=>void;nextId:()=>number;depth?:number}):JSX.Element{
  const add=(group:boolean)=>props.change(props.group.id,n=>({...n,children:[...(n as Group).children,group?{id:props.nextId(),join:'AND',children:[]}:{id:props.nextId(),field:'keyword',op:'exact',value:''}]} as Group));
  function condition(get:()=>Criterion){
    const update=(patch:Partial<Criterion>)=>props.change(get().id,old=>({...old,...patch} as Criterion));
    return <div class="flex flex-col gap-1 rounded border border-border p-2">
      <div class="flex gap-2"><select aria-label="Criterion field" value={get().field} onChange={e=>{const field=e.currentTarget.value as Field;update({field,op:fieldOperators(field)[0],value:''});}}><For each={fields}>{f=><option value={f}>{f}</option>}</For></select>
      <select aria-label="Criterion operator" value={get().op} onChange={e=>update({op:e.currentTarget.value as Operator})}><For each={fieldOperators(get().field)}>{o=><option value={o}>{operators[o]}</option>}</For></select>
      <button aria-label="Remove criterion" onClick={()=>props.change(get().id,()=>null)}>Remove</button></div>
      <Show when={get().field==='month'} fallback={<Show when={get().field==='media'} fallback={<input aria-label="Criterion value" class="w-full border border-border rounded p-1" type={get().field==='date'?'date':'text'} value={get().value} onInput={e=>update({value:e.currentTarget.value})}/>}><select aria-label="Media type" value={get().value} onChange={e=>update({value:e.currentTarget.value})}><option value="">Choose</option><option value="image">With images</option><option value="video">With videos</option><option value="none">Without media</option></select></Show>}>
        <select aria-label="Month" value={get().value} onChange={e=>update({value:e.currentTarget.value})}><option value="">Choose month</option><For each={Array.from({length:12},(_,i)=>i+1)}>{m=><option value={m}>{new Date(2000,m-1,1).toLocaleString(undefined,{month:'long'})}</option>}</For></select>
      </Show>
    </div>;
  }
  return <div class="rounded border border-border p-2 flex flex-col gap-2"><div class="flex gap-2 items-center"><select aria-label="Group operator" value={props.group.join} onChange={e=>props.change(props.group.id,n=>({...n,join:e.currentTarget.value} as Group))}><option value="AND">All (AND)</option><option value="OR">Any (OR)</option><option value="NOT">None (NOT)</option></select><Show when={props.depth}><button onClick={()=>props.change(props.group.id,()=>null)}>Remove group</button></Show></div>
    <Index each={props.group.children}>{n=><Show when={isGroup(n())} fallback={condition(()=>n() as Criterion)}><CriteriaBuilder group={n() as Group} change={props.change} nextId={props.nextId} depth={(props.depth??0)+1}/></Show>}</Index>
    <div class="flex gap-2"><button onClick={()=>add(false)}>+ Criterion</button><button disabled={(props.depth??0)>=5} onClick={()=>add(true)}>+ Group</button></div></div>;
}
