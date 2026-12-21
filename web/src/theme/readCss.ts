import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Every stylesheet under src/, by path from src/. For tests that guard rules about the CSS itself. */
export function readCss(): Record<string, string> {
  const src = join(import.meta.dirname, '..');
  const out: Record<string, string> = {};
  for (const entry of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
    if (entry.endsWith('.css')) out[entry] = readFileSync(join(src, entry), 'utf8');
  }
  return out;
}
