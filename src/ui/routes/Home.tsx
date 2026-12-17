import SourceIntegrity from '../components/SourceIntegrity';
import { For, Show, type JSX } from 'solid-js';
import { A } from '@solidjs/router';
import { useApp } from '../state/app';
import { ArchiveCompletion } from '../components/ArchiveCompletion';
import { ArchiveImage } from '../components/ArchiveMedia';
import PageHeader from '../components/PageHeader';
import Surface from '../components/Surface';
import { formatArchiveTimestamp } from '../lib/presentation';

interface StatCard {
  label: string;
  value: number;
  sub: string;
  /** Optional: a tile with no route renders as static (currently every tile links). */
  href?: string;
}

function CardInner(props: { card: StatCard }): JSX.Element {
  return (
    <>
      <div class="text-3xl font-semibold tabular-nums">{props.card.value.toLocaleString()}</div>
      <div class="mt-1 text-sm font-medium text-ink">{props.card.label}</div>
      <div class="text-xs text-muted">{props.card.sub}</div>
    </>
  );
}

function StatTile(props: { card: StatCard }): JSX.Element {
  const base = 'rounded-xl border border-border bg-surface p-5';
  return (
    <Show
      when={props.card.href}
      fallback={
        <div class={base}>
          <CardInner card={props.card} />
        </div>
      }
    >
      {(href) => (
        <A href={href()} class={`${base} transition-colors hover:border-accent`}>
          <CardInner card={props.card} />
        </A>
      )}
    </Show>
  );
}

export default function Home(): JSX.Element {
  const app = useApp();

  const cards = (): StatCard[] => {
    const o = app.overview();
    if (!o) return [];
    if (app.activeService() === 'facebook') {
      return [
        { label: 'Posts', value: o.posts, sub: 'timeline', href: '/posts' },
        { label: 'Albums', value: o.albums, sub: 'photos', href: '/albums' },
        { label: 'Messages', value: o.messages, sub: `${o.threads} threads`, href: '/dms' },
      ];
    }
    return [
      { label: 'Saved', value: o.savedItems, sub: `${o.collections} collections`, href: '/saved' },
      { label: 'Messages', value: o.messages, sub: `${o.threads} threads`, href: '/dms' },
      { label: 'Stories', value: o.stories, sub: 'archived', href: '/stories' },
      { label: 'Reposts', value: o.reposts, sub: 'shared', href: '/reposts' },
      { label: 'Posts', value: o.ownPosts, sub: 'your media', href: '/posts' },
    ];
  };

  return (
    <div class="mx-auto max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
      <PageHeader
        title="Your archive"
        description={`Processed locally for offline browsing${app.profile()?.display_name ? ` · ${app.profile()!.display_name}` : ''}. Downloads and Instagram avatar fetching use the network only when you choose them.`}
        actions={
          <Show when={app.profile()}>
            {(prof) => (
              <div class="size-12 shrink-0 overflow-hidden rounded-full border border-border bg-surface-2">
                <Show
                  when={prof().profile_photo_uri}
                  fallback={
                    <div class="flex h-full w-full items-center justify-center text-lg text-muted">
                      {prof().display_name.charAt(0).toUpperCase() || '?'}
                    </div>
                  }
                >
                  <ArchiveImage
                    uri={prof().profile_photo_uri!}
                    class="h-full w-full object-cover"
                  />
                </Show>
              </div>
            )}
          </Show>
        }
      />

      <div class="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <For each={cards()}>{(c) => <StatTile card={c} />}</For>
      </div>

      <Surface class="mt-8 !p-5" title="Working Sets">
        <p class="mb-3 text-sm text-muted">Manage named collections or add another Facebook or Instagram export.</p>
        <A href="/working-sets" class="text-accent underline">Open Working Sets</A>
      </Surface>

      <Show when={app.activeArchive()}>
        {/* "Complete my archive" fetches the link-only content yt-dlp must download:
            Instagram saved + DM shares, Facebook DM-shared reels/videos. FB post and
            album media is already offline in-zip, so the card scopes to conversations. */}
        <div class="mt-8">
          <ArchiveCompletion
            archiveId={app.activeArchiveId() ?? undefined}
            service={app.activeService() ?? undefined}
          />
        </div>
        <SourceIntegrity />
        <Surface class="mt-6 !p-5" title="Imported archive">
          <dl class="mt-3 grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
            <dt class="text-muted">Service</dt>
            <dd class="capitalize">{app.activeArchive()!.service}</dd>
            <dt class="text-muted">Imported</dt>
            <dd>{formatArchiveTimestamp(app.activeArchive()!.ingestedAt)}</dd>
          </dl>
        </Surface>
      </Show>
    </div>
  );
}
