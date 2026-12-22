import { describe, expect, it } from 'vitest';
import { features, slots } from './features';

// The floor every feature session stands on: each folder under src/features/ is mounted by the
// shell and brings its own bench page and its own tests, so no two sessions ever share a file.
const files = import.meta.glob(
  ['../features/*/index.tsx', '../features/*/bench.tsx', '../features/*/*.test.tsx'],
  {
    eager: false,
  },
);
const folders = [...new Set(Object.keys(files).map((path) => path.split('/')[2]))].sort();

describe('feature folders', () => {
  it('are the fourteen the shell mounts', () => {
    expect(folders).toHaveLength(Object.keys(features).length);
    expect(Object.keys(features)).toHaveLength(14);
  });

  it.each(folders)('%s has index.tsx, bench.tsx and its own test', (folder) => {
    expect(files[`../features/${folder}/index.tsx`]).toBeDefined();
    expect(files[`../features/${folder}/bench.tsx`]).toBeDefined();
    expect(
      Object.keys(files).some(
        (p) => p.startsWith(`../features/${folder}/`) && p.endsWith('.test.tsx'),
      ),
    ).toBe(true);
  });
});

describe('named slots', () => {
  it('are the two header pieces that belong to features: the More key and the switch', () => {
    expect(Object.keys(slots).sort()).toEqual(['moreKey', 'playerSwitch']);
    expect(typeof slots.moreKey).toBe('function');
    expect(typeof slots.playerSwitch).toBe('function');
  });
});
