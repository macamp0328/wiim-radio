// The built page carries other people's code and fonts, and their licenses ask for their text to travel
// with every copy. This writes THIRD-PARTY-NOTICES.txt into the build, from what the build really holds:
// every package any script takes a module from, and every font in src/theme/fonts. The build stops when
// one of them has no license text, so a new dependency or font cannot ship without its notice.
// A package pulled in only by a CSS `@import` is not a module of any script and would be missed.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

export const NOTICES = 'THIRD-PARTY-NOTICES.txt';
/** The TV's page is a build of its own, in the same folder (vite.config.ts). */
export const TV_NOTICES = 'THIRD-PARTY-NOTICES-TV.txt';

const FONT = /\.(woff2?|ttf|otf)$/;
const OFL = /-OFL\.txt$/;

// Which package a bundled module came from, and where that package is. `null` for the page's own files.
// Vite and Rolldown add small helpers of their own, under made-up names that start with a NUL.
export function packageOf(id: string, root: string): { name: string; dir: string } | null {
  if (id.startsWith('\0')) {
    const tool = /^\0(vite|rolldown)\//.exec(id)?.[1];
    if (tool) return { name: tool, dir: `${root}/node_modules/${tool}` };
  }
  const found = /^\0?(.*\/node_modules\/)((?:@[^/]+\/)?[^/]+)\//.exec(id);
  if (found?.[1] && found[2]) return { name: found[2], dir: found[1] + found[2] };
  if (id.startsWith('\0'))
    throw new Error(`No known license for the bundled module ${id.slice(1)}`);
  return null;
}

function licenseOf(name: string, dir: string): string {
  const files = readdirSync(dir)
    .filter((file) => /^(licen[cs]e|copying|notice)/i.test(file))
    .sort();
  if (!files.some((file) => /^(licen[cs]e|copying)/i.test(file))) {
    throw new Error(`${name} is bundled but has no license file in ${dir}`);
  }
  const text = files.map((file) => readFileSync(`${dir}/${file}`, 'utf8').trim()).join('\n\n');
  // Vite's file goes on to list what its own tool is made of, none of which reaches the page.
  return text.split('\n# Licenses of bundled dependencies')[0]?.trim() ?? text;
}

export function notices(ids: Iterable<string>, root: string, fonts: string): string {
  const packages = new Map<string, string>();
  for (const id of ids) {
    const from = packageOf(id, root);
    if (!from) continue;
    const { version } = JSON.parse(readFileSync(`${from.dir}/package.json`, 'utf8'));
    packages.set(`${from.name} ${version}`, licenseOf(from.name, from.dir));
  }

  // `Caveat-OFL.txt` covers `caveat-latin-600-normal.woff2`: the names match, hyphens and capitals aside.
  const plain = (name: string) => name.replace(/[^a-z0-9]/gi, '').toLowerCase();
  const all = existsSync(fonts) ? readdirSync(fonts).sort() : [];
  const licenses = all.filter((file) => OFL.test(file));
  for (const font of all.filter((file) => FONT.test(file))) {
    if (!licenses.some((file) => plain(font).startsWith(plain(file.replace(OFL, ''))))) {
      throw new Error(`The font ${font} has no <Name>-OFL.txt beside it`);
    }
  }

  const sections = [
    ...[...packages].sort(([a], [b]) => a.localeCompare(b)),
    ...licenses.map((file) => [
      `${file.replace(OFL, '')} (font)`,
      readFileSync(`${fonts}/${file}`, 'utf8').trim(),
    ]),
  ];
  const rule = '='.repeat(78);
  return [
    'This page includes the third-party software and fonts below, each under its own license.\n',
    ...sections.map(([title, text]) => `${rule}\n${title}\n${rule}\n\n${text}\n`),
  ].join('\n');
}

export function thirdPartyNotices(fileName = NOTICES): Plugin {
  let root = '';
  return {
    name: 'third-party-notices',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    generateBundle(_, bundle) {
      const ids = Object.values(bundle).flatMap((file) =>
        file.type === 'chunk' ? Object.keys(file.modules) : [],
      );
      this.emitFile({
        type: 'asset',
        fileName,
        source: notices(ids, root, `${root}/src/theme/fonts`),
      });
    },
  };
}
