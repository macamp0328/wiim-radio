import { describe, expect, it } from 'vitest';
import { apiMode } from './index';

describe('api mode', () => {
  it('is live outside the dev server, where the page is served by a dashboard', () => {
    expect(apiMode).toBe('live');
  });
});
