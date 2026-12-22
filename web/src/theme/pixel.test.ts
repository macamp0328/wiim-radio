import { afterEach, describe, expect, it, vi } from 'vitest';
import { watchPixelRatio } from './pixel';

const dpr = () => document.documentElement.style.getPropertyValue('--dpr');

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('style');
});

describe('the pixel ratio the lines are rounded with', () => {
  it('is on <html>, and follows a move to another display until it is stopped', () => {
    const asked: Array<{ query: string; change: (() => void) | null }> = [];
    vi.stubGlobal('devicePixelRatio', 2.625);
    vi.stubGlobal('matchMedia', (query: string) => {
      const entry = { query, change: null as (() => void) | null };
      asked.push(entry);
      return {
        addEventListener: (_: string, f: () => void) => {
          entry.change = f;
        },
        removeEventListener: () => {
          entry.change = null;
        },
      };
    });
    const stop = watchPixelRatio();
    expect(dpr()).toBe('2.625');
    expect(asked[0]?.query).toBe('(resolution: 2.625dppx)');

    vi.stubGlobal('devicePixelRatio', 3.5);
    asked[0]?.change?.();
    expect(dpr()).toBe('3.5');
    expect(asked[0]?.change).toBeNull();
    expect(asked[1]?.query).toBe('(resolution: 3.5dppx)');

    stop();
    expect(asked[1]?.change).toBeNull();
  });

  it('does without matchMedia', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    vi.stubGlobal('matchMedia', undefined);
    watchPixelRatio()();
    expect(dpr()).toBe('3');
  });
});
