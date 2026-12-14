/// <reference types="webmcp-types" />
import type { Item, ListId } from '../domain/types';
import * as m from '../domain/model';
import { getStore, navigate } from '../ui/hooks';

/**
 * WebMCP (https://developer.chrome.com/docs/ai/webmcp) progressive
 * enhancement: expose the GTD core workflow as tools so a browser agent
 * can capture, organize, and review the user's lists. Registration is a
 * no-op when the browser does not implement document.modelContext.
 */

const LISTS: ListId[] = [
  'inbox',
  'next',
  'waiting',
  'someday',
  'calendar',
  'reference',
  'trash',
];

export interface WebMcpStatus {
  supported: boolean;
  registered: string[];
}

let status: WebMcpStatus = { supported: false, registered: [] };

export function webMcpStatus(): WebMcpStatus {
  return status;
}

function itemSummary(i: Item): Record<string, string | undefined> {
  return {
    id: i.id,
    title: i.title,
    list: i.list,
    status: i.status,
    kind: i.kind,
    context: i.context,
    owner: i.owner,
    followUpDate: i.followUpDate,
    date: i.date,
    projectId: i.projectId,
  };
}

function buildTools(): WebMCP.ModelContextTool[] {
  const store = () => getStore();
  return [
    {
      name: 'capture_item',
      title: 'Capture an inbox item',
      description:
        'Add a new item to the user GTD inbox for later clarification. Use this for any idea, task, or note the user wants to track.',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short, concrete title of the item.' },
          notes: { type: 'string', description: 'Optional longer notes or context.' },
        },
        required: ['title'],
      },
      annotations: { readOnlyHint: false, untrustedContentHint: false, consequentialHint: false },
      execute: (args) => {
        const { title, notes } = args as { title?: string; notes?: string };
        if (!title?.trim()) return 'Error: title is required.';
        let created: Item | undefined;
        store().update((d) => {
          const r = m.capture(d, { title, notes });
          created = r.item;
          return r.data;
        });
        return `Captured "${created!.title}" to the inbox (id: ${created!.id}).`;
      },
    },
    {
      name: 'list_items',
      title: 'List or search GTD items',
      description:
        'Read the user current GTD items. Filter by list, status, or a case-insensitive search over titles and notes. Use this to find item ids before acting on them.',
      inputSchema: {
        type: 'object',
        properties: {
          list: { type: 'string', enum: LISTS, description: 'Restrict to one list.' },
          status: { type: 'string', enum: ['open', 'done'] },
          query: { type: 'string', description: 'Case-insensitive search over title and notes.' },
        },
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false },
      execute: (args) => {
        const { list, status, query } = args as {
          list?: string;
          status?: string;
          query?: string;
        };
        const data = store().getSnapshot().data;
        let items = list && LISTS.includes(list as ListId)
          ? m.itemsInList(data, list as ListId)
          : data.items;
        if (query) items = m.searchItems(items, query);
        if (status === 'open' || status === 'done') {
          items = items.filter((i) => i.status === status);
        }
        return JSON.stringify(items.map(itemSummary), null, 2);
      },
    },
    {
      name: 'complete_item',
      title: 'Complete an item',
      description:
        'Mark an open item as done by id, or by its exact title when unambiguous. Completion is reversible (the item can be reopened).',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Item id from list_items.' },
          title: { type: 'string', description: 'Exact title, used when no id is given.' },
        },
      },
      annotations: { readOnlyHint: false, untrustedContentHint: false, consequentialHint: false },
      execute: (args) => {
        const { id, title } = args as { id?: string; title?: string };
        const data = store().getSnapshot().data;
        let item: Item | undefined;
        if (id) {
          item = m.findItem(data, id);
        } else if (title) {
          const matches = m.searchItems(
            m.openItems(data.items),
            title,
          ).filter((i) => i.title.toLowerCase() === title.trim().toLowerCase());
          item = matches.length === 1 ? matches[0] : undefined;
          if (matches.length > 1) {
            return `Error: "${title}" matches ${matches.length} open items. Ask the user which one, or use list_items to get ids.`;
          }
        }
        if (!item) return 'Error: item not found (or not open). Use list_items to find it.';
        if (item.status === 'done') return `"${item.title}" is already done.`;
        store().update((d) => m.completeItem(d, item!.id));
        return `Completed "${item.title}".`;
      },
    },
    {
      name: 'create_project',
      title: 'Create a project with a first action',
      description:
        'Create a GTD project (an outcome needing multiple steps) and its first next action. The user should provide a desired outcome and a concrete first step.',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Project name, phrased as the outcome.' },
          outcome: { type: 'string', description: 'What done looks like for this project.' },
          first_action_title: { type: 'string', description: 'Concrete first next action.' },
          context: { type: 'string', description: 'Optional context tag, e.g. @computer.' },
        },
        required: ['title', 'first_action_title'],
      },
      annotations: { readOnlyHint: false, untrustedContentHint: false, consequentialHint: false },
      execute: (args) => {
        const { title, outcome, first_action_title, context } = args as Record<string, string>;
        if (!title?.trim() || !first_action_title?.trim()) {
          return 'Error: title and first_action_title are required.';
        }
        let projectId = '';
        let actionId: string | undefined;
        store().update((d) => {
          const { data: withCaptured, item } = m.capture(d, { title });
          const r = m.clarifyToProject(withCaptured, item.id, {
            outcome,
            firstActionTitle: first_action_title,
            context,
          });
          projectId = r.projectId;
          actionId = r.actionId;
          return r.data;
        });
        return `Created project "${title}" (id: ${projectId}) with first next action "${first_action_title}" (id: ${actionId}).`;
      },
    },
    {
      name: 'move_item_to_list',
      title: 'Move an item to a GTD list',
      description:
        'Reorganize an item by id into a GTD list, applying list-specific fields: context for next actions, owner and follow-up date for waiting-for, date for calendar.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Item id from list_items.' },
          list: { type: 'string', enum: LISTS },
          context: { type: 'string', description: 'For next: e.g. @computer.' },
          owner: { type: 'string', description: 'For waiting: who owns it.' },
          follow_up_date: { type: 'string', description: 'For waiting: yyyy-mm-dd.' },
          date: { type: 'string', description: 'For calendar: yyyy-mm-dd.' },
        },
        required: ['id', 'list'],
      },
      annotations: { readOnlyHint: false, untrustedContentHint: false, consequentialHint: false },
      execute: (args) => {
        const { id, list, context, owner, follow_up_date, date } = args as Record<string, string>;
        if (!list || !LISTS.includes(list as ListId)) {
          return `Error: list must be one of ${LISTS.join(', ')}.`;
        }
        const item = m.findItem(store().getSnapshot().data, id ?? '');
        if (!item) return 'Error: item not found. Use list_items to find it.';
        store().update((d) =>
          m.moveToList(d, item.id, list as ListId, {
            context,
            owner,
            followUpDate: follow_up_date,
            date,
          }),
        );
        return `Moved "${item.title}" to ${list}.`;
      },
    },
    {
      name: 'open_weekly_review',
      title: 'Open the weekly review',
      description:
        'Navigate the app to the guided weekly review and report the counts it checks: inbox, next actions, overdue waiting-fors, stale projects, and trash.',
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false },
      execute: () => {
        navigate('review');
        const data = store().getSnapshot().data;
        const today = m.todayStr();
        const counts = m.dataStats(data);
        const overdue = m
          .openItems(m.itemsInList(data, 'waiting'))
          .filter((i) => m.isOverdue(i, today)).length;
        return JSON.stringify(
          {
            message: 'Opened the weekly review.',
            inbox_open: m.openItems(m.itemsInList(data, 'inbox')).length,
            next_open: counts.next,
            waiting: counts.waiting,
            overdue_waiting: overdue,
            projects: m.projects(data).length,
            trash: counts.trash,
          },
          null,
          2,
        );
      },
    },
  ];
}

/** Register all GTD tools. No-op when WebMCP is unavailable. */
export async function registerGtdTools(): Promise<WebMcpStatus> {
  const mc = document.modelContext;
  if (!mc) {
    status = { supported: false, registered: [] };
    return status;
  }
  try {
    for (const tool of buildTools()) {
      await mc.registerTool(tool);
    }
  } catch (e) {
    status = { supported: false, registered: [] };
    return status;
  }
  status = { supported: true, registered: buildTools().map((t) => t.name) };
  return status;
}
