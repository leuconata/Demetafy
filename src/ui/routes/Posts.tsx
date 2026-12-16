import { createMemo, createResource, createSignal, createEffect, onCleanup, For, Show, type JSX } from 'solid-js';
import { useSearchParams } from '@solidjs/router';
import { createVirtualizer } from '@tanstack/solid-virtual';
import { ArchiveImage, FramedVideoThumb, isVideoUri } from '../components/ArchiveMedia';
import { EmptyState } from '../components/EmptyState';
import { SkeletonGrid, SkeletonList } from '../components/Skeleton';
import { fetchOwnPosts, fetchPosts, type FacebookPost } from '../lib/queries';
import { vmediaUrl } from '../lib/media';
import { openExternal } from '../lib/external';
import { useApp } from '../state/app';
import { viewer, type ViewerItem } from '../state/viewer';
import PageHeader from '../components/PageHeader';
import Surface from '../components/Surface';
import { DEFAULT_STOP_WORDS, words, postWords, keywordCounts, postDate, dayKey, nearAnniversary } from '../lib/postDiscovery';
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

function FacebookPosts(): JSX.Element {
  const app = useApp();
  const [posts] = createResource(
    () => app.activeArchiveId(),
    (id) => fetchPosts(id ?? undefined),
  );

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
  const [selectedWords, setSelectedWords] = createSignal<string[]>([]);
  const [stop, setStop] = createSignal(localStorage.getItem('demetafy.discovery.stop') ?? DEFAULT_STOP_WORDS.join(' '));
  const [keywordFilter, setKeywordFilter] = createSignal('');
  const [mode, setMode] = createSignal(localStorage.getItem('demetafy.discovery.media') ?? 'auto');
  const [context, setContext] = createSignal<number | null>(null);
  const [visible, setVisible] = createSignal<Set<number>>(new Set());
  const indexed = createMemo(() => allPosts().map(post => ({ post, tokens: new Set(postWords(post)), date: postDate(post.createdAt) })));
  const keywords = createMemo(() => keywordCounts(allPosts(), words(stop())));
  const postList = createMemo(() => {
    const anchor = context();
    if (anchor !== null) {
      const i = allPosts().findIndex(p => p.id === anchor);
      return i < 0 ? [] : allPosts().slice(Math.max(0,i-5),i+6);
    }
    const terms = [...words(query()), ...selectedWords()];
    return indexed().filter(({tokens,date}) => terms.every(t => tokens.has(t)) &&
      (!month() || date.getMonth()+1 === Number(month())) && (!year() || date.getFullYear() === Number(year())) &&
      (!from() || dayKey(date) >= from()) && (!to() || dayKey(date) <= to()) &&
      (radius() < 0 || nearAnniversary(date,new Date(),radius()))).map(x => x.post);
  });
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
    createEffect(() => { setReady(false); if (mode() !== 'auto' || !inView()) return;
      const timer = setTimeout(() => setReady(true),180); onCleanup(() => clearTimeout(timer)); });
    return <Show when={ready()}><div class="mt-3 flex flex-wrap gap-2">
      <For each={props.post.media.map((m,i)=>({m,i})).filter(x=>!isVideoUri(x.m.uri) && /\.(jpg|jpeg|png|gif|webp|avif|bmp)$/i.test(x.m.uri)).slice(0,4)}>{x =>
        <button type="button" aria-label="Open photograph" onClick={() => viewer.open(itemsFor(props.post),x.i)}>
          <ArchiveImage uri={x.m.uri} class="h-28 w-28 rounded object-cover" />
        </button>}</For></div></Show>;
  }

  const virtualizer = createVirtualizer({
    get count() { return postList().length; },
    getScrollElement: () => scrollEl,
    getItemKey: (index) => postList()[index]?.id ?? index,
    estimateSize: () => 180,
    overscan: 5,
  });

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
        post.text || post.title,
        m.createdAt ?? post.createdAt,
      ), onDemand: true }),
    );

  return (
    <div class="flex h-full flex-col">
      <div class="shrink-0 px-8 pt-5">
        <PageHeader
          title="Posts"
          description={
            posts.loading
              ? 'Loading timeline posts…'
              : `${postList().length.toLocaleString()} timeline posts`
          }
        />
        <div class="mb-3 flex flex-wrap gap-2 text-sm">
          <input class="rounded border border-border bg-surface p-2" placeholder="Search post words" value={query()} onInput={e=>setQuery(e.currentTarget.value)} />
          <select aria-label="Month" value={month()} onChange={e=>setMonth(e.currentTarget.value)}><option value="">All months</option><For each={Array.from({length:12},(_,i)=>i+1)}>{m=><option value={m}>{new Date(2000,m-1,1).toLocaleString(undefined,{month:'long'})}</option>}</For></select>
          <select aria-label="Year" value={year()} onChange={e=>setYear(e.currentTarget.value)}><option value="">All years</option><For each={[...new Set(indexed().map(x=>x.date.getFullYear()))].filter(Number.isFinite).sort((a,b)=>b-a)}>{y=><option value={y}>{y}</option>}</For></select>
          <label>From <input type="date" value={from()} onInput={e=>setFrom(e.currentTarget.value)}/></label>
          <label>To <input type="date" value={to()} onInput={e=>setTo(e.currentTarget.value)}/></label>
          <label>Media <select value={mode()} onChange={e=>setMode(e.currentTarget.value)}><option value="auto">Auto images</option><option value="text">Text only</option><option value="manual">On demand</option></select></label>
          <button onClick={()=>setRadius(radius()===0?-1:0)}>On this day {radius()===0?'✓':''}</button>
          <label>Anniversary ± days <input type="number" min="-1" max="30" value={radius()} onChange={e=>setRadius(Math.max(-1,Math.min(30,Number(e.currentTarget.value))))}/></label>
          <button onClick={()=>{const n=postList().length;if(n)virtualizer.scrollToIndex(Math.floor(Math.random()*n),{align:'start'});}}>Random post</button>
          <button onClick={()=>{setQuery('');setMonth('');setYear('');setFrom('');setTo('');setRadius(-1);setSelectedWords([]);setContext(null);}}>Clear filters</button>
          <Show when={context()!==null}><button onClick={()=>{setContext(null);requestAnimationFrame(()=>{scrollEl.scrollTop=savedScroll;});}}>Return to search</button></Show>
        </div>
        <details class="mb-3 text-sm"><summary>Keyword index ({keywords().length})</summary>
          <label>Excluded words <input class="border border-border" value={stop()} onChange={e=>setStop(e.currentTarget.value)}/></label>
          <input placeholder="Find keyword" value={keywordFilter()} onInput={e=>setKeywordFilter(e.currentTarget.value)}/>
          <div class="max-h-32 overflow-auto flex flex-wrap gap-2"><For each={keywords().filter(([w])=>w.includes(keywordFilter().toLocaleLowerCase())).slice(0,200)}>{([w,n])=><button aria-pressed={selectedWords().includes(w)} class="border border-border rounded px-2" onClick={()=>setSelectedWords(old=>old.includes(w)?old.filter(x=>x!==w):[...old,w])}>{w} ({n}) {selectedWords().includes(w)?'✓':''}</button>}</For></div>
          <p>Selected: {selectedWords().join(', ') || 'none'} · First 200 matching keywords shown</p>
        </details>
      </div>

      <div ref={scrollEl} class="min-h-0 flex-1 overflow-y-auto px-8">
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
              <For each={virtualizer.getVirtualItems()}>
                {(row) => (
                  <Show when={postList()[row.index]} keyed>
                    {(post) => (
                    <div data-index={row.index} data-post-id={post.id}
                      ref={(el) => { observer.observe(el); onCleanup(()=>{observer.unobserve(el);setVisible(old=>{const next=new Set(old);next.delete(post.id);return next;});}); queueMicrotask(() => { if (el.isConnected) virtualizer.measureElement(el); }); }}
                      style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${row.start}px)` }}
                      class="pb-4">
                    <Surface as="div" class="!p-4">
                      <div class="mb-3 text-xs text-muted">
                        {formatArchiveTimestamp(post.createdAt, { explainMissing: true })}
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
                  </Show>
                )}
              </For>
            </div>
          </Show>
        </Show>
      </div>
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
  return (
    <Show when={app.activeService() === 'facebook'} fallback={<InstagramPosts />}>
      <FacebookPosts />
    </Show>
  );
}
