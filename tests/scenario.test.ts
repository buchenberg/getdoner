import { describe, expect, it } from 'vitest';
import { emptyData, SCHEMA_VERSION } from '../src/domain/types';
import * as m from '../src/domain/model';
import { LocalStorageRepository, MemoryStorage } from '../src/domain/storage';
import { GtdStore } from '../src/domain/store';
import { exportData, mergeImport, parseImport, replaceImport } from '../src/domain/backup';

/**
 * Full user scenario from the plan: capture, reload, clarify into a project
 * with a next action, complete it, review, export, clear storage, restore.
 */
describe('end-to-end user scenario', () => {
  it('survives the complete capture-to-restore workflow', () => {
    const adapter = new MemoryStorage();
    const repo = new LocalStorageRepository(adapter);
    let store = new GtdStore(repo);

    // 1. Capture an idea.
    store.update((d) => m.capture(d, { title: 'Organize birthday party', notes: 'for Sam' }).data);
    const captured = store.getSnapshot().data.items[0];

    // 2. Simulate a reload: new store instance over the same storage.
    store = new GtdStore(repo);
    expect(store.getSnapshot().data.items).toHaveLength(1);
    expect(store.getSnapshot().data.items[0].title).toBe('Organize birthday party');

    // 3. Clarify it into a project with a next action.
    store.update((d) => {
      const result = m.clarifyToProject(d, captured.id, {
        outcome: 'Sam has a great party',
        firstActionTitle: 'Send invitations',
        context: '@computer',
      });
      return result.data;
    });
    const data = store.getSnapshot().data;
    const project = data.items.find((i) => i.kind === 'project')!;
    const action = m.projectActions(data, project.id)[0];
    expect(action.title).toBe('Send invitations');

    // 4. Complete the action; the review sees no stalled project.
    store.update((d) => m.completeItem(d, action.id));
    let reviewed = store.getSnapshot().data;
    expect(m.projectActions(reviewed, project.id)[0].status).toBe('done');

    // 5. Export the data, wipe storage, and restore it.
    const backup = exportData(store.getSnapshot().data);
    adapter.removeItem('getdoner.data');
    store = new GtdStore(repo);
    expect(store.getSnapshot().data.items).toHaveLength(0);

    const parsed = parseImport(backup);
    expect(parsed.ok).toBe(true);
    store.update((d) => replaceImport(d, parsed.data!));
    const restored = store.getSnapshot().data;
    expect(restored.version).toBe(SCHEMA_VERSION);
    expect(restored.items).toHaveLength(2);
    expect(restored.items.find((i) => i.kind === 'project')!.outcome).toBe('Sam has a great party');

    // 6. A later merge with the same backup is a no-op.
    const merge = mergeImport(restored, parseImport(backup).data!);
    expect(merge.added).toBe(0);
    expect(merge.updated).toBe(2);
  });

  it('merges a fresh capture from another export without losing either side', () => {
    let base = m.capture(emptyData(), { title: 'Local item' });
    base = { data: m.moveToList(base.data, base.item.id, 'next'), item: base.item };

    const otherBase = m.capture(emptyData(), { title: 'Remote item' });
    const otherData = m.moveToList(otherBase.data, otherBase.item.id, 'next');

    const merged = mergeImport(base.data, otherData);
    expect(merged.data.items.map((i) => i.title).sort()).toEqual(['Local item', 'Remote item']);
  });
});
