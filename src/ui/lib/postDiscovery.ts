import type { FacebookPost } from './queries';

export const DEFAULT_STOP_WORDS = 'a an the and or but of to in on at for from by with as is are was were be been being it its this that these those i me my we our you your he she they them their not have has had do did so if then than into about over under up down out'.split(' ');
export function words(text: string): string[] {
  return text.normalize('NFKC').toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}
export function postWords(post: FacebookPost): string[] {
  return words(`${post.title ?? ''} ${post.text ?? ''}`);
}
export function keywordCounts(posts: FacebookPost[], exclusions: string[]): [string, number][] {
  const stop = new Set(exclusions.flatMap(words));
  const counts = new Map<string, number>();
  for (const post of posts) for (const word of new Set(postWords(post))) {
    if (word.length < 2 || stop.has(word) || /^\d+$/.test(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts].sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0]));
}
export function postDate(timestamp: number): Date {
  return new Date(Math.abs(timestamp) < 10_000_000_000 ? timestamp * 1000 : timestamp);
}
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
export function nearAnniversary(d: Date, today: Date, radius: number): boolean {
  // Leap-year calendar preserves February 29 and wraps across New Year.
  const ordinal = (x: Date) => Date.UTC(2000,x.getMonth(),x.getDate()) / 86400000;
  const distance = Math.abs(ordinal(d)-ordinal(today));
  return Math.min(distance,366-distance) <= radius;
}
