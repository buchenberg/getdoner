import { type GtdData, type Item, SCHEMA_VERSION, emptyData } from './types';

/** Replaceable persistence boundary (localStorage today, maybe IndexedDB later). */
export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStorage implements StorageAdapter {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const LIST_IDS = ['inbox', 'next', 'waiting', 'someday', 'calendar', 'reference', 'trash'];

export interface ValidationResult {
  ok: boolean;
  data?: GtdData;
  error?: string;
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

function validDate(v: unknown): string | undefined {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  return v;
}

/**
 * Validate unknown parsed JSON as app data. Fills safe defaults for missing
 * optional fields so partially corrupted records survive instead of
 * sinking the whole database.
 */
export function validateData(raw: unknown): ValidationResult {
  if (raw == null || typeof raw !== 'object') {
    return { ok: false, error: 'data is not an object' };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.items)) {
    return { ok: false, error: 'missing items array' };
  }
  const items: Item[] = [];
  for (const entry of obj.items) {
    const r = validateItem(entry);
    if (!r.ok) {
      return { ok: false, error: `invalid item: ${r.error}` };
    }
    items.push(r.item!);
  }
  const version = typeof obj.version === 'number' ? obj.version : 0;
  return { ok: true, data: { version, items } };
}

export interface ItemValidationResult {
  ok: boolean;
  item?: Item;
  error?: string;
}

export function validateItem(entry: unknown): ItemValidationResult {
  if (entry == null || typeof entry !== 'object') {
    return { ok: false, error: 'not an object' };
  }
  const r = entry as Record<string, unknown>;
  const id = str(r.id);
  const title = str(r.title);
  const list = str(r.list);
  const kind = str(r.kind);
  const status = str(r.status);
  const createdAt = str(r.createdAt);
  const updatedAt = str(r.updatedAt);
  if (!id) return { ok: false, error: 'missing id' };
  if (!title) return { ok: false, error: `item ${id}: missing title` };
  if (!list || !LIST_IDS.includes(list)) {
    return { ok: false, error: `item ${id}: bad list "${list}"` };
  }
  if (kind !== 'action' && kind !== 'project') {
    return { ok: false, error: `item ${id}: bad kind "${kind}"` };
  }
  if (status !== 'open' && status !== 'done') {
    return { ok: false, error: `item ${id}: bad status "${status}"` };
  }
  const item: Item = {
    id,
    kind,
    title,
    notes: str(r.notes) ?? '',
    list: list as Item['list'],
    status,
    projectId: str(r.projectId),
    context: str(r.context),
    owner: str(r.owner),
    followUpDate: validDate(r.followUpDate),
    date: validDate(r.date),
    outcome: str(r.outcome),
    createdAt: createdAt ?? new Date().toISOString(),
    updatedAt: updatedAt ?? createdAt ?? new Date().toISOString(),
    completedAt: str(r.completedAt),
  };
  return { ok: true, item };
}

/**
 * Bring older data forward. v0 was the pre-versioned shape
 * ({items: [...]} with no version field and no kind/status on items).
 */
export function migrate(data: GtdData): GtdData {
  let current = data;
  if (current.version < 1) {
    current = {
      version: 1,
      items: current.items.map((i) => ({
        ...i,
        status: i.status ?? 'open',
      })) as Item[],
    };
  }
  return { ...current, version: SCHEMA_VERSION };
}

export interface Repository {
  load(): { data: GtdData; issue: string | null };
  save(data: GtdData): void;
}

export const STORAGE_KEY = 'getdoner.data';

export class LocalStorageRepository implements Repository {
  constructor(private adapter: StorageAdapter = globalThis.localStorage as Storage) {}

  load(): { data: GtdData; issue: string | null } {
    let raw: string | null = null;
    try {
      raw = this.adapter.getItem(STORAGE_KEY);
    } catch (e) {
      return { data: emptyData(), issue: `storage unreadable: ${String(e)}` };
    }
    if (raw == null) return { data: emptyData(), issue: null };
    try {
      const parsed: unknown = JSON.parse(raw);
      const result = validateData(parsed);
      if (!result.ok) {
        return { data: emptyData(), issue: `saved data invalid (${result.error}); starting empty` };
      }
      return { data: migrate(result.data!), issue: null };
    } catch {
      return { data: emptyData(), issue: 'saved data malformed; starting empty' };
    }
  }

  save(data: GtdData): void {
    this.adapter.setItem(STORAGE_KEY, JSON.stringify(data));
  }
}
