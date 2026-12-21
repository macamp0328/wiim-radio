import type { BenchPage } from './types';

export interface FoundBench extends BenchPage {
  id: string;
  path: string;
}

// The bench finds a piece's page by where it lives, so there is no list to edit:
//   src/features/<name>/bench.tsx   id "<name>"
//   src/theme/**/bench.tsx          id "theme" or "theme-<folder>"
const modules = import.meta.glob<{ default: BenchPage }>(
  ['../features/*/bench.tsx', '../theme/**/bench.tsx'],
  { eager: true },
);

export function benchId(path: string): string {
  const parts = path
    .replace(/^\.\.\//, '')
    .replace(/\/bench\.tsx$/, '')
    .split('/');
  return parts[0] === 'features' ? parts.slice(1).join('-') : parts.join('-');
}

export const benchPages: FoundBench[] = Object.entries(modules)
  .map(([path, mod]) => ({ ...mod.default, id: benchId(path), path }))
  .sort((a, b) => a.id.localeCompare(b.id));
