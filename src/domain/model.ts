import {
  type GtdData,
  type Item,
  type ListId,
  SCHEMA_VERSION,
  emptyData,
} from './types';

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function now(): string {
  return new Date().toISOString();
}

export interface CaptureInput {
  title: string;
  notes?: string;
}

/** Capture a new item into the inbox. */
export function capture(data: GtdData, input: CaptureInput): { data: GtdData; item: Item } {
  const item: Item = {
    id: newId(),
    kind: 'action',
    title: input.title.trim(),
    notes: input.notes?.trim() ?? '',
    list: 'inbox',
    status: 'open',
    createdAt: now(),
    updatedAt: now(),
  };
  return { data: { ...data, items: [...data.items, item] }, item };
}

export function findItem(data: GtdData, id: string): Item | undefined {
  return data.items.find((i) => i.id === id);
}

function replaceItem(data: GtdData, item: Item): GtdData {
  return {
    ...data,
    items: data.items.map((i) => (i.id === item.id ? item : i)),
  };
}

export interface ClarifyExtras {
  context?: string;
  projectId?: string;
  date?: string;
  owner?: string;
  followUpDate?: string;
  outcome?: string;
}

/** Move an item to a target list, applying list-specific fields. */
export function moveToList(
  data: GtdData,
  id: string,
  list: ListId,
  extras: ClarifyExtras = {},
): GtdData {
  const item = findItem(data, id);
  if (!item) return data;
  const moved: Item = {
    ...item,
    list,
    context: list === 'next' ? extras.context || undefined : undefined,
    projectId: list === 'next' ? extras.projectId || item.projectId : item.projectId,
    owner: list === 'waiting' ? extras.owner || undefined : undefined,
    followUpDate: list === 'waiting' ? extras.followUpDate || undefined : undefined,
    date: list === 'calendar' ? extras.date || undefined : undefined,
    updatedAt: now(),
  };
  return replaceItem(data, moved);
}

/**
 * Turn an inbox item into a project, optionally creating its first next
 * action. Returns the new data plus the created project (and action) ids.
 */
export function clarifyToProject(
  data: GtdData,
  id: string,
  opts: { outcome?: string; firstActionTitle?: string; context?: string } = {},
): { data: GtdData; projectId: string; actionId?: string } {
  const item = findItem(data, id);
  if (!item) throw new Error(`item ${id} not found`);
  const ts = now();
  const project: Item = {
    ...item,
    kind: 'project',
    list: 'next',
    outcome: opts.outcome?.trim() || undefined,
    updatedAt: ts,
  };
  let next = replaceItem(data, project);
  let actionId: string | undefined;
  const firstTitle = opts.firstActionTitle?.trim();
  if (firstTitle) {
    const action: Item = {
      id: newId(),
      kind: 'action',
      title: firstTitle,
      notes: '',
      list: 'next',
      status: 'open',
      projectId: project.id,
      context: opts.context?.trim() || undefined,
      createdAt: ts,
      updatedAt: ts,
    };
    next = { ...next, items: [...next.items, action] };
    actionId = action.id;
  }
  return { data: next, projectId: project.id, actionId };
}

export function completeItem(data: GtdData, id: string): GtdData {
  const item = findItem(data, id);
  if (!item || item.status === 'done') return data;
  return replaceItem(data, { ...item, status: 'done', completedAt: now(), updatedAt: now() });
}

export function reopenItem(data: GtdData, id: string): GtdData {
  const item = findItem(data, id);
  if (!item || item.status === 'open') return data;
  const { completedAt: _done, ...rest } = item;
  return replaceItem(data, { ...rest, status: 'open', updatedAt: now() });
}

/** Soft delete: send to trash (recoverable). */
export function trashItem(data: GtdData, id: string): GtdData {
  const item = findItem(data, id);
  if (!item || item.list === 'trash') return data;
  return replaceItem(data, { ...item, list: 'trash', status: 'open', updatedAt: now() });
}

/** Permanently remove an item already in trash. */
export function purgeItem(data: GtdData, id: string): GtdData {
  return { ...data, items: data.items.filter((i) => i.id !== id) };
}

/** Restore an item from trash to the inbox. */
export function restoreItem(data: GtdData, id: string): GtdData {
  const item = findItem(data, id);
  if (!item || item.list !== 'trash') return data;
  return replaceItem(data, { ...item, list: 'inbox', updatedAt: now() });
}

export interface ItemPatch {
  title?: string;
  notes?: string;
  context?: string;
  owner?: string;
  followUpDate?: string;
  date?: string;
  outcome?: string;
  projectId?: string | null;
}

export function updateItem(data: GtdData, id: string, patch: ItemPatch): GtdData {
  const item = findItem(data, id);
  if (!item) return data;
  const updated: Item = { ...item, updatedAt: now() };
  if (patch.title !== undefined) updated.title = patch.title.trim();
  if (patch.notes !== undefined) updated.notes = patch.notes.trim();
  if (patch.context !== undefined) updated.context = patch.context.trim() || undefined;
  if (patch.owner !== undefined) updated.owner = patch.owner.trim() || undefined;
  if (patch.followUpDate !== undefined) updated.followUpDate = patch.followUpDate || undefined;
  if (patch.date !== undefined) updated.date = patch.date || undefined;
  if (patch.outcome !== undefined) updated.outcome = patch.outcome.trim() || undefined;
  if (patch.projectId !== undefined) {
    updated.projectId = patch.projectId === null ? undefined : patch.projectId;
  }
  return replaceItem(data, updated);
}

// ---- Queries ---------------------------------------------------------------

export function itemsInList(data: GtdData, list: ListId): Item[] {
  return data.items
    .filter((i) => i.list === list)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? -1 : 1));
}

export function openItems(items: Item[]): Item[] {
  return items.filter((i) => i.status === 'open');
}

export function byContext(items: Item[], context: string | undefined): Item[] {
  if (!context) return items;
  return items.filter((i) => i.context === context);
}

export function contexts(items: Item[]): string[] {
  const set = new Set<string>();
  for (const i of items) if (i.context) set.add(i.context);
  return [...set].sort();
}

export function searchItems(items: Item[], query: string): Item[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    (i) => i.title.toLowerCase().includes(q) || i.notes.toLowerCase().includes(q),
  );
}

export function projectActions(data: GtdData, projectId: string): Item[] {
  return data.items
    .filter((i) => i.kind === 'action' && i.projectId === projectId)
    .sort((a, b) => (a.status === b.status ? (a.updatedAt < b.updatedAt ? -1 : 1) : a.status === 'open' ? -1 : 1));
}

export function projects(data: GtdData): Item[] {
  return data.items.filter((i) => i.kind === 'project');
}

export function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isOverdue(item: Item, today = todayStr()): boolean {
  const d = item.list === 'waiting' ? item.followUpDate : item.date;
  return item.status === 'open' && !!d && d < today;
}

/** Items in trash beyond the given list, grouped helpers, etc. */
export function dataStats(data: GtdData): Record<ListId, number> {
  const counts = {
    inbox: 0, next: 0, waiting: 0, someday: 0, calendar: 0, reference: 0, trash: 0,
  } as Record<ListId, number>;
  for (const i of data.items) counts[i.list]++;
  return counts;
}

export { emptyData, SCHEMA_VERSION };
