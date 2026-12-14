import { type GtdData, type Item, SCHEMA_VERSION } from './types';
import { validateData } from './storage';

/** Formatted JSON export of the full database. */
export function exportData(data: GtdData): string {
  return JSON.stringify({ version: SCHEMA_VERSION, items: data.items }, null, 2);
}

export interface ImportResult {
  ok: boolean;
  data?: GtdData;
  error?: string;
}

/** Parse and validate a JSON backup for import. */
export function parseImport(text: string): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return { ok: false, error: `not valid JSON: ${String(e)}` };
  }
  const result = validateData(parsed);
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, data: result.data };
}

export interface MergeResult {
  data: GtdData;
  added: number;
  updated: number;
}

/**
 * Merge imported items into existing data. Unknown ids are added; on id
 * collisions the newer updatedAt wins. Existing-only items are kept.
 */
export function mergeImport(existing: GtdData, incoming: GtdData): MergeResult {
  const byId = new Map<string, Item>(existing.items.map((i) => [i.id, i]));
  let added = 0;
  let updated = 0;
  for (const inc of incoming.items) {
    const cur = byId.get(inc.id);
    if (!cur) {
      byId.set(inc.id, inc);
      added++;
    } else if ((inc.updatedAt ?? '') >= (cur.updatedAt ?? '')) {
      byId.set(inc.id, inc);
      updated++;
    }
  }
  return { data: { version: SCHEMA_VERSION, items: [...byId.values()] }, added, updated };
}

/** Replace mode: imported data wins outright. */
export function replaceImport(_existing: GtdData, incoming: GtdData): GtdData {
  return { ...incoming, version: SCHEMA_VERSION };
}
