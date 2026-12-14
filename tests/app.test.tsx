import { beforeAll, describe, expect, it } from 'vitest';
import { StrictMode, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { GtdStore } from '../src/domain/store';
import { LocalStorageRepository, MemoryStorage } from '../src/domain/storage';
import { setStore } from '../src/ui/hooks';
import App from '../src/App';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('app shell smoke test', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeAll(() => {
    setStore(new GtdStore(new LocalStorageRepository(new MemoryStorage())));
    location.hash = '#/inbox';
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  it('renders the inbox view with nav and capture form', async () => {
    await act(async () => {
      root.render(
        <StrictMode>
          <App />
        </StrictMode>,
      );
    });

    const heading = container.querySelector('h1');
    expect(heading?.textContent).toBe('Inbox');
    const nav = container.querySelector('nav.main-nav');
    expect(nav?.textContent).toContain('Next Actions');
    expect(nav?.textContent).toContain('Someday / Maybe');
    const input = container.querySelector<HTMLInputElement>('input[aria-label="New inbox item"]');
    expect(input).not.toBeNull();
    expect(container.querySelector('.empty')?.textContent).toMatch(/Inbox is empty/i);
  });
});
