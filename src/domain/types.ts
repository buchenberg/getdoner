export const SCHEMA_VERSION = 1;

export type ListId =
  | 'inbox'
  | 'next'
  | 'waiting'
  | 'someday'
  | 'calendar'
  | 'reference'
  | 'trash';

export type ItemKind = 'action' | 'project';

export type ItemStatus = 'open' | 'done';

export interface Item {
  id: string;
  kind: ItemKind;
  title: string;
  notes: string;
  list: ListId;
  status: ItemStatus;
  /** Owning project for an action. */
  projectId?: string;
  /** Context tag such as `@computer`. */
  context?: string;
  /** Who owns a Waiting For item. */
  owner?: string;
  /** Date (yyyy-mm-dd) to follow up on a Waiting For item. */
  followUpDate?: string;
  /** Date (yyyy-mm-dd) a calendar item happens on. */
  date?: string;
  /** Desired outcome for a project. */
  outcome?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface GtdData {
  version: number;
  items: Item[];
}

export function emptyData(): GtdData {
  return { version: SCHEMA_VERSION, items: [] };
}
