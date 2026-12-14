import { useState, type ReactNode } from 'react';
import { type ListId } from './domain/types';
import * as m from './domain/model';
import { getStore, useGtd, useRoute } from './ui/hooks';
import { RouteView } from './ui/views';

const NAV: { path: string; label: string; list?: ListId }[] = [
  { path: 'inbox', label: 'Inbox', list: 'inbox' },
  { path: 'next', label: 'Next Actions', list: 'next' },
  { path: 'projects', label: 'Projects' },
  { path: 'waiting', label: 'Waiting For', list: 'waiting' },
  { path: 'calendar', label: 'Calendar', list: 'calendar' },
  { path: 'someday', label: 'Someday / Maybe', list: 'someday' },
  { path: 'reference', label: 'Reference', list: 'reference' },
  { path: 'trash', label: 'Trash', list: 'trash' },
];

function NavLink({
  href,
  active,
  count,
  onNavigate,
  children,
}: {
  href: string;
  active: boolean;
  count?: number;
  onNavigate: () => void;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center justify-between gap-2 rounded-md px-3 py-1.5 text-ink no-underline ${
        active ? 'bg-bg font-semibold' : ''
      }`}
    >
      {children}
      {count !== undefined && count > 0 && (
        <span className="rounded-full bg-accent px-1.5 text-center text-xs text-accent-ink">
          {count}
        </span>
      )}
    </a>
  );
}

export default function App() {
  const route = useRoute();
  const { data, saveError, loadIssue } = useGtd();
  const store = getStore();
  const counts = m.dataStats(data);
  const current = route.page === 'project' ? 'projects' : route.page;
  const [navOpen, setNavOpen] = useState(false);
  const closeNav = () => setNavOpen(false);

  return (
    <div className="min-h-screen md:flex">
      <a
        className="absolute -left-[999px] top-0 z-50 bg-surface px-4 py-2 focus:left-0"
        href="#main"
      >
        Skip to content
      </a>
      {navOpen && (
        <div
          className="fixed inset-0 z-10 bg-black/40 md:hidden"
          aria-hidden="true"
          onClick={closeNav}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-20 flex w-60 transform flex-col overflow-y-auto border-r border-line bg-surface p-3 transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          navOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-3 py-1">
          <a className="text-xl font-bold text-ink no-underline" href="#/inbox" onClick={closeNav}>
            getdoner
          </a>
          <button type="button" className="btn md:hidden" aria-label="Close menu" onClick={closeNav}>
            ×
          </button>
        </div>
        <nav aria-label="Main" className="main-nav mt-2 flex flex-col gap-0.5">
          {NAV.map((n) => (
            <NavLink
              key={n.path}
              href={`#/${n.path}`}
              active={current === n.path}
              count={n.list ? counts[n.list] : undefined}
              onNavigate={closeNav}
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
        <nav
          aria-label="Tools"
          className="mt-auto flex flex-col gap-0.5 border-t border-line pt-2"
        >
          <NavLink href="#/review" active={current === 'review'} onNavigate={closeNav}>
            Review
          </NavLink>
          <NavLink href="#/settings" active={current === 'settings'} onNavigate={closeNav}>
            Settings
          </NavLink>
          <NavLink href="#/about" active={current === 'about'} onNavigate={closeNav}>
            About
          </NavLink>
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-2 border-b border-line p-3 md:hidden">
          <button
            type="button"
            className="btn"
            aria-label="Open menu"
            aria-expanded={navOpen}
            onClick={() => setNavOpen(true)}
          >
            Menu
          </button>
          <a className="text-xl font-bold text-ink no-underline" href="#/inbox">
            getdoner
          </a>
        </header>
        <main id="main" className="mx-auto max-w-3xl px-4 pb-16 pt-4">
          {(saveError || loadIssue) && (
            <div
              className="alert alert-error mb-3 flex items-center justify-between gap-2"
              role="alert"
            >
              {saveError ?? loadIssue}
              {saveError && (
                <button type="button" className="btn btn-small" onClick={() => store.clearSaveError()}>
                  Dismiss
                </button>
              )}
            </div>
          )}
          <RouteView route={route} />
        </main>
      </div>
    </div>
  );
}
