import { type GtdData, emptyData } from './types';
import { LocalStorageRepository, type Repository } from './storage';

export interface StoreSnapshot {
  data: GtdData;
  /** Last persist failure, surfaced in the UI; null when healthy. */
  saveError: string | null;
  /** Problem found while loading saved data; null when healthy. */
  loadIssue: string | null;
}

/**
 * Domain-level observable store. UI components subscribe through
 * useSyncExternalStore; every mutation persists immediately.
 */
export class GtdStore {
  private snapshot: StoreSnapshot;
  private listeners = new Set<() => void>();

  constructor(repo: Repository = new LocalStorageRepository()) {
    const { data, issue } = repo.load();
    this.snapshot = { data, saveError: null, loadIssue: issue };
    this.repo = repo;
  }

  private repo: Repository;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): StoreSnapshot => this.snapshot;

  /** Apply a pure transform and persist. */
  update = (transform: (data: GtdData) => GtdData): void => {
    const data = transform(this.snapshot.data);
    let saveError: string | null = null;
    try {
      this.repo.save(data);
    } catch (e) {
      saveError = `Could not save: ${e instanceof Error ? e.message : String(e)}`;
    }
    this.snapshot = { ...this.snapshot, data, saveError };
    for (const fn of this.listeners) fn();
  };

  clearSaveError = (): void => {
    if (this.snapshot.saveError === null) return;
    this.snapshot = { ...this.snapshot, saveError: null };
    for (const fn of this.listeners) fn();
  };

  /** Swap the entire dataset (used by import and by tests). */
  replaceAll = (data: GtdData): void => {
    this.update(() => data);
  };

  reset = (): void => {
    this.update(() => emptyData());
  };
}
