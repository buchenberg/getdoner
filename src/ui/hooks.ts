import { useEffect, useState, useSyncExternalStore } from 'react';
import { GtdStore, type StoreSnapshot } from '../domain/store';

let theStore: GtdStore | null = null;

export function getStore(): GtdStore {
  if (!theStore) theStore = new GtdStore();
  return theStore;
}

/** Test seam: inject a store backed by a memory repository. */
export function setStore(s: GtdStore): void {
  theStore = s;
}

export function useGtd(): StoreSnapshot {
  const store = getStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

// ---- Hash router -----------------------------------------------------------

export type Route =
  | { page: 'inbox' }
  | { page: 'next' }
  | { page: 'projects' }
  | { page: 'project'; id: string }
  | { page: 'waiting' }
  | { page: 'someday' }
  | { page: 'calendar' }
  | { page: 'reference' }
  | { page: 'trash' }
  | { page: 'review' }
  | { page: 'settings' }
  | { page: 'about' };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').split('?')[0];
  const [seg, id] = path.split('/');
  switch (seg) {
    case '':
    case 'inbox':
      return { page: 'inbox' };
    case 'next':
      return { page: 'next' };
    case 'projects':
      return id ? { page: 'project', id } : { page: 'projects' };
    case 'waiting':
      return { page: 'waiting' };
    case 'someday':
      return { page: 'someday' };
    case 'calendar':
      return { page: 'calendar' };
    case 'reference':
      return { page: 'reference' };
    case 'trash':
      return { page: 'trash' };
    case 'review':
      return { page: 'review' };
    case 'settings':
      return { page: 'settings' };
    case 'about':
      return { page: 'about' };
    default:
      return { page: 'inbox' };
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function navigate(path: string): void {
  location.hash = `#/${path.replace(/^\//, '')}`;
}
