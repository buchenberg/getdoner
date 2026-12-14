import { describe, expect, it } from 'vitest';
import { emptyData, type GtdData, type Item } from '../src/domain/types';
import * as m from '../src/domain/model';

function seedOne(mutate: (d: GtdData, item: Item) => GtdData): { data: GtdData; item: Item } {
  const base = m.capture(emptyData(), { title: 'Seed item' });
  return { data: mutate(base.data, base.item), item: base.item };
}

describe('capture', () => {
  it('captures into the inbox as an open action', () => {
    const { data, item } = m.capture(emptyData(), { title: ' Buy milk ', notes: ' from the corner shop ' });
    expect(item.list).toBe('inbox');
    expect(item.status).toBe('open');
    expect(item.title).toBe('Buy milk');
    expect(item.notes).toBe('from the corner shop');
    expect(data.items).toHaveLength(1);
  });
});

describe('clarify transitions', () => {
  it('moves an inbox item to next actions with context', () => {
    const base = m.capture(emptyData(), { title: 'Email Sam' });
    const data = m.moveToList(base.data, base.item.id, 'next', { context: '@computer' });
    const moved = m.findItem(data, base.item.id)!;
    expect(moved.list).toBe('next');
    expect(moved.context).toBe('@computer');
  });

  it('creates a project with a first next action from a multi-step item', () => {
    const base = m.capture(emptyData(), { title: 'Plan trip' });
    const result = m.clarifyToProject(base.data, base.item.id, {
      outcome: 'Trip is booked',
      firstActionTitle: 'Pick dates',
      context: '@computer',
    });
    const project = m.findItem(result.data, result.projectId)!;
    expect(project.kind).toBe('project');
    expect(project.outcome).toBe('Trip is booked');
    expect(result.actionId).toBeDefined();
    const action = m.findItem(result.data, result.actionId!)!;
    expect(action.projectId).toBe(project.id);
    expect(action.list).toBe('next');
    expect(action.context).toBe('@computer');
    expect(m.projectActions(result.data, project.id)).toHaveLength(1);
  });

  it('moves a delegated item to waiting for with owner and follow-up', () => {
    const base = m.capture(emptyData(), { title: 'Contract review' });
    const data = m.moveToList(base.data, base.item.id, 'waiting', {
      owner: 'Dana',
      followUpDate: '2026-01-15',
    });
    const moved = m.findItem(data, base.item.id)!;
    expect(moved.list).toBe('waiting');
    expect(moved.owner).toBe('Dana');
    expect(moved.followUpDate).toBe('2026-01-15');
  });

  it('sends non-actionable items to someday, reference, or trash', () => {
    const a = m.capture(emptyData(), { title: 'Learn rust' });
    const someday = m.moveToList(a.data, a.item.id, 'someday');
    expect(m.findItem(someday, a.item.id)!.list).toBe('someday');

    const b = m.capture(someday, { title: 'Recipe' });
    const reference = m.moveToList(b.data, b.item.id, 'reference');
    expect(m.findItem(reference, b.item.id)!.list).toBe('reference');

    const c = m.capture(reference, { title: 'Spam' });
    const trashed = m.trashItem(c.data, c.item.id);
    expect(m.findItem(trashed, c.item.id)!.list).toBe('trash');
  });
});

describe('completion, reopening, deletion', () => {
  it('completes and reopens an item', () => {
    const { data, item } = seedOne((d, i) => m.moveToList(d, i.id, 'next'));
    const done = m.completeItem(data, item.id);
    const doneItem = m.findItem(done, item.id)!;
    expect(doneItem.status).toBe('done');
    expect(doneItem.completedAt).toBeDefined();
    const reopened = m.reopenItem(done, item.id);
    const reopenedItem = m.findItem(reopened, item.id)!;
    expect(reopenedItem.status).toBe('open');
    expect(reopenedItem.completedAt).toBeUndefined();
  });

  it('trashes, restores, and permanently deletes', () => {
    const { data, item } = seedOne((d) => d);
    const trashed = m.trashItem(data, item.id);
    expect(m.findItem(trashed, item.id)!.list).toBe('trash');
    const restored = m.restoreItem(trashed, item.id);
    expect(m.findItem(restored, item.id)!.list).toBe('inbox');
    const trashedAgain = m.trashItem(restored, item.id);
    const purged = m.purgeItem(trashedAgain, item.id);
    expect(m.findItem(purged, item.id)).toBeUndefined();
  });
});

describe('filtering and search', () => {
  function seeded(): GtdData {
    let d = emptyData();
    const a = m.capture(d, { title: 'Write report' });
    d = m.moveToList(a.data, a.item.id, 'next', { context: '@computer' });
    const b = m.capture(d, { title: 'Buy stamps' });
    d = m.moveToList(b.data, b.item.id, 'next', { context: '@errands' });
    const c = m.capture(d, { title: 'Call plumber', notes: 'about the leak' });
    return m.moveToList(c.data, c.item.id, 'next', { context: '@phone' });
  }

  it('filters next actions by context', () => {
    const next = m.openItems(m.itemsInList(seeded(), 'next'));
    expect(next).toHaveLength(3);
    expect(m.byContext(next, '@errands')).toHaveLength(1);
    expect(m.contexts(next)).toEqual(['@computer', '@errands', '@phone']);
  });

  it('searches title and notes case-insensitively', () => {
    const next = m.itemsInList(seeded(), 'next');
    expect(m.searchItems(next, 'leak')).toHaveLength(1);
    expect(m.searchItems(next, 'REPORT')).toHaveLength(1);
    expect(m.searchItems(next, 'nothing')).toHaveLength(0);
  });
});

describe('overdue detection', () => {
  it('flags overdue waiting follow-ups and dated calendar items', () => {
    const base = m.capture(emptyData(), { title: 'Chase Dana' });
    const data = m.moveToList(base.data, base.item.id, 'waiting', {
      owner: 'Dana',
      followUpDate: '2020-01-01',
    });
    expect(m.isOverdue(m.findItem(data, base.item.id)!, '2026-01-01')).toBe(true);

    const future = m.moveToList(data, base.item.id, 'waiting', { followUpDate: '2099-01-01' });
    expect(m.isOverdue(m.findItem(future, base.item.id)!, '2026-01-01')).toBe(false);
  });
});

describe('updateItem', () => {
  it('patches fields and trims values', () => {
    const { data, item } = seedOne((d) => d);
    const updated = m.updateItem(data, item.id, { title: ' New title ', context: ' @web ' });
    const patched = m.findItem(updated, item.id)!;
    expect(patched.title).toBe('New title');
    expect(patched.context).toBe('@web');
  });

  it('can unlink an action from its project', () => {
    const base = m.capture(emptyData(), { title: 'Plan trip' });
    const result = m.clarifyToProject(base.data, base.item.id, { firstActionTitle: 'Step' });
    const unlinked = m.updateItem(result.data, result.actionId!, { projectId: null });
    expect(m.findItem(unlinked, result.actionId!)!.projectId).toBeUndefined();
  });
});
