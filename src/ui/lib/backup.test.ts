import { describe, expect, it } from 'vitest';
import { snapshotSettings, BACKUP_KEYS } from './backup';

describe('backup settings export', () => {
  it('copies all supported settings including cookie path but never cookie contents or other storage', () => {
    const values = new Map<string, string>(BACKUP_KEYS.map(key => [key, 'synthetic']));
    values.set('cookie-contents', 'not exported');
    const result = snapshotSettings({ getItem: key => values.get(key) ?? null });
    expect(Object.keys(result)).toEqual([...BACKUP_KEYS]);
    expect(result['demetafy-cookies-path']).toBe('synthetic');
    expect(result).not.toHaveProperty('cookie-contents');
  });
  it('does not create settings for absent values', () => {
    expect(snapshotSettings({ getItem: () => null })).toEqual({});
  });
});
