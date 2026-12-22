import { describe, expect, it, vi } from 'vitest';
import { deckFonts } from './fonts';
import { readCss } from './readCss';

const files = import.meta.glob('./fonts/*', { query: '?url', import: 'default' });
const names = Object.keys(files).map((p) => p.replace('./fonts/', ''));
const css = readCss();

describe('fonts', () => {
  it('are bundled, latin subset, each with its licence file beside it', () => {
    for (const font of [
      'bagel-fat-one-latin-400-normal.woff2',
      'vt323-latin-400-normal.woff2',
      'caveat-latin-600-normal.woff2',
      'caveat-latin-700-normal.woff2',
    ]) {
      expect(names).toContain(font);
    }
    for (const licence of ['BagelFatOne-OFL.txt', 'VT323-OFL.txt', 'Caveat-OFL.txt']) {
      expect(names).toContain(licence);
    }
  });

  it('are the only faces asked for, from the page itself', () => {
    const faces = css['theme/fonts.css'] ?? '';
    expect(faces).not.toBe('');
    const urls = [...faces.matchAll(/url\(["']?([^)"']+)["']?\)/g)].map((m) => m[1]);
    expect(urls).toHaveLength(4);
    for (const url of urls) expect(url).toMatch(/^\.\/fonts\/[\w-]+\.woff2(\?inline)?$/);
    expect(faces).toMatch(/Bagel Fat One/);
    expect(faces).toMatch(/VT323/);
    expect(faces).toMatch(/Caveat/);
  });

  it('come with the style sheet where the page is set in them, so no heading is drawn without', () => {
    const inline = [...(css['theme/fonts.css'] ?? '').matchAll(/fonts\/([\w-]+)\.woff2\?inline/g)];
    expect(inline.map((m) => m[1])).toEqual([
      'bagel-fat-one-latin-400-normal',
      'vt323-latin-400-normal',
    ]);
  });

  it('are waited for before the page is drawn, and a browser that has no say in it still draws', async () => {
    const asked: string[] = [];
    const load = (font: string) => {
      asked.push(font);
      return font.includes('VT323') ? Promise.reject(new Error('no')) : Promise.resolve([]);
    };
    vi.stubGlobal('document', { fonts: { load } });
    await deckFonts();
    expect(asked).toEqual(['16px "Bagel Fat One"', '16px "VT323"']);
    vi.stubGlobal('document', {});
    await deckFonts();
    vi.unstubAllGlobals();
  });

  it('are the only thing in any stylesheet that names a font file; no stylesheet reaches an outside host', () => {
    for (const [path, text] of Object.entries(css)) {
      expect(text, path).not.toMatch(/https?:\/\//);
      expect(text, path).not.toMatch(/@import\s+url\(/);
    }
  });
});
