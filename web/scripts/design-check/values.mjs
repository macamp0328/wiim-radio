// Colours and type sizes written by hand in a stylesheet instead of taken from the tokens. A
// report, not a fault: a line that says why in a comment holding "not a token" is left out.
import { globSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\((?!from)[^()]*\)/gi;
const SIZE = /(?:font-size:\s*|font:[^;]*?\s)(\d*\.?\d+px)/g;

export function valuesReport(web, full) {
  const src = join(web, 'src');
  const tokens = readFileSync(join(src, 'theme/tokens.css'), 'utf8');
  const named = new Map(
    [...tokens.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [
      value.trim().toLowerCase(),
      name,
    ]),
  );
  const found = [];
  for (const file of globSync('**/*.css', { cwd: src }).sort()) {
    if (file === 'theme/tokens.css' || file.endsWith('bench.css')) continue;
    // Comments keep their line, so numbers stay right and a colour named in one is not counted.
    const text = readFileSync(join(src, file), 'utf8');
    const lines = text.split('\n');
    const bare = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).split('\n');
    bare.forEach((line, i) => {
      if (/not a token/i.test(`${lines[i - 1] ?? ''}${lines[i]}`)) return;
      const at = `${relative(web, join(src, file))}:${i + 1}`;
      for (const [value] of line.matchAll(COLOUR)) {
        const token = named.get(value.toLowerCase());
        found.push({ at, kind: 'colour', value, token });
      }
      for (const [, value] of line.matchAll(SIZE)) {
        found.push({ at, kind: 'type size', value, token: named.get(value) });
      }
    });
  }
  const count = (kind) => found.filter((f) => f.kind === kind).length;
  if (full) {
    for (const f of found)
      console.log(
        `${f.kind.padEnd(10)} ${f.value.padEnd(26)} ${f.at}${f.token ? `  is ${f.token}` : ''}`,
      );
  }
  console.log(
    `values: ${count('colour')} colours and ${count('type size')} type sizes are not tokens${full ? '' : ' (--values lists them)'}`,
  );
}
