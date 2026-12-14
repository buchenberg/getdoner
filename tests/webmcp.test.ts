/// <reference types="webmcp-types" />
import { beforeAll, describe, expect, it } from 'vitest';
import { GtdStore } from '../src/domain/store';
import { LocalStorageRepository, MemoryStorage } from '../src/domain/storage';
import * as m from '../src/domain/model';
import { getStore, setStore } from '../src/ui/hooks';
import { registerGtdTools, webMcpStatus } from '../src/webmcp/gtdTools';

const registered: WebMCP.ModelContextTool[] = [];

beforeAll(async () => {
  const fake = {
    registerTool: async (tool: WebMCP.ModelContextTool) => {
      registered.push(tool);
    },
  };
  (document as unknown as Record<string, unknown>).modelContext = fake;
  setStore(new GtdStore(new LocalStorageRepository(new MemoryStorage())));
  await registerGtdTools();
});

async function run(name: string, args: Record<string, unknown> = {}): Promise<string> {
  const tool = registered.find((t) => t.name === name)!;
  const result = await tool.execute(args, { signal: new AbortController().signal });
  return result as string;
}

describe('WebMCP tool registration', () => {
  it('registers the GTD tools when modelContext exists', () => {
    expect(webMcpStatus().supported).toBe(true);
    expect(registered.map((t) => t.name)).toEqual([
      'capture_item',
      'list_items',
      'complete_item',
      'create_project',
      'move_item_to_list',
      'open_weekly_review',
    ]);
    const listTool = registered.find((t) => t.name === 'list_items')!;
    expect(listTool.annotations?.readOnlyHint).toBe(true);
    expect(listTool.annotations?.untrustedContentHint).toBe(true);
  });

  it('reports unsupported when modelContext is missing', async () => {
    const doc = document as unknown as Record<string, unknown>;
    const saved = doc.modelContext;
    delete doc.modelContext;
    const status = await registerGtdTools();
    doc.modelContext = saved;
    expect(status.supported).toBe(false);
    expect(status.registered).toEqual([]);
  });

  it('captures, lists, completes, and moves items through the tools', async () => {
    const captureMsg = await run('capture_item', { title: 'Buy milk', notes: 'from the shop' });
    expect(captureMsg).toMatch(/Captured "Buy milk" to the inbox/);

    let items = JSON.parse(await run('list_items', { list: 'inbox' })) as Array<
      ReturnType<typeof JSON.parse> & { id: string; title: string }
    >;
    expect(items).toHaveLength(1);
    const id = items[0].id;

    const moveMsg = await run('move_item_to_list', {
      id,
      list: 'next',
      context: '@errands',
    });
    expect(moveMsg).toBe('Moved "Buy milk" to next.');

    const doneMsg = await run('complete_item', { id });
    expect(doneMsg).toBe('Completed "Buy milk".');

    // Completing twice is reported, not an error.
    expect(await run('complete_item', { id })).toBe('"Buy milk" is already done.');

    const data = getStore().getSnapshot().data;
    const stored = m.findItem(data, id)!;
    expect(stored.list).toBe('next');
    expect(stored.context).toBe('@errands');
    expect(stored.status).toBe('done');
  });

  it('completes by exact title only when unambiguous', async () => {
    await run('capture_item', { title: 'Call plumber' });
    const ambiguous = await run('complete_item', { title: 'Buy milk' });
    expect(ambiguous).toMatch(/already done|not found/);
    const done = await run('complete_item', { title: 'Call plumber' });
    expect(done).toBe('Completed "Call plumber".');
  });

  it('creates a project with a first next action', async () => {
    const msg = await run('create_project', {
      title: 'Plan trip',
      outcome: 'Trip is booked',
      first_action_title: 'Pick dates',
      context: '@computer',
    });
    expect(msg).toMatch(/Created project "Plan trip"/);
    const items = JSON.parse(await run('list_items', { list: 'next' })) as Array<{
      id: string;
      title: string;
      kind: string;
      projectId?: string;
      context?: string;
    }>;
    const project = items.find((i) => i.kind === 'project')!;
    const action = items.find((i) => i.title === 'Pick dates')!;
    expect(action.projectId).toBe(project.id);
    expect(action.context).toBe('@computer');
  });

  it('rejects invalid input with a helpful error', async () => {
    expect(await run('capture_item', {})).toMatch(/Error: title is required/);
    expect(await run('move_item_to_list', { id: 'nope', list: 'next' })).toMatch(
      /Error: item not found/,
    );
  });

  it('opens the weekly review and reports counts', async () => {
    const report = JSON.parse(await run('open_weekly_review')) as Record<string, unknown>;
    expect(report.message).toBe('Opened the weekly review.');
    expect(location.hash).toBe('#/review');
    expect(report.inbox_open).toBe(0);
    expect(getStore().getSnapshot().data.items.length).toBeGreaterThan(0);
  });
});
