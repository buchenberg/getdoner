import { type FormEvent, useRef, useState } from 'react';
import { type GtdData, type Item, type ListId } from '../domain/types';
import * as m from '../domain/model';
import { exportData, mergeImport, parseImport, replaceImport } from '../domain/backup';
import { getStore, navigate, useGtd, type Route } from './hooks';
import { webMcpStatus } from '../webmcp/gtdTools';
import {
  ConfirmButton,
  EmptyState,
  EditItemDialog,
  ItemRow,
  LIST_NAMES,
  Modal,
} from './components';
import { ClarifyDialog } from './clarify';

// ---- Inbox ------------------------------------------------------------------

export function InboxView() {
  const { data } = useGtd();
  const store = getStore();
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [clarifying, setClarifying] = useState<Item | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    store.update((d) => m.capture(d, { title, notes }).data);
    setTitle('');
    setNotes('');
  };

  const inboxItems = m.itemsInList(data, 'inbox');
  const openItems = m.openItems(inboxItems);
  const doneItems = inboxItems.filter((i) => i.status === 'done');

  return (
    <section aria-labelledby="page-title">
      <h1 className="mb-4 mt-2 text-2xl font-bold">Inbox</h1>
      <form
        className="mb-4 space-y-3 rounded-lg border border-line bg-surface p-4"
        onSubmit={submit}
      >
        <label className="block">
          Capture an idea
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What's on your mind?"
            aria-label="New inbox item"
          />
        </label>
        <label className="block">
          Notes (optional)
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </label>
        <button type="submit" className="btn btn-primary">
          Add
        </button>
      </form>
      {openItems.length === 0 && doneItems.length === 0 ? (
        <EmptyState>Inbox is empty. Capture anything on your mind — process it later.</EmptyState>
      ) : (
        <>
          {openItems.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {openItems.map((item) => (
                <ItemRow key={item.id} item={item} data={data} onClarify={setClarifying} />
              ))}
            </ul>
          )}
          {doneItems.length > 0 && (
            <>
              <h2 className="mt-6 mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
                Completed ({doneItems.length})
              </h2>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {doneItems.map((item) => (
                  <ItemRow key={item.id} item={item} data={data} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {clarifying && <ClarifyDialog item={clarifying} onClose={() => setClarifying(null)} />}
    </section>
  );
}

// ---- Generic list view --------------------------------------------------------

export function ListView({ list }: { list: ListId }) {
  const { data } = useGtd();
  const items = m.itemsInList(data, list);
  const [query, setQuery] = useState('');
  const [context, setContext] = useState<string>('');
  let shown = m.searchItems(items, query);
  if (list === 'next') {
    const open = m.openItems(shown);
    const ctxs = m.contexts(open);
    if (context) shown = m.byContext(shown, context);
    return (
      <ListSection title={LIST_NAMES[list]} items={shown} data={data}>
        {ctxs.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by context">
            <button
              type="button"
              className={`chip ${!context ? 'chip-active' : ''}`}
              onClick={() => setContext('')}
            >
              All
            </button>
            {ctxs.map((c) => (
              <button
                key={c}
                type="button"
                className={`chip ${context === c ? 'chip-active' : ''}`}
                aria-pressed={context === c}
                onClick={() => setContext(context === c ? '' : c)}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </ListSection>
    );
  }
  if (list === 'calendar') {
    shown = [...shown].sort((a, b) => (a.date ?? '') < (b.date ?? '') ? -1 : 1);
  }
  return (
    <ListSection title={LIST_NAMES[list]} items={shown} data={data}>
      <SearchBox value={query} onChange={setQuery} />
    </ListSection>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Search this list…"
      aria-label="Search this list"
      className="mb-3 max-w-[22rem]"
    />
  );
}

function ListSection({
  title,
  items,
  data,
  children,
}: {
  title: string;
  items: Item[];
  data: GtdData;
  children?: React.ReactNode;
}) {
  return (
    <section aria-labelledby="page-title">
      <h1 className="mb-4 mt-2 text-2xl font-bold">{title}</h1>
      {children}
      {items.length === 0 ? (
        <EmptyState>Nothing here yet.</EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {items.map((item) => (
            <ItemRow key={item.id} item={item} data={data} />
          ))}
        </ul>
      )}
    </section>
  );
}

// ---- Projects -----------------------------------------------------------------

export function ProjectsView() {
  const { data } = useGtd();
  const list = m.projects(data).sort((a, b) =>
    a.status === b.status ? a.title.localeCompare(b.title) : a.status === 'open' ? -1 : 1,
  );
  return (
    <section aria-labelledby="page-title">
      <h1 className="mb-4 mt-2 text-2xl font-bold">Projects</h1>
      <p className="text-muted">
        Create projects from the inbox clarify flow, or open a project to add actions.
      </p>
      {list.length === 0 ? (
        <EmptyState>No projects yet.</EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {list.map((p) => {
            const actions = m.projectActions(data, p.id);
            const openCount = actions.filter((a) => a.status === 'open').length;
            return (
              <ItemRow
                key={p.id}
                item={p}
                data={data}
                extra={<span className="self-center text-xs text-muted">{openCount} open</span>}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function ProjectDetailView({ id }: { id: string }) {
  const { data } = useGtd();
  const store = getStore();
  const project = m.findItem(data, id);
  const [actionTitle, setActionTitle] = useState('');
  const [editing, setEditing] = useState(false);
  if (!project || project.kind !== 'project') {
    return (
      <section>
        <h1 className="mb-4 mt-2 text-2xl font-bold">Project not found</h1>
        <button type="button" className="btn" onClick={() => navigate('projects')}>
          Back to projects
        </button>
      </section>
    );
  }
  const actions = m.projectActions(data, id);

  const addAction = (e: FormEvent) => {
    e.preventDefault();
    if (!actionTitle.trim()) return;
    store.update((d) => {
      const { data: d1, item } = m.capture(d, { title: actionTitle });
      return m.moveToList(d1, item.id, 'next', { projectId: id });
    });
    setActionTitle('');
  };

  return (
    <section aria-labelledby="page-title">
      <p>
        <a href="#/projects">← Projects</a>
      </p>
      <h1 className="mb-4 mt-2 text-2xl font-bold">{project.title}</h1>
      {project.outcome && <p className="-mt-3 text-muted">Desired outcome: {project.outcome}</p>}
      <div className="mb-6 flex flex-wrap gap-1.5">
        <button type="button" className="btn btn-small" onClick={() => setEditing(true)}>
          Edit project
        </button>
        <button
          type="button"
          className="btn btn-small"
          onClick={() => store.update((d) => m.completeItem(d, project.id))}
          disabled={project.status === 'done'}
        >
          Complete project
        </button>
        <button
          type="button"
          className="btn btn-small"
          onClick={() => store.update((d) => m.reopenItem(d, project.id))}
          disabled={project.status === 'open'}
        >
          Reopen
        </button>
      </div>
      <form className="mb-4 flex gap-2" onSubmit={addAction}>
        <input
          className="flex-1"
          value={actionTitle}
          onChange={(e) => setActionTitle(e.target.value)}
          placeholder="Add a next action to this project…"
          aria-label="Add a next action to this project"
        />
        <button type="submit" className="btn btn-primary">
          Add action
        </button>
      </form>
      {actions.length === 0 ? (
        <EmptyState>No actions yet. Every project needs at least one next action.</EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {actions.map((a) => (
            <ItemRow key={a.id} item={a} data={data} />
          ))}
        </ul>
      )}
      {editing && <EditItemDialog item={project} onClose={() => setEditing(false)} />}
    </section>
  );
}

// ---- Review --------------------------------------------------------------------

const STALE_DAYS = 14;

export function ReviewView() {
  const { data } = useGtd();
  const today = m.todayStr();
  const staleCutoff = new Date(Date.now() - STALE_DAYS * 86400_000).toISOString();

  const inboxCount = m.openItems(m.itemsInList(data, 'inbox')).length;
  const overdueWaiting = m
    .openItems(m.itemsInList(data, 'waiting'))
    .filter((i) => m.isOverdue(i, today));
  const upcoming = m
    .openItems(m.itemsInList(data, 'calendar'))
    .filter((i) => i.date && i.date >= today);
  const projectList = m.projects(data).filter((p) => p.status === 'open');
  const staleProjects = projectList.filter((p) => {
    const actions = m.projectActions(data, p.id).filter((a) => a.status === 'open');
    return actions.length === 0 || actions.every((a) => a.updatedAt < staleCutoff);
  });
  const somedayCount = m.openItems(m.itemsInList(data, 'someday')).length;
  const recentlyDone = data.items.filter(
    (i) => i.completedAt && i.completedAt >= new Date(Date.now() - 7 * 86400_000).toISOString(),
  );
  const trashCount = m.itemsInList(data, 'trash').length;
  const waitingCount = m.openItems(m.itemsInList(data, 'waiting')).length;
  const nextCount = m.openItems(m.itemsInList(data, 'next')).length;

  const rows: { done: boolean; label: string; detail?: string; link?: string }[] = [
    {
      done: inboxCount === 0,
      label: `Empty the inbox`,
      detail: inboxCount ? `${inboxCount} item(s) waiting to be clarified.` : 'Inbox is clear.',
      link: '#/inbox',
    },
    {
      done: nextCount > 0,
      label: 'Review Next Actions by context',
      detail: `${nextCount} open action(s).`,
      link: '#/next',
    },
    {
      done: overdueWaiting.length === 0,
      label: 'Check Waiting For follow-ups',
      detail: overdueWaiting.length
        ? `${overdueWaiting.length} overdue follow-up(s).`
        : `${waitingCount} waiting item(s), none overdue.`,
      link: '#/waiting',
    },
    {
      done: staleProjects.length === 0,
      label: 'Review projects for stalled work',
      detail: staleProjects.length
        ? `${staleProjects.length} project(s) with no fresh next action.`
        : `All ${projectList.length} project(s) have fresh next actions.`,
      link: '#/projects',
    },
    {
      done: upcoming.length > 0,
      label: 'Look at the calendar',
      detail: upcoming.length
        ? `${upcoming.length} dated item(s) coming up.`
        : 'No upcoming dated items.',
      link: '#/calendar',
    },
    {
      done: false,
      label: 'Revisit Someday / Maybe',
      detail: `${somedayCount} someday item(s) — promote or prune.`,
      link: '#/someday',
    },
    {
      done: false,
      label: 'Review completed items from the last week',
      detail: `${recentlyDone.length} item(s) completed.`,
    },
    {
      done: trashCount === 0,
      label: 'Empty the trash',
      detail: trashCount ? `${trashCount} item(s) in trash.` : 'Trash is empty.',
      link: '#/trash',
    },
  ];

  return (
    <section aria-labelledby="page-title">
      <h1 className="mb-4 mt-2 text-2xl font-bold">Weekly Review</h1>
      <p className="text-muted">
        Get clear, get current. Work through the checklist — items with issues are highlighted.
      </p>
      <ul className="mt-4 flex list-none flex-col gap-2 p-0">
        {rows.map((r) => (
          <li
            key={r.label}
            className={`flex gap-2.5 rounded-lg border border-line bg-surface px-3 py-2.5 ${
              r.done ? 'border-l-4 border-l-[#2da44e]' : 'border-l-4 border-l-danger'
            }`}
          >
            <span aria-hidden="true">{r.done ? '✓' : '•'}</span>
            <div>
              <p className="m-0 font-semibold">{r.label}</p>
              <p className="mt-0.5 text-sm text-muted">
                {r.detail} {r.link && <a href={r.link}>Open</a>}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---- Settings --------------------------------------------------------------------

export function SettingsView() {
  const { data, saveError, loadIssue } = useGtd();
  const store = getStore();
  const [importText, setImportText] = useState('');
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [message, setMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const counts = m.dataStats(data);
  const fileInput = useRef<HTMLInputElement>(null);

  const doExport = () => {
    const blob = new Blob([exportData(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `getdoner-backup-${m.todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const doImport = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseImport(importText);
    if (!parsed.ok) {
      setMessage(`Import failed: ${parsed.error}`);
      return;
    }
    const incoming = parsed.data!;
    if (mode === 'replace') {
      store.update((d) => replaceImport(d, incoming));
      setMessage(`Replaced all data with ${incoming.items.length} imported item(s).`);
    } else {
      let result!: { added: number; updated: number };
      store.update((d) => {
        const r = mergeImport(d, incoming);
        result = r;
        return r.data;
      });
      setMessage(`Merged: ${result.added} added, ${result.updated} updated.`);
    }
    setImportText('');
  };

  const readFile = (file: File) => {
    void file.text().then((t) => setImportText(t));
  };

  return (
    <section aria-labelledby="page-title">
      <h1 className="mb-4 mt-2 text-2xl font-bold">Settings &amp; Backup</h1>

      {saveError && (
        <p className="alert alert-error flex items-center justify-between gap-2" role="alert">
          <span>{saveError}</span>
          <button type="button" className="btn btn-small" onClick={() => store.clearSaveError()}>
            Dismiss
          </button>
        </p>
      )}
      {loadIssue && (
        <p className="alert alert-warn" role="alert">
          {loadIssue}
        </p>
      )}
      <p className="alert alert-info">
        Your data is stored only in this browser's local storage. Clearing browser data deletes it —
        export a backup regularly.
      </p>

      <h2 className="mt-6 mb-2 text-lg font-semibold">Storage status</h2>
      <ul className="flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-muted">
        {(Object.keys(counts) as ListId[]).map((k) => (
          <li key={k}>
            {LIST_NAMES[k]}: {counts[k]}
          </li>
        ))}
      </ul>

      <h2 className="mt-6 mb-2 text-lg font-semibold">Export</h2>
      <p className="text-muted">Download a formatted JSON backup of everything.</p>
      <button type="button" className="btn btn-primary mt-2" onClick={doExport}>
        Download backup
      </button>

      <h2 className="mt-6 mb-2 text-lg font-semibold">Import</h2>
      <form className="space-y-3" onSubmit={doImport}>
        <label className="block">
          Paste a backup, or choose a file
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])}
            ref={fileInput}
          />
        </label>
        <textarea
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          rows={6}
          placeholder='{"version": 1, "items": [...]}'
          aria-label="Backup JSON to import"
        />
        <fieldset className="p-2">
          <legend className="px-1">Import mode</legend>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="radio"
              name="mode"
              checked={mode === 'merge'}
              onChange={() => setMode('merge')}
            />{' '}
            Merge (keep existing items, newer wins)
          </label>
          <label className="ml-4 inline-flex items-center gap-1.5">
            <input
              type="radio"
              name="mode"
              checked={mode === 'replace'}
              onChange={() => setMode('replace')}
            />{' '}
            Replace all current data
          </label>
        </fieldset>
        <div className="flex justify-end gap-2">
          <button type="submit" className="btn btn-primary" disabled={!importText.trim()}>
            Import
          </button>
        </div>
      </form>
      {message && (
        <p className="alert alert-success" role="status">
          {message}
        </p>
      )}

      <h2 className="mt-6 mb-2 text-lg font-semibold">Agent tools (WebMCP)</h2>
      {webMcpStatus().supported ? (
        <p className="alert alert-success" role="status">
          WebMCP is active in this browser. Registered tools: {webMcpStatus().registered.join(', ')}.
        </p>
      ) : (
        <p className="alert alert-info" role="status">
          WebMCP is not available in this browser, so agent tools are not registered. This needs a
          Chrome version with the WebMCP flag or origin trial enabled. The app works normally
          without it.
        </p>
      )}

      <h2 className="mt-6 mb-2 text-lg font-semibold">Danger zone</h2>
      {confirmReset ? (
        <Modal title="Delete everything?" onClose={() => setConfirmReset(false)}>
          <p>This permanently erases all data in this browser. Export a backup first.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn" onClick={() => setConfirmReset(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger-solid"
              onClick={() => {
                store.reset();
                setConfirmReset(false);
                setMessage('All data erased.');
              }}
            >
              Erase everything
            </button>
          </div>
        </Modal>
      ) : (
        <ConfirmButton onConfirm={() => setConfirmReset(true)}>Erase all data…</ConfirmButton>
      )}
    </section>
  );
}

// ---- About ------------------------------------------------------------------------

const REPO_URL = 'https://github.com/buchenberg/getdoner';
const PLAN_URL = `${REPO_URL}/blob/main/docs/gtd-app-plan.md`;

export function AboutView() {
  return (
    <section aria-labelledby="page-title">
      <h1 className="mb-4 mt-2 text-2xl font-bold">About getdoner</h1>

      <p className="mb-6">
        getdoner is a single-user, client-only app for practicing{' '}
        <a href="https://gettingthingsdone.com/">Getting Things Done</a>. Capture everything into
        the inbox, clarify each item into the right list, work your next actions, and review
        weekly.
      </p>

      <h2 className="mt-6 mb-2 text-lg font-semibold">The workflow</h2>
      <ul className="list-disc pl-6">
        <li>
          <strong>Capture</strong> anything on your mind into the inbox.
        </li>
        <li>
          <strong>Clarify</strong>: is it actionable? One step? Someone else's? The clarify flow
          moves it to Next Actions, a Project, Waiting For, Someday/Maybe, Reference, or Trash.
        </li>
        <li>
          <strong>Organize</strong> next actions with contexts like <code>@computer</code> or{' '}
          <code>@errands</code>; park dated items on the calendar; track delegated work in
          Waiting For with follow-up dates.
        </li>
        <li>
          <strong>Review</strong> weekly: the guided checklist covers every list, stalled projects,
          and overdue follow-ups.
        </li>
      </ul>

      <h2 className="mt-6 mb-2 text-lg font-semibold">Where your data lives</h2>
      <p>
        Entirely in this browser's local storage. There is no backend, no account, and no tracking —
        which also means no sync across devices, and clearing browser data deletes everything.
        Export a backup regularly from <a href="#/settings">Settings</a>.
      </p>

      <h2 className="mt-6 mb-2 text-lg font-semibold">Agent tools (WebMCP)</h2>
      <p>
        In a browser with <a href="https://developer.chrome.com/docs/ai/webmcp/">WebMCP</a> enabled,
        this app registers tools (capture, list, complete, create project, move, review) that
        browser-based AI agents can use to work your lists. It is a progressive enhancement: the
        app is fully functional without it. Status is shown in{' '}
        <a href="#/settings">Settings</a>.
      </p>

      <h2 className="mt-6 mb-2 text-lg font-semibold">Built with</h2>
      <p>
        React 18, TypeScript, Vite, and Tailwind CSS. The GTD domain logic (model, storage,
        backup) is framework-free and tested with Vitest. Development notes live in the{' '}
        <a href={REPO_URL}>GitHub repository</a>, and the original design plan is on GitHub at{' '}
        <a href={PLAN_URL}>docs/gtd-app-plan.md</a>.
      </p>
    </section>
  );
}

// ---- Route dispatcher -------------------------------------------------------------

export function RouteView({ route }: { route: Route }) {
  switch (route.page) {
    case 'inbox':
      return <InboxView />;
    case 'next':
      return <ListView list="next" />;
    case 'projects':
      return <ProjectsView />;
    case 'project':
      return <ProjectDetailView id={route.id} />;
    case 'waiting':
      return <ListView list="waiting" />;
    case 'someday':
      return <ListView list="someday" />;
    case 'calendar':
      return <ListView list="calendar" />;
    case 'reference':
      return <ListView list="reference" />;
    case 'trash':
      return <ListView list="trash" />;
    case 'review':
      return <ReviewView />;
    case 'settings':
      return <SettingsView />;
    case 'about':
      return <AboutView />;
  }
}
