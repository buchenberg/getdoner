import { type FormEvent, useState } from 'react';
import { type GtdData, type Item } from '../domain/types';
import * as m from '../domain/model';
import { getStore } from './hooks';
import { Modal } from './components';

/**
 * Guided clarify flow per the GTD plan:
 * actionable? -> one step? -> someone else's? -> next action / project /
 * waiting for, or straight to someday/reference/trash.
 */
export function ClarifyDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const store = getStore();
  const [step, setStep] = useState<'actionable' | 'oneStep' | 'owner' | 'done'>('actionable');
  const [context, setContext] = useState('');
  const [date, setDate] = useState('');
  const [outcome, setOutcome] = useState('');
  const [firstAction, setFirstAction] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [saved, setSaved] = useState<string | null>(null);

  const go = (label: string, transform: (d: GtdData) => GtdData) => {
    store.update(transform);
    setSaved(label);
  };

  if (saved) {
    return (
      <Modal title={`Clarify: ${item.title}`} onClose={onClose}>
        <p>Moved to {saved}.</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </Modal>
    );
  }

  const footerCancel = (
    <div className="mt-3 flex justify-end gap-2">
      <button type="button" className="btn" onClick={onClose}>
        Cancel
      </button>
    </div>
  );

  if (step === 'actionable') {
    return (
      <Modal title={`Clarify: ${item.title}`} onClose={onClose}>
        <p className="font-semibold">Is it actionable?</p>
        <div className="mt-2 mb-3 flex flex-col gap-2">
          <button type="button" className="btn btn-primary" onClick={() => setStep('oneStep')}>
            Yes, it's actionable
          </button>
          <button type="button" className="btn" onClick={() => setStep('owner')}>
            No — but useful someday
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => go('Someday / Maybe', (d) => m.moveToList(d, item.id, 'someday'))}
          >
            No — someday / maybe
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => go('Reference', (d) => m.moveToList(d, item.id, 'reference'))}
          >
            No — reference
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => go('Trash', (d) => m.trashItem(d, item.id))}
          >
            No — trash
          </button>
        </div>
      </Modal>
    );
  }

  if (step === 'oneStep') {
    return (
      <Modal title={`Clarify: ${item.title}`} onClose={onClose}>
        <p className="font-semibold">Can it be done in one step?</p>
        <div className="mt-2 mb-3 flex flex-col gap-2">
          <button type="button" className="btn btn-primary" onClick={() => setStep('owner')}>
            Yes, one step
          </button>
          <form
            className="mt-3 space-y-3 border-t border-line pt-3"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (!firstAction.trim()) return;
              store.update((d) =>
                m.clarifyToProject(d, item.id, {
                  outcome,
                  firstActionTitle: firstAction,
                  context: context || undefined,
                }).data,
              );
              setSaved('a new project with its first next action');
            }}
          >
            <p>No — it needs a project. Give it a first next action:</p>
            <label className="block">
              Desired outcome
              <input value={outcome} onChange={(e) => setOutcome(e.target.value)} />
            </label>
            <label className="block">
              First next action
              <input
                value={firstAction}
                onChange={(e) => setFirstAction(e.target.value)}
                required
                placeholder="e.g. Draft outline"
              />
            </label>
            <label className="block">
              Context (e.g. @computer)
              <input value={context} onChange={(e) => setContext(e.target.value)} />
            </label>
            <button type="submit" className="btn btn-primary">
              Create project + action
            </button>
          </form>
        </div>
        {footerCancel}
      </Modal>
    );
  }

  if (step === 'owner') {
    return (
      <Modal title={`Clarify: ${item.title}`} onClose={onClose}>
        <p className="font-semibold">Does someone else own it?</p>
        <div className="mt-2 mb-3 flex flex-col gap-2">
          <button type="button" className="btn btn-primary" onClick={() => setStep('done')}>
            No, it's mine
          </button>
          <form
            className="mt-3 space-y-3 border-t border-line pt-3"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (!ownerName.trim()) return;
              store.update((d) =>
                m.moveToList(d, item.id, 'waiting', { owner: ownerName, followUpDate: followUp }),
              );
              setSaved('Waiting For');
            }}
          >
            <p>Yes — park it in Waiting For:</p>
            <label className="block">
              Who owns it
              <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
            </label>
            <label className="block">
              Follow up on
              <input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
            </label>
            <button type="submit" className="btn btn-primary">
              Move to Waiting For
            </button>
          </form>
        </div>
        {footerCancel}
      </Modal>
    );
  }

  // step === 'done': it's a next action
  const submit = (e: FormEvent) => {
    e.preventDefault();
    store.update((d) => m.moveToList(d, item.id, 'next', { context, date }));
    setSaved('Next Actions');
  };
  return (
    <Modal title={`Clarify: ${item.title}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={submit}>
        <p className="font-semibold">Make it a next action.</p>
        <label className="block">
          Context (e.g. @computer)
          <input value={context} onChange={(e) => setContext(e.target.value)} />
        </label>
        <label className="block">
          Date (optional — shows on the item)
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Move to Next Actions
          </button>
        </div>
      </form>
    </Modal>
  );
}
