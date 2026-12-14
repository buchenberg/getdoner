import { describe, expect, it } from 'vitest';
import { StrictMode, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { GtdStore } from '../src/domain/store';
import { LocalStorageRepository, MemoryStorage } from '../src/domain/storage';
import * as m from '../src/domain/model';
import { setStore } from '../src/ui/hooks';
import { InboxView } from '../src/ui/views';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('inbox completed items stay visible', () => {
  it('shows completed inbox items in a completed section', async () => {
    const store = new GtdStore(new LocalStorageRepository(new MemoryStorage()));
    store.update((d) => m.capture(d, { title: 'Open item' }).data);
    store.update((d) => {
      const { data, item } = m.capture(d, { title: 'Done item' });
      return m.completeItem(data, item.id);
    });
    setStore(store);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root: Root = createRoot(container);
    await act(async () => {
      root.render(
        <StrictMode>
          <InboxView />
        </StrictMode>,
      );
    });

    expect(container.textContent).toContain('Open item');
    expect(container.textContent).toContain('Done item');
    expect(container.textContent).toMatch(/Completed \(1\)/);
    const doneTitle = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Done item',
    );
    expect(doneTitle?.className).toContain('line-through');
    root.unmount();
    container.remove();
  });
});
