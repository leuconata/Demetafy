import { createMemo, createResource, createSignal, createEffect, on, onCleanup, For, Show, type JSX } from 'solid-js';
import { useSearchParams } from '@solidjs/router';
import { createVirtualizer } from '@tanstack/solid-virtual';
import { ArchiveImage, FramedVideoThumb, isVideoUri } from '../components/ArchiveMedia';
import { EmptyState } from '../components/EmptyState';
import { SkeletonGrid, SkeletonList } from '../components/Skeleton';
import { fetchOwnPosts, fetchPosts, fetchWorkingSetPosts, fetchAlbums, type FacebookPost } from '../lib/queries';
import { vmediaUrl, vmediaUrlForArchive } from '../lib/media';
import { openExternal } from '../lib/external';
import { useApp } from '../state/app';
import { viewer, type ViewerItem } from '../state/viewer';
import PostTools from '../components/PostTools';
import PageHeader from '../components/PageHeader';
import Surface from '../components/Surface';
import { DEFAULT_STOP_WORDS, dayKey, nearAnniversary, compileExpression } from '../lib/postDiscovery';
import {type ImageSize, IMAGE_SIZES, IMAGE_SIZE_LABELS, normalizeSize, presentationEdge, userImageCaption} from '../lib/publish';
import CriteriaBuilder from '../components/CriteriaBuilder';
import { emptyGroup, editNode, compileGroup, validateGroup, indexPost, buildKeywords, filterKeywords, bulkSelection, scopedPosts, snapshotChecks, displayedPosts, type Group, type Node, type KeywordCounts } from '../lib/advancedSearch';
import { DATE_UNAVAILABLE, formatArchiveTimestamp } from '../lib/presentation';

