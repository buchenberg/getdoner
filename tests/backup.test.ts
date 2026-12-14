import { describe, expect, it } from 'vitest';
import { emptyData, SCHEMA_VERSION } from '../src/domain/types';
import * as m from '../src/domain/model';
import {
  exportData,
  mergeImport,
  parseImport,
  replaceImport,
} from '../src/domain/backup';

function populated() {
  const base = m.capture(emptyData(), { title: 'Existing item' });
  return m.moveToList(base.data, base.item.id, 'next', { context: '@home' });
}

describe('export', () => {
  it('produces formatted JSON with the current schema version', () => {
    const text = exportData(populated());
    expect(text).toContain('\n  ');
    const parsed = JSON.parse(text);
    expect(parsed.version).toBe(SCHEMA_VERSION);
    expect(parsed.items).toHaveLength(1);
  });
});

describe('parseImport validation', () => {
  it('rejects invalid JSON', () => {
    const r = parseImport('{oops');
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/not valid JSON/i);
  });

  it('rejects structurally invalid backups', () => {
    expect(parseImport('{"items": "nope"}').ok).toBe(false);
    expect(
      parseImport(JSON.stringify({ version: 1, items: [{ id: '1', title: 'x', list: 'bad', kind: 'action', status: 'open' }] })).ok,
    ).toBe(false);
  });

  it('accepts a valid export round trip', () => {
    const r = parseImport(exportData(populated()));
    expect(r.ok).toBe(true);
    expect(r.data!.items[0].title).toBe('Existing item');
  });
});

describe('mergeImport', () => {
  it('adds unknown items and keeps existing-only items', () => {
    const existing = populated();
    const incomingItem = {
      id: 'new-1',
      kind: 'action' as const,
      title: 'Imported',
      notes: '',
      list: 'inbox' as const,
      status: 'open' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const incoming = { version: SCHEMA_VERSION, items: [incomingItem] };
    const result = mergeImport(existing, incoming);
    expect(result.added).toBe(1);
    expect(result.updated).toBe(0);
    expect(result.data.items).toHaveLength(2);
  });

  it('lets the newer updatedAt win on id collision', () => {
    const existing = populated();
    const oldItem = existing.items[0];
    const newer = {
      ...oldItem,
      title: 'Renamed by import',
      updatedAt: new Date(Date.now() + 10_000).toISOString(),
    };
    const result = mergeImport(existing, { version: SCHEMA_VERSION, items: [newer] });
    expect(result.updated).toBe(1);
    expect(result.data.items[0].title).toBe('Renamed by import');
  });

  it('keeps the local version when the imported one is older', () => {
    const existing = populated();
    const oldItem = existing.items[0];
    const older = {
      ...oldItem,
      title: 'Stale import title',
      updatedAt: new Date(Date.parse(oldItem.updatedAt) - 10_000).toISOString(),
    };
    const result = mergeImport(existing, { version: SCHEMA_VERSION, items: [older] });
    expect(result.updated).toBe(0);
    expect(result.data.items[0].title).toBe('Existing item');
  });
});

describe('replaceImport', () => {
  it('replaces all current data with the imported set', () => {
    const existing = populated();
    const incoming = {
      version: SCHEMA_VERSION,
      items: [
        {
          id: 'only-1',
          kind: 'action' as const,
          title: 'Only imported item',
          notes: '',
          list: 'someday' as const,
          status: 'open' as const,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    };
    const result = replaceImport(existing, incoming);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe('Only imported item');
    expect(result.version).toBe(SCHEMA_VERSION);
  });
});
