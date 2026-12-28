import { afterEach, expect, it } from 'vitest';
import { type Asked, lacks } from './needs';

const at = Array.prototype.at;
afterEach(() => {
  Object.defineProperty(Array.prototype, 'at', { configurable: true, writable: true, value: at });
});

/** A browser that says yes to every style but those that name one of these words. */
const browser = (...without: string[]): Asked => ({
  CSS: { supports: (query) => !without.some((word) => query.includes(word)) },
});

it('a browser of today lacks nothing', () => {
  expect(lacks(browser())).toEqual([]);
});

it('a second generation Chromecast, Chrome 90, is asked and lacks it all', () => {
  Reflect.deleteProperty(Array.prototype, 'at');
  const old = browser('oklch', 'color-mix', 'round', 'container', ':has', 'translate');
  expect(lacks(old)).toEqual([
    'Array.prototype.at',
    'oklch()',
    'color-mix()',
    'round()',
    'container queries',
    ':has()',
    'translate',
  ]);
});

it.each(['oklch', 'color-mix', 'round', 'container', ':has', 'translate'])(
  'one thing missing is enough: %s',
  (word) => {
    expect(lacks(browser(word))).toHaveLength(1);
  },
);

it('without .at() alone, too', () => {
  Reflect.deleteProperty(Array.prototype, 'at');
  expect(lacks(browser())).toEqual(['Array.prototype.at']);
});

it('a browser that cannot be asked about styles gets the plain card', () => {
  expect(lacks({})).toHaveLength(6);
});
