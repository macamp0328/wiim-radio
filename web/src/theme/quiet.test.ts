import { expect, it } from 'vitest';
import { readCss } from './readCss';

// What moves in the background takes turns on one clock (--quiet), so that a small thing happens at a time: a note
// leaves the face, a ring its city, and the listener's dot answers. Miles found all of it at once too busy (28 Dec 2026).
const css = readCss();
const of = (path: string) => css[path] ?? '';

/** The per cents of its round in which a film shows anything: from the last 0 before it to the first 0 after. */
function turn(path: string, name: string): [from: number, to: number] {
  const film = of(path).match(new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
  const stands = [...film.matchAll(/([\d%,\s]+)\{([^}]*)\}/g)].flatMap(([, when = '', what = '']) =>
    [...when.matchAll(/(\d+)%/g)].map(([, at]) => ({
      at: Number(at),
      shows: Number(what.match(/opacity: ([\d.]+)/)?.[1]) > 0,
    })),
  );
  const seen = stands.filter((s) => s.shows).map((s) => s.at);
  const dark = stands.filter((s) => !s.shows).map((s) => s.at);
  return [
    Math.max(...dark.filter((at) => at < Math.min(...seen))),
    Math.min(...dark.filter((at) => at > Math.max(...seen))),
  ];
}

const SAVER = 'features/screensaver/screensaver.css';
const MAP = 'features/map/map.css';
const YOU = 'features/map/you.css';

it.each([
  [SAVER, 'saver-note'],
  [SAVER, 'saver-rings'],
  [MAP, 'map-ping'],
  [YOU, 'you-glow'],
])('%s: %s goes by the one clock, with no delay of its own', (path, name) => {
  expect(of(path)).toMatch(new RegExp(`animation: ${name} var\\(--quiet\\) [a-z-]+ infinite;`));
});

it('takes turns: the note, the ring, the dot, and a rest', () => {
  const note = turn(SAVER, 'saver-note');
  const ring = turn(SAVER, 'saver-rings');
  const dot = turn(YOU, 'you-answer');
  expect(note[0]).toBe(0);
  expect(ring[0]).toBeGreaterThan(note[0]);
  expect(ring[1]).toBeGreaterThan(note[1]);
  // The dot answers when the ring has gone out, and not before.
  expect(dot[0]).toBeGreaterThanOrEqual(ring[1]);
  expect(dot[1]).toBeLessThan(90);
  expect(turn(MAP, 'map-ping')).toEqual(ring);
  expect(turn(YOU, 'you-glow')).toEqual(dot);
});
