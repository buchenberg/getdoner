import { describe, expect, it } from 'vitest';
import { emptyData, SCHEMA_VERSION, type Item } from '../src/domain/types';
import * as m from '../src/domain/model';
import {
  LocalStorageRepository,
  MemoryStorage,
  migrate,
  validateData,
  validateItem,
} from '../src/domain/storage';
import { GtdStore } from '../src/domain/store';

function sampleItem(overrides: Partial<Item> = {}): Item {
  const ts = new Date().toISOString();
  return {
    id: 'a-1',
    kind: 'action',
    title: 'Sample',
    notes: '',
    list: 'inbox',
    status: 'open',
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe('validation', () => {
  it('accepts well-formed data', () => {
    const result = validateData({
      version: 1,
      items: [sampleItem()],
    });
    expect(result.ok).toBe(true);
  });

  it('rejects non-objects and missing item arrays', () => {
    expect(validateData(null).ok).toBe(false);
    expect(validateData('nope').ok).toBe(false);
    expect(validateData({ version: 1 }).ok).toBe(false);
  });

  it('rejects items with bad list, kind, or status', () => {
    expect(validateItem({ ...sampleItem(), list: 'bogus' }).ok).toBe(false);
    expect(validateItem({ ...sampleItem(), kind: 'epic' }).ok).toBe(false);
    expect(validateItem({ ...sampleItem(), status: 'paused' }).ok).toBe(false);
    expect(validateItem({ id: 'x' }).ok).toBe(false);
  });

  it('fills safe defaults for missing optional fields on partially corrupted records', () => {
    const r = validateItem({
      id: 'p1',
      title: 'Partial',
      list: 'next',
      kind: 'action',
      status: 'open',
      followUpDate: 'not-a-date',
    });
    expect(r.ok).toBe(true);
    expect(r.item!.notes).toBe('');
    expect(r.item!.followUpDate).toBeUndefined();
    expect(r.item!.createdAt).toBeDefined();
  });
});

describe('migrations', () => {
  it('migrates pre-versioned v0 data to the current schema version', () => {
    const v0 = { version: 0, items: [sampleItem()] };
    const result = validateData(v0);
    const migrated = migrate(result.data!);
    expect(migrated.version).toBe(SCHEMA_VERSION);
  });
});

describe('repository round trips', () => {
  it('loads empty data when nothing is stored', () => {
    const repo = new LocalStorageRepository(new MemoryStorage());
    const { data, issue } = repo.load();
    expect(data.items).toHaveLength(0);
    expect(issue).toBeNull();
  });

  it('round-trips data through save and load', () => {
    const adapter = new MemoryStorage();
    const repo = new LocalStorageRepository(adapter);
    const base = m.capture(emptyData(), { title: 'Persists' });
    const data = m.moveToList(base.data, base.item.id, 'next', { context: '@home' });
    repo.save(data);
    const loaded = repo.load();
    expect(loaded.issue).toBeNull();
    expect(loaded.data.items).toHaveLength(1);
    expect(loaded.data.items[0].context).toBe('@home');
  });

  it('starts empty and reports an issue on malformed stored JSON', () => {
    const adapter = new MemoryStorage();
    adapter.setItem('getdoner.data', '{not json');
    const repo = new LocalStorageRepository(adapter);
    const { data, issue } = repo.load();
    expect(data.items).toHaveLength(0);
    expect(issue).toMatch(/malformed/i);
  });

  it('starts empty and reports an issue on structurally invalid data', () => {
    const adapter = new MemoryStorage();
    adapter.setItem('getdoner.data', JSON.stringify({ version: 1, items: [{ title: 'no id' }] }));
    const repo = new LocalStorageRepository(adapter);
    const { data, issue } = repo.load();
    expect(data.items).toHaveLength(0);
    expect(issue).toMatch(/invalid/i);
  });
});

describe('GtdStore persistence behavior', () => {
  it('persists every update immediately and notifies subscribers', () => {
    const adapter = new MemoryStorage();
    const repo = new LocalStorageRepository(adapter);
    const store = new GtdStore(repo);
    let notified = 0;
    store.subscribe(() => notified++);
    store.update((d) => m.capture(d, { title: 'Item' }).data);
    expect(notified).toBe(1);
    expect(store.getSnapshot().data.items).toHaveLength(1);
    expect(repo.load().data.items).toHaveLength(1);
  });

  it('surfaces quota failures as saveError without losing the in-memory state', () => {
    const adapter = new MemoryStorage();
    const repo = new LocalStorageRepository(adapter);
    const original = adapter.setItem.bind(adapter);
    adapter.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    const store = new GtdStore(repo);
    store.update((d) => m.capture(d, { title: 'Item' }).data);
    expect(store.getSnapshot().saveError).toMatch(/QuotaExceededError/);
    expect(store.getSnapshot().data.items).toHaveLength(1);
    adapter.setItem = original;
    store.clearSaveError();
    expect(store.getSnapshot().saveError).toBeNull();
  });
});