function fmtSize(bytes: number | null): string {
  if (bytes == null) return '';
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

function mediaItem(
  uri: string,
  key: string,
  caption?: string,
  timestampMs?: number | null,
): ViewerItem {
  return {
    key,
    kind: isVideoUri(uri) ? 'video' : 'image',
    src: vmediaUrl(uri),
    caption,
    timestampMs: timestampMs ?? undefined,
    sourceRoute: { label: 'Posts', href: '/posts' },
  };
}

function FacebookPosts(collection:{setId?:number}): JSX.Element {
  const app = useApp();
  const [posts] = createResource(
    () => collection.setId!==undefined?{setId:collection.setId}:{archiveId:app.activeArchiveId()},
    (target) => "setId" in target?fetchWorkingSetPosts(target.setId!):target.archiveId!=null?fetchPosts(target.archiveId):Promise.resolve([]),
  );

  const [imageSize,setImageSize]=createSignal<ImageSize>(normalizeSize(localStorage.getItem('demetafy.discovery.imageSize')));
  const [showAllImages,setShowAllImages]=createSignal(localStorage.getItem('demetafy.discovery.allImages')==='true');
  const [showCaptions,setShowCaptions]=createSignal(localStorage.getItem('demetafy.discovery.captions')==='true');
  const [albums]=createResource(()=>showCaptions()&&collection.setId===undefined?app.activeArchiveId():null,id=>fetchAlbums(id??undefined));
  const albumCaptions=createMemo(()=>{const byUri=new Map<string,string>();const conflicts=new Set<string>();if(!showCaptions()||albums.error||albums.loading)return byUri;for(const a of albums()??[])for(const photo of a.photos){const caption=userImageCaption(photo.description,photo.title);if(caption){const old=byUri.get(photo.uri);if(old&&old!==caption)conflicts.add(photo.uri);else byUri.set(photo.uri,caption);}}for(const uri of conflicts)byUri.delete(uri);return byUri;});
  createEffect(()=>{localStorage.setItem('demetafy.discovery.imageSize',imageSize());localStorage.setItem('demetafy.discovery.allImages',String(showAllImages()));localStorage.setItem('demetafy.discovery.captions',String(showCaptions()));});
  const allPosts = () => {
    if (posts.error) throw posts.error;
    return posts() ?? [];
  };

  const [params] = useSearchParams();
  const [query, setQuery] = createSignal(typeof params.q === 'string' ? params.q : '');
  const [month, setMonth] = createSignal('');
  const [year, setYear] = createSignal('');
  const [from, setFrom] = createSignal('');
  const [to, setTo] = createSignal('');
  const [radius, setRadius] = createSignal(-1);
  const [side, setSide] = createSignal(localStorage.getItem('demetafy.discovery.side') ?? 'right');
  const [width, setWidth] = createSignal(Number(localStorage.getItem('demetafy.discovery.width')) || 320);
  const [collapsed, setCollapsed] = createSignal(localStorage.getItem('demetafy.discovery.collapsed') === 'true');
  createEffect(() => { localStorage.setItem('demetafy.discovery.side', side()); localStorage.setItem('demetafy.discovery.width', String(width())); localStorage.setItem('demetafy.discovery.collapsed', String(collapsed())); });
  const [draftGroup,setDraftGroup]=createSignal<Group>(emptyGroup());
  const [applied,setApplied]=createSignal({query:query(),month:'',year:'',from:'',to:'',radius:-1,group:emptyGroup()});
  const [filterEnabled,setFilterEnabled]=createSignal(true);
  const [filterError,setFilterError]=createSignal('');
  const [quick,setQuick]=createSignal('');
  const [quickScope,setQuickScope]=createSignal<'all'|'filtered'>('filtered');
  let criterionId=0;
  const edit=(id:number,fn:(n:Node)=>Node|null)=>setDraftGroup(g=>editNode(g,id,fn));
  const draft=()=>({query:query(),month:month(),year:year(),from:from(),to:to(),radius:radius(),group:draftGroup()});
  const dirty=()=>JSON.stringify(draft())!==JSON.stringify(applied());
  const apply=()=>{try{compileExpression(query());const err=validateGroup(draftGroup());if(err)throw new Error(err);if(from()&&to()&&from()>to())throw new Error('From date must precede To date');setApplied(draft());setFilterEnabled(true);setQuickScope('filtered');setContext(null);setFilterError('');}catch(e){setFilterError(String(e));}};
  const clear=()=>{setQuery('');setMonth('');setYear('');setFrom('');setTo('');setRadius(-1);setDraftGroup(emptyGroup());setQuick('');apply();};
  const expression=createMemo(()=>{try{return compileExpression(applied().query);}catch{return ()=>false;}});
  const advanced=createMemo(()=>compileGroup(applied().group));
  const oldStop=localStorage.getItem('demetafy.discovery.stop');
  const [stop, setStop] = createSignal(oldStop===DEFAULT_STOP_WORDS.join(' ')?'':oldStop??'');
  const [keywordFilter, setKeywordFilter] = createSignal('');
  const [keywordPage,setKeywordPage]=createSignal(0);
  const [keywordEntries,setKeywordEntries]=createSignal<KeywordCounts>([]);
  const [keywordBusy,setKeywordBusy]=createSignal(false);
  const [keywordOpen,setKeywordOpen]=createSignal(false);
  const [ignoreNumbers,setIgnoreNumbers]=createSignal(localStorage.getItem('demetafy.discovery.numbers')!=='false');
  const [ignoreCommon,setIgnoreCommon]=createSignal(localStorage.getItem('demetafy.discovery.common')!=='false');
  const [minCount,setMinCount]=createSignal(Math.max(1,Number(localStorage.getItem('demetafy.discovery.minCount'))||1));
  const [keywordSort,setKeywordSort]=createSignal<'alpha'|'count'>('alpha');
  const [mode, setMode] = createSignal(localStorage.getItem('demetafy.discovery.media') ?? 'auto');
  const [context, setContext] = createSignal<number | null>(null);
  const [selected,setSelected] = createSignal<Set<number>>(new Set());
  const [scope,writeScope]=createSignal<'filtered'|'selected'>('filtered');
  // Checked-only membership is a snapshot; actual checks remain live for exports.
  const [displayedChecks,setDisplayedChecks]=createSignal<ReadonlySet<number>>(new Set());
  const refreshChecked=()=>setDisplayedChecks(snapshotChecks(selected()));
  const setScope=(value:'filtered'|'selected')=>{if(value!==scope()){refreshChecked();writeScope(value);}};
  createEffect(()=>{app.activeArchiveId();setSelected(new Set<number>());setDisplayedChecks(new Set<number>());writeScope('filtered');setContext(null);});
  createEffect(()=>{const q=params.postSearch;if(typeof q==='string'){setQuick(q);setQuickScope(params.postScope==='filtered'?'filtered':'all');setContext(null);}});
  const [visible, setVisible] = createSignal<Set<number>>(new Set());
  const indexed = createMemo(() => allPosts().map(indexPost));
  createEffect(()=>{const rows=indexed();let cancelled=false;setKeywordEntries([]);setKeywordBusy(true);void buildKeywords(rows,()=>cancelled).then(entries=>{if(!cancelled){setKeywordEntries(entries);setKeywordBusy(false);}});onCleanup(()=>{cancelled=true;});});
  const keywords=createMemo(()=>keywordOpen()?filterKeywords(keywordEntries(),{excluded:(ignoreCommon()?DEFAULT_STOP_WORDS.join(' ')+' ':'')+stop(),ignoreNumbers:ignoreNumbers(),minCount:minCount(),search:keywordFilter(),sort:keywordSort()}):[]);
  createEffect(()=>{keywordFilter();stop();ignoreNumbers();ignoreCommon();minCount();keywordSort();setKeywordPage(0);});
  createEffect(()=>{localStorage.setItem('demetafy.discovery.numbers',String(ignoreNumbers()));localStorage.setItem('demetafy.discovery.common',String(ignoreCommon()));localStorage.setItem('demetafy.discovery.minCount',String(minCount()));});
  const addKeyword=(word:string,op:'exact'|'contains'|'starts')=>edit(0,n=>({...n,children:[...(n as Group).children,{id:++criterionId,field:'keyword',op,value:word}]} as Group));
  const matching = createMemo(() => {
    const anchor=context();
    if(anchor!==null){const i=allPosts().findIndex(p=>p.id===anchor);return i<0?[]:allPosts().slice(Math.max(0,i-5),i+6);}
    const a=applied(),useFilters=filterEnabled()&&!(quick()&&quickScope()==='all'),search=quick().trim().normalize('NFKC').toLocaleLowerCase();
    return indexed().filter(p=>(!search||(`${p.post.title} ${p.post.text}`).normalize('NFKC').toLocaleLowerCase().includes(search))&&(!useFilters||(expression()(p.tokens,p.text)&&advanced()(p)&&
      (!a.month||p.date.getMonth()+1===Number(a.month))&&(!a.year||p.date.getFullYear()===Number(a.year))&&(!a.from||dayKey(p.date)>=a.from)&&(!a.to||dayKey(p.date)<=a.to)&&(a.radius<0||nearAnniversary(p.date,new Date(),a.radius))))).map(p=>p.post);
  });
  const captionFor=(m:FacebookPost['media'][number])=>userImageCaption(m.caption,collection.setId===undefined?albumCaptions().get(m.uri):undefined);
  const withCaptions=(p:FacebookPost):FacebookPost=>({...p,media:p.media.map(m=>({...m,caption:captionFor(m)}))});
  // A deliberate search/filter change establishes a new checked-only list.
  createEffect(on(matching,()=>refreshChecked()));
  const postList=createMemo(()=>displayedPosts(matching(),scope(),scope()==='selected'?displayedChecks():new Set<number>()));
  const pendingChecks=createMemo(()=>scope()==='selected'&&matching().some(p=>selected().has(p.id)!==displayedChecks().has(p.id)));
  createEffect(() => { localStorage.setItem('demetafy.discovery.media',mode()); });
  createEffect(() => { localStorage.setItem('demetafy.discovery.stop',stop()); });
  let savedScroll = 0;
  let scrollEl!: HTMLDivElement;
  const observer = new IntersectionObserver(entries => {
    setVisible(old => { const next = new Set(old); for (const e of entries) {
      const id = Number((e.target as HTMLElement).dataset.postId);
      if (e.isIntersecting) next.add(id); else next.delete(id);
    } return next; });
  }, { threshold: 0 });
  onCleanup(() => observer.disconnect());
  function VisibleImages(props: { post: FacebookPost }): JSX.Element {
    const [ready,setReady] = createSignal(false);
    const inView = createMemo(() => visible().has(props.post.id));
    createEffect(() => { if (mode() !== 'auto' || !inView() || ready()) return;
      const timer = setTimeout(() => setReady(true),180); onCleanup(() => clearTimeout(timer)); });
    return <Show when={mode()==='auto'&&ready()}><div class="mt-3 flex flex-wrap items-start gap-2">
      <For each={props.post.media.map((m,i)=>({m,i})).filter(x=>!isVideoUri(x.m.uri) && /\.(jpg|jpeg|png|gif|webp|avif|bmp)$/i.test(x.m.uri)).slice(0,showAllImages()?undefined:4)}>{x =>
        <figure class="min-w-0 max-w-full" style={{width:imageSize()==='xlarge'?'100%':'min(100%, '+presentationEdge[imageSize()]+'px)','container-type':'inline-size'}}>
          <button class="w-full" type="button" aria-label="Open photograph" onClick={() => viewer.open(itemsFor(props.post),x.i)}>
            <ArchiveImage uri={x.m.uri} archiveId={props.post.archiveId} class="block w-auto h-auto max-w-full rounded object-contain" style={{'max-height':'100cqw'}} />
          </button><Show when={showCaptions()&&captionFor(x.m)}><figcaption class="text-xs whitespace-pre-wrap break-words">{captionFor(x.m)}</figcaption></Show></figure>}</For></div></Show>;
  }

  const virtualizer = createVirtualizer({
    get count() { return postList().length; },
    getScrollElement: () => scrollEl,
    getItemKey: (index) => postList()[index]?.id ?? index,
    estimateSize: () => 180,
    overscan: 5,
  });

  // Keep mounted rows keyed by post identity, not virtualizer object identity.
  const virtualRows=createMemo(()=>new Map(virtualizer.getVirtualItems().map(row=>[row.key,row])));
  const virtualKeys=createMemo(()=>[...virtualRows().keys()]);
  let navigated = false;
  createEffect(() => {
    if (navigated || posts.loading || !params.post) return;
    const index = postList().findIndex(p=>p.id===Number(params.post));
    if(index>=0){navigated=true;requestAnimationFrame(()=>virtualizer.scrollToIndex(index,{align:'start'}));}
  });
  const itemsFor = (post: FacebookPost): ViewerItem[] =>
    post.media.map((m, ordinal) =>
      ({ ...mediaItem(
        m.uri,
        `post:${post.id}:${ordinal}`,
        showCaptions()?captionFor(m):undefined,
        m.createdAt ?? post.createdAt,
      ), ...(post.archiveId!==undefined?{src:vmediaUrlForArchive(m.uri,post.archiveId),sourceRoute:{label:"Working Set posts",href:"/posts?workingSet="+collection.setId}}:{}), onDemand: true }),
    );

  return (
    <div class="flex h-full min-h-0" style={{ 'flex-direction': side() === 'left' ? 'row' : 'row-reverse' }}>
      <aside class="shrink-0 overflow-y-auto border border-border p-3" style={{width: collapsed() ? '48px' : `min(${width()}px, 45%)`}}>
        <button class="text-accent" onClick={()=>setCollapsed(!collapsed())}>{collapsed()?'☰':'Hide search'}</button>
        <Show when={!collapsed()}>
        <div class="my-2 flex flex-wrap gap-2"><button onClick={()=>setSide(side()==='left'?'right':'left')}>Move panel</button><button onClick={()=>{setWidth(320);setSide('right');}}>Reset layout</button></div>
        <label class="block text-xs">Panel width <input class="w-full" type="range" min="220" max="600" value={width()} onInput={e=>setWidth(Number(e.currentTarget.value))}/></label>
        <PageHeader
          title={collection.setId===undefined?"Posts":"Working Set #"+collection.setId}
          description={
            posts.loading
              ? 'Loading timeline posts…'
              : `${postList().length.toLocaleString()} timeline posts`
          }
        />
        <Show when={collection.setId!==undefined}><p class="mb-2 text-xs">Combined Facebook timeline. Source-specific media and reviewed pairs; album caption fallback is unavailable in combined view.</p><a href="/working-sets" class="text-accent text-xs">Manage Working Sets</a></Show>
        <div class="mb-3 flex flex-col gap-3 text-sm">
          <textarea class="rounded border border-border bg-surface p-2" rows={3} placeholder="Search words, AND, OR, NOT" value={query()} onInput={e=>setQuery(e.currentTarget.value)} />
          <Show when={filterError()}><p role="alert" class="text-sm text-red-500">{filterError()}</p></Show>
          <select aria-label="Month" value={month()} onChange={e=>setMonth(e.currentTarget.value)}><option value="">All months</option><For each={Array.from({length:12},(_,i)=>i+1)}>{m=><option value={m}>{new Date(2000,m-1,1).toLocaleString(undefined,{month:'long'})}</option>}</For></select>
          <select aria-label="Year" value={year()} onChange={e=>setYear(e.currentTarget.value)}><option value="">All years</option><For each={[...new Set(indexed().map(x=>x.date.getFullYear()))].filter(Number.isFinite).sort((a,b)=>b-a)}>{y=><option value={y}>{y}</option>}</For></select>
          <label>From <input type="date" value={from()} onInput={e=>setFrom(e.currentTarget.value)}/></label>
          <label>To <input type="date" value={to()} onInput={e=>setTo(e.currentTarget.value)}/></label>
          <label>Image size <select value={imageSize()} onChange={e=>setImageSize(e.currentTarget.value as ImageSize)}><For each={IMAGE_SIZES}>{value=><option value={value}>{IMAGE_SIZE_LABELS[value]}</option>}</For></select></label>
          <label><input type="checkbox" checked={showAllImages()} onChange={e=>setShowAllImages(e.currentTarget.checked)}/> Show all images</label>
          <label><input type="checkbox" checked={showCaptions()} onChange={e=>setShowCaptions(e.currentTarget.checked)}/> Show image captions where available</label>
          <Show when={showCaptions()&&albums.loading}><span>Loading album captions…</span></Show>
          <Show when={showCaptions()&&albums.error}><span>Album captions unavailable; indexed captions only.</span></Show>
          <label>Media <select value={mode()} onChange={e=>setMode(e.currentTarget.value)}><option value="auto">Auto images</option><option value="text">Text only</option><option value="manual">On demand</option></select></label>
          <button onClick={()=>setRadius(radius()===0?-1:0)}>On this day {radius()===0?'✓':''}</button>
          <label>Anniversary ± days <input type="number" min="-1" max="30" value={radius()} onChange={e=>setRadius(Math.max(-1,Math.min(30,Number(e.currentTarget.value))))}/></label>
          <button onClick={()=>{const n=postList().length;if(n)virtualizer.scrollToIndex(Math.floor(Math.random()*n),{align:'start'});}}>Random post</button>
          <CriteriaBuilder group={draftGroup()} change={edit} nextId={()=>++criterionId}/>
          <div class="flex gap-2"><button class="btn-brand rounded px-3 py-1 text-accent-ink" onClick={filterEnabled()&&!dirty()?()=>{setFilterEnabled(false);setContext(null);}:apply}>{filterEnabled()&&!dirty()?'All':'Apply'}</button><button onClick={clear}>Clear</button></div>
          <p role="status">{dirty()?'Draft changes not applied':filterEnabled()?'Applied criteria':'All posts (criteria retained)'}</p>
          <Show when={quick()}><p>Search {quickScope()==='all'?'all archive posts':'filtered posts'}: {quick()} <button onClick={()=>setQuick('')}>Remove</button></p></Show>
          <Show when={context()!==null}><button onClick={()=>{setContext(null);requestAnimationFrame(()=>{scrollEl.scrollTop=savedScroll;});}}>Return to search</button></Show>
        </div>
        <details class="mb-3 text-sm" onToggle={e=>setKeywordOpen(e.currentTarget.open)}><summary>Keyword index {keywordBusy()?'(building…)':keywordOpen()?`(${keywords().length.toLocaleString()})`:''}</summary>
          <label class="block"><input type="checkbox" checked={ignoreCommon()} onChange={e=>setIgnoreCommon(e.currentTarget.checked)}/> Ignore common words</label>
          <label class="block"><input type="checkbox" checked={ignoreNumbers()} onChange={e=>setIgnoreNumbers(e.currentTarget.checked)}/> Ignore numbers</label>
          <label>Minimum frequency <input type="number" min="1" value={minCount()} onChange={e=>setMinCount(Math.max(1,Number(e.currentTarget.value)||1))}/></label>
          <label class="block">Custom exclusions <textarea class="w-full border border-border" value={stop()} onChange={e=>setStop(e.currentTarget.value)}/></label>
          <button onClick={()=>{setStop('');setIgnoreCommon(true);setIgnoreNumbers(true);setMinCount(1);}}>Reset exclusions</button>
          <input class="w-full border border-border" placeholder="Find keyword" value={keywordFilter()} onInput={e=>setKeywordFilter(e.currentTarget.value)}/>
          <select value={keywordSort()} onChange={e=>setKeywordSort(e.currentTarget.value as 'alpha'|'count')}><option value="alpha">A–Z</option><option value="count">Most frequent</option></select>
          <Show when={keywordOpen()}><div class="max-h-64 overflow-auto"><For each={keywords().slice(keywordPage()*50,keywordPage()*50+50)}>{([word,n])=><div class="flex flex-wrap gap-2 items-center border-b border-border py-1"><span class="grow">{word} ({n})</span><button onClick={()=>addKeyword(word,'exact')}>Exact</button><button onClick={()=>addKeyword(word,'contains')}>LIKE</button><button onClick={()=>addKeyword(word,'starts')}>Starts</button><button onClick={()=>setStop(old=>old+' '+word)}>Exclude</button></div>}</For></div><div class="flex gap-2"><button disabled={keywordPage()===0} onClick={()=>setKeywordPage(p=>p-1)}>Previous</button><span>Page {keywordPage()+1} / {Math.max(1,Math.ceil(keywords().length/50))}</span><button disabled={(keywordPage()+1)*50>=keywords().length} onClick={()=>setKeywordPage(p=>p+1)}>Next</button></div></Show>
        </details>
        </Show>
      </aside>
      <div class="flex min-w-0 flex-1 flex-col"><Show when={!posts.loading}><Show when={collection.setId!==undefined?-1:app.activeArchiveId()} keyed>{id=> <PostTools posts={matching()} selected={selected()} scope={scope()} setScope={setScope} archiveId={id} imageSize={imageSize()} captions={showCaptions()} resolvePost={withCaptions}/>}</Show></Show><div class="px-4 py-2 text-sm flex flex-wrap gap-3 items-center"><span>{matching().length.toLocaleString()} matching · {scopedPosts(matching(),selected(),'selected').length} checked · {postList().length} displayed</span><For each={['all','reverse','clear'] as const}>{action=><button onClick={()=>setSelected(old=>bulkSelection(old,postList().map(p=>p.id),action))}>{action.toUpperCase()}</button>}</For><label>Scope <select value={scope()} onChange={e=>setScope(e.currentTarget.value as 'filtered'|'selected')}><option value="filtered">All matching posts</option><option value="selected">Checked matching posts</option></select></label><Show when={scope()==='selected'}><button class="text-accent" onClick={refreshChecked}>Refresh checked list</button><span role="status">Refresh when ready; exports use current checks. <span class="inline-block w-20">{pendingChecks()?"Pending":""}</span></span></Show></div>
      <div ref={scrollEl} class="min-h-0 flex-1 overflow-y-auto px-4">
        <Show when={!posts.loading} fallback={<SkeletonList rows={5} rowClass="h-40" />}>
          <Show
            when={postList().length > 0}
            fallback={
              <EmptyState
                icon="posts"
                title="No timeline posts"
                hint="Your Facebook timeline posts will appear here."
              />
            }
          >
            <div style={{ height: `${virtualizer.getTotalSize()}px`, position: 'relative', width: '100%' }}>
              <For each={virtualKeys()}>
                {(key) => {
                  const row=()=>virtualRows().get(key);
                  return <Show when={postList()[row()?.index??-1]} keyed>
                    {(post) => (
                    <div data-index={row()?.index} data-post-id={post.id}
                      ref={(el) => { observer.observe(el); onCleanup(()=>{observer.unobserve(el);setVisible(old=>{const next=new Set(old);next.delete(post.id);return next;});}); requestAnimationFrame(() => { if (el.isConnected) virtualizer.measureElement(el); }); }}
                      style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${row()?.start??0}px)` }}
                      class="pb-4">
                    <Surface as="div" class="!p-4">
                      <div class="mb-3 text-xs text-muted">
                        <label class="mr-3"><input type="checkbox" checked={selected().has(post.id)} onChange={e=>{const checked=e.currentTarget.checked;setSelected(old=>{const next=new Set(old);if(checked)next.add(post.id);else next.delete(post.id);return next;});}}/> Select</label>{formatArchiveTimestamp(post.createdAt, { explainMissing: true })}<Show when={post.archiveId!==undefined}> · Source #{post.archiveId}<Show when={post.mergedPostId}> · Combined with post #{post.mergedPostId} (source #{post.mergedArchiveId})</Show></Show>
                      </div>
                      <Show when={post.title}>
                        <h2 class="mb-2 text-sm font-medium text-ink">{post.title}</h2>
                      </Show>
                      <Show when={post.text}>
                        <p class="whitespace-pre-wrap text-sm leading-6 text-ink">{post.text}</p>
                      </Show>
                      <Show when={post.links.length > 0}>
                        <div class="mt-3 space-y-1">
                          <For each={post.links}>
                            {(link) => (
                              <a
                                class="block cursor-pointer truncate text-sm text-accent hover:underline"
                                href={link}
                                onClick={(e) => {
                                  e.preventDefault();
                                  openExternal(link);
                                }}
                              >
                                {link}
                              </a>
                            )}
                          </For>
                        </div>
                      </Show>
                      <button class="mt-2 text-xs text-accent" onClick={()=>{if(context()===null)savedScroll=scrollEl.scrollTop;setContext(post.id);virtualizer.scrollToIndex(0);}}>Explore surrounding posts</button>
                      <Show when={post.media.length > 0 && mode() !== 'text'}>
                        <VisibleImages post={post}/>
                        <div class="mt-4 flex flex-wrap items-center gap-2">
                          <button type="button"
                            class="rounded-lg border border-border px-3 py-2 text-sm text-accent hover:bg-surface-2"
                            onClick={() => viewer.open(itemsFor(post), 0)}>
                            View media ({post.media.length})
                          </button>
                          <span class="text-xs text-muted">Videos open on request.</span>
                        </div>
                      </Show>
                    </Surface>
                    </div>
                    )}
                  </Show>;
                }}
              </For>
            </div>
          </Show>
        </Show>
      </div></div>
    </div>
  );
}

function InstagramPosts(): JSX.Element {
  const app = useApp();
  const [posts] = createResource(
    () => app.activeArchiveId(),
    (id) => fetchOwnPosts(id ?? undefined),
  );

  const postList = () => {
    if (posts.error) throw posts.error;
    return posts() ?? [];
  };

  const viewerItems = createMemo<ViewerItem[]>(() =>
    postList().map((p, ordinal) => mediaItem(p.uri, `post:${p.mediaId}:${ordinal}`)),
  );

  return (
    <div class="flex h-full flex-col">
      <div class="shrink-0 px-8 pt-5">
        <PageHeader
          title="Posts"
          description={
            posts.loading
              ? 'Loading recovered media…'
              : `${postList().length.toLocaleString()} recovered media files`
          }
        />
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto px-8 py-5">
        <Surface as="div" class="mb-6 border-dashed !p-4 text-sm leading-6 text-muted">
          Meta's 2026-05 “Download Your Information” export omits the posts index, so these media
          files were recovered directly from the archive — without captions, timestamps, or
          engagement counts.
        </Surface>

        <Show when={!posts.loading} fallback={<SkeletonGrid />}>
          <Show
            when={postList().length > 0}
            fallback={
              <EmptyState
                icon="posts"
                title="No post media found"
                hint="Recovered media from your Instagram posts will appear here."
              />
            }
          >
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              <For each={postList()}>
                {(p, i) => (
                  <button
                    type="button"
                    onClick={() => viewer.open(viewerItems(), i())}
                    class="block overflow-hidden rounded-xl border border-border bg-surface text-left transition-opacity hover:opacity-90"
                  >
                    <div class="relative aspect-square bg-surface-2">
                      <Show
                        when={isVideoUri(p.uri)}
                        fallback={<ArchiveImage uri={p.uri} class="h-full w-full object-cover" />}
                      >
                        <FramedVideoThumb src={vmediaUrl(p.uri)} class="absolute inset-0" />
                      </Show>
                    </div>
                    <div class="p-2">
                      <p class="text-xs font-medium text-ink">
                        Recovered {isVideoUri(p.uri) ? 'video' : 'image'}
                      </p>
                      <p class="text-xs text-muted">
                        {DATE_UNAVAILABLE}
                        <Show when={p.sizeBytes != null}> · {fmtSize(p.sizeBytes)}</Show>
                      </p>
                    </div>
                  </button>
                )}
              </For>
            </div>
          </Show>
        </Show>
      </div>
    </div>
  );
}

export default function Posts(): JSX.Element {
  const app = useApp();
  const [params]=useSearchParams();
  const setId=()=>typeof params.workingSet==='string'&&/^\d+$/.test(params.workingSet)&&Number.isSafeInteger(Number(params.workingSet))?Number(params.workingSet):undefined;
  return <Show when={setId()} keyed fallback={<Show when={app.activeService()==='facebook'} fallback={<InstagramPosts/>}><FacebookPosts/></Show>}>{id=><FacebookPosts setId={id}/>}</Show>;

}
