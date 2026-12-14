import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { type GtdData, type Item, type ListId } from '../domain/types';
import * as m from '../domain/model';
import { getStore, navigate } from './hooks';

// ---- Small shared pieces ----------------------------------------------------

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="empty text-muted">{children}</p>;
}

export function ConfirmButton({
  onConfirm,
  children,
  title,
}: {
  onConfirm: () => void;
  children: ReactNode;
  title?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  if (!armed) {
    return (
      <button type="button" className="btn btn-danger" title={title} onClick={() => setArmed(true)}>
        {children}
      </button>
    );
  }
  return (
    <span className="inline-flex gap-1.5">
      <button type="button" className="btn btn-danger-solid" onClick={onConfirm}>
        Confirm
      </button>
      <button type="button" className="btn" onClick={() => setArmed(false)}>
        Cancel
      </button>
    </span>
  );
}

/** Lightweight accessible modal dialog. */
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('input, textarea, select, button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-10 flex items-center justify-center bg-black/45 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-auto rounded-xl border border-line bg-bg p-4 px-5"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
      >
        <header className="mb-2 flex items-center justify-between">
          <h2 className="m-0 text-lg font-semibold">{title}</h2>
          <button type="button" className="btn" aria-label="Close dialog" onClick={onClose}>
            ×
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

export const LIST_NAMES: Record<ListId, string> = {
  inbox: 'Inbox',
  next: 'Next Actions',
  waiting: 'Waiting For',
  someday: 'Someday / Maybe',
  calendar: 'Calendar',
  reference: 'Reference',
  trash: 'Trash',
};

// ---- Item row ---------------------------------------------------------------

function metaParts(item: Item, data: GtdData): string[] {
  const parts: string[] = [];
  if (item.context) parts.push(item.context);
  if (item.owner) parts.push(`owner: ${item.owner}`);
  if (item.followUpDate) parts.push(`follow up ${item.followUpDate}`);
  if (item.date) parts.push(item.date);
  if (item.projectId) {
    const p = m.findItem(data, item.projectId);
    if (p) parts.push(`project: ${p.title}`);
  }
  if (item.kind === 'project' && item.outcome) parts.push(`outcome: ${item.outcome}`);
  if (item.status === 'done') parts.push('done');
  return parts;
}

export function ItemRow({
  item,
  data,
  onClarify,
  extra,
}: {
  item: Item;
  data: GtdData;
  onClarify?: (item: Item) => void;
  extra?: ReactNode;
}) {
  const store = getStore();
  const [editing, setEditing] = useState(false);
  const overdue = m.isOverdue(item);
  return (
    <li
      className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 ${
        overdue ? 'border-danger bg-surface' : 'border-line bg-surface'
      }`}
    >
      <input
        type="checkbox"
        className="mt-1"
        checked={item.status === 'done'}
        aria-label={item.status === 'done' ? `Reopen ${item.title}` : `Complete ${item.title}`}
        onChange={() =>
          store.update((d) =>
            item.status === 'done' ? m.reopenItem(d, item.id) : m.completeItem(d, item.id),
          )
        }
      />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          className={`text-left font-medium ${
            item.status === 'done' ? 'text-muted line-through' : 'text-ink'
          } hover:text-accent`}
          onClick={() =>
            item.kind === 'project' ? navigate(`projects/${item.id}`) : setEditing(true)
          }
        >
          {item.title}
        </button>
        {item.notes && <p className="mt-0.5 whitespace-pre-wrap text-sm">{item.notes}</p>}
        {metaParts(item, data).length > 0 && (
          <p className="mt-0.5 text-xs text-muted">{metaParts(item, data).join(' · ')}</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 max-md:w-full max-md:justify-end">
        {extra}
        {onClarify && (
          <button type="button" className="btn btn-small" onClick={() => onClarify(item)}>
            Clarify
          </button>
        )}
        <button type="button" className="btn btn-small" onClick={() => setEditing(true)}>
          Edit
        </button>
        {item.list === 'trash' ? (
          <>
            <button
              type="button"
              className="btn btn-small"
              onClick={() => store.update((d) => m.restoreItem(d, item.id))}
            >
              Restore
            </button>
            <ConfirmButton
              title={`Permanently delete ${item.title}`}
              onConfirm={() => store.update((d) => m.purgeItem(d, item.id))}
            >
              Delete forever
            </ConfirmButton>
          </>
        ) : (
          <button
            type="button"
            className="btn btn-small btn-danger"
            title={`Move ${item.title} to trash`}
            onClick={() => store.update((d) => m.trashItem(d, item.id))}
          >
            Trash
          </button>
        )}
      </div>
      {editing && <EditItemDialog item={item} onClose={() => setEditing(false)} />}
    </li>
  );
}

// ---- Edit dialog ------------------------------------------------------------

export function EditItemDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const store = getStore();
  const [title, setTitle] = useState(item.title);
  const [notes, setNotes] = useState(item.notes);
  const [context, setContext] = useState(item.context ?? '');
  const [owner, setOwner] = useState(item.owner ?? '');
  const [followUpDate, setFollowUpDate] = useState(item.followUpDate ?? '');
  const [date, setDate] = useState(item.date ?? '');
  const [outcome, setOutcome] = useState(item.outcome ?? '');
  const data = store.getSnapshot().data;
  const projectList = m.projects(data).filter((p) => p.id !== item.id);
  const [projectId, setProjectId] = useState(item.projectId ?? '');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    store.update((d) =>
      m.updateItem(d, item.id, {
        title,
        notes,
        context,
        owner,
        followUpDate,
        date,
        outcome,
        projectId: projectId || null,
      }),
    );
    onClose();
  };

  return (
    <Modal title="Edit item" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label className="block">
          Notes
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        </label>
        {item.kind === 'action' && item.list === 'next' && (
          <>
            <label className="block">
              Context (e.g. @computer)
              <input value={context} onChange={(e) => setContext(e.target.value)} />
            </label>
            <label className="block">
              Project
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">— none —</option>
                {projectList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {item.list === 'waiting' && (
          <>
            <label className="block">
              Owner
              <input value={owner} onChange={(e) => setOwner(e.target.value)} />
            </label>
            <label className="block">
              Follow up on
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </label>
          </>
        )}
        {item.list === 'calendar' && (
          <label className="block">
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        )}
        {item.kind === 'project' && (
          <label className="block">
            Desired outcome
            <input value={outcome} onChange={(e) => setOutcome(e.target.value)} />
          </label>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
