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

import { applyBackupSettings } from './backup';
it('restores only known keys, removes absent settings and leaves avatar network access off',()=>{
  const data=new Map([['other','keep'],['demetafy-autoplay','1'],['demetafy-fetch-avatars','1']]);
  applyBackupSettings({'demetafy-theme':'dark','demetafy-fetch-avatars':'1','unknown':'ignored'},{setItem:(k,v)=>{data.set(k,v);},removeItem:k=>{data.delete(k);}});
  expect(data.get('other')).toBe('keep');expect(data.get('demetafy-theme')).toBe('dark');expect(data.has('unknown')).toBe(false);expect(data.has('demetafy-autoplay')).toBe(false);expect(data.has('demetafy-fetch-avatars')).toBe(false);
});
