import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { notices, packageOf } from './vite.notices.ts';

let root = '';
let fonts = '';

function put(path: string, text: string) {
  mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true });
  writeFileSync(path, text);
}

function install(name: string, license?: string, file = 'LICENSE') {
  put(`${root}/node_modules/${name}/package.json`, JSON.stringify({ name, version: '1.2.3' }));
  if (license) put(`${root}/node_modules/${name}/${file}`, license);
}

beforeEach(() => {
  root = mkdtempSync(`${tmpdir()}/notices-`);
  fonts = `${root}/src/theme/fonts`;
  put(`${fonts}/Big-Face-OFL.txt`, 'Copyright of Big Face');
  put(`${fonts}/big-face-latin-400-normal.woff2`, '');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('third-party notices', () => {
  it('names the package a module came from', () => {
    expect(packageOf('/w/node_modules/react/cjs/react.js', '/w')?.name).toBe('react');
    expect(packageOf('\0/w/node_modules/@a/b/index.js?x', '/w')?.name).toBe('@a/b');
    expect(packageOf('\0vite/preload-helper.js', '/w')?.dir).toBe('/w/node_modules/vite');
    expect(packageOf('/w/src/main.tsx', '/w')).toBeNull();
    expect(() => packageOf('\0mystery', '/w')).toThrow(/No known license/);
  });

  it('carries each bundled package once, and the fonts', () => {
    install('react', 'MIT, the React authors');
    install('vite', 'MIT, Vite\n\n# Licenses of bundled dependencies\nnot shipped', 'LICENSE.md');
    const text = notices(
      [
        `${root}/node_modules/react/index.js`,
        `${root}/node_modules/react/cjs/react.js`,
        '\0vite/preload-helper.js',
        `${root}/src/main.tsx`,
      ],
      root,
      fonts,
    );
    expect(text.match(/MIT, the React authors/g)).toHaveLength(1);
    expect(text).toContain('react 1.2.3');
    expect(text).toContain('MIT, Vite');
    expect(text).not.toContain('not shipped');
    expect(text).toContain('Copyright of Big Face');
  });

  it('stops on a package or a font with no license text', () => {
    install('bare');
    expect(() => notices([`${root}/node_modules/bare/i.js`], root, fonts)).toThrow(/bare/);
    put(`${fonts}/other-latin.woff2`, '');
    expect(() => notices([], root, fonts)).toThrow(/other-latin/);
  });
});
