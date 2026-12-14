import { describe, expect, it } from 'vitest';
import { parseHash } from '../src/ui/hooks';

describe('hash route parsing', () => {
  it('routes each page', () => {
    expect(parseHash('')).toEqual({ page: 'inbox' });
    expect(parseHash('#/')).toEqual({ page: 'inbox' });
    expect(parseHash('#/inbox')).toEqual({ page: 'inbox' });
    expect(parseHash('#/next')).toEqual({ page: 'next' });
    expect(parseHash('#/projects')).toEqual({ page: 'projects' });
    expect(parseHash('#/projects/abc-123')).toEqual({ page: 'project', id: 'abc-123' });
    expect(parseHash('#/waiting')).toEqual({ page: 'waiting' });
    expect(parseHash('#/someday')).toEqual({ page: 'someday' });
    expect(parseHash('#/calendar')).toEqual({ page: 'calendar' });
    expect(parseHash('#/reference')).toEqual({ page: 'reference' });
    expect(parseHash('#/trash')).toEqual({ page: 'trash' });
    expect(parseHash('#/review')).toEqual({ page: 'review' });
    expect(parseHash('#/settings')).toEqual({ page: 'settings' });
    expect(parseHash('#/about')).toEqual({ page: 'about' });
  });

  it('falls back to the inbox for unknown routes', () => {
    expect(parseHash('#/nonsense')).toEqual({ page: 'inbox' });
  });
});
