import { describe, expect, it } from 'vitest';
import type { FacebookPost } from './queries';
import { compileExpression, words, keywordCounts, postDate, dayKey, nearAnniversary } from './postDiscovery';

const post = (id: number, text: string, title = ''): FacebookPost => ({
  id, text, title, createdAt: 0, media: [], links: [],
});
const matches = (expression: string, text: string) => {
  const tokens = words(text);
  return compileExpression(expression)(new Set(tokens), tokens.join(' '));
};

describe('discovery preview regression', () => {
  it('normalises case, punctuation and Unicode compatibility', () => {
    expect(words('ＣＹＣＬＩＮＧ, Café!')).toEqual(['cycling', 'café']);
  });
  it('counts a term once per post and excludes stop words, digits and one-letter tokens', () => {
    expect(keywordCounts([post(1,'ride ride the 123 x','Bike'),post(2,'ride trail')], ['the']))
      .toEqual([['ride',2],['bike',1],['trail',1]]);
  });
  it('allows an empty expression', () => expect(matches('', 'ride')).toBe(true));
  it('preserves implicit AND', () => {
    expect(matches('ride trail', 'trail ride')).toBe(true);
    expect(matches('ride trail', 'ride')).toBe(false);
  });
  it('does not match a substring', () => expect(matches('ride', 'rider')).toBe(false));
  it('supports OR', () => expect(matches('ride OR walk', 'walk')).toBe(true));
  it('gives AND precedence over OR', () => {
    expect(matches('ride OR walk AND trail', 'ride')).toBe(true);
    expect(matches('ride OR walk AND trail', 'walk')).toBe(false);
  });
  it('supports grouped expressions', () => {
    expect(matches('(ride OR walk) AND trail', 'ride')).toBe(false);
    expect(matches('(ride OR walk) AND trail', 'walk trail')).toBe(true);
  });
  it('supports NOT', () => {
    expect(matches('ride AND NOT road', 'ride trail')).toBe(true);
    expect(matches('ride AND NOT road', 'ride road')).toBe(false);
  });
  it('matches quoted contiguous phrases', () => {
    expect(matches('"bike trail"', 'a bike trail nearby')).toBe(true);
    expect(matches('"bike trail"', 'bike on a trail')).toBe(false);
  });
  it.each(['"ride', '(ride', 'ride OR', 'AND ride', 'ride )'])('rejects invalid expression %s', (value) => {
    expect(() => compileExpression(value)).toThrow();
  });
  it('bounds expression length', () => expect(() => compileExpression('ride '.repeat(201))).toThrow());
  it('accepts epoch seconds and milliseconds consistently', () => {
    expect(postDate(1700000000).getTime()).toBe(postDate(1700000000000).getTime());
  });
  it('formats a local calendar day', () => expect(dayKey(new Date(2026, 0, 2))).toBe('2026-01-02'));
  it('wraps anniversaries across the new year', () => {
    expect(nearAnniversary(new Date(2024,11,31), new Date(2026,0,1),1)).toBe(true);
    expect(nearAnniversary(new Date(2024,11,29), new Date(2026,0,1),1)).toBe(false);
  });
  it('preserves leap-day anniversaries', () => {
    expect(nearAnniversary(new Date(2024,1,29),new Date(2026,1,28),1)).toBe(true);
  });
});
