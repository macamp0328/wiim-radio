// The site's name is written once, in src/api/site.ts (#212). The plain files cannot read it, so they
// are held to it here. After a change of name, `npm run icons` draws the link card again.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SITE_NAME } from './src/api/site.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const found = (path: string, pattern: RegExp) => read(path).match(pattern)?.[1];

describe("the site's name in the plain files", () => {
  it.each([
    ['index.html', /<title>(.*)<\/title>/, SITE_NAME],
    ['index.html', /name="apple-mobile-web-app-title" content="(.*?)"/, SITE_NAME],
    ['index.html', /property="og:title" content="(.*?)"/, SITE_NAME],
    ['hosted/404.html', /<title>(.*)<\/title>/, SITE_NAME],
    ['public/favicon.svg', /<title>(.*)<\/title>/, SITE_NAME],
    ['icons/tab.svg', /<title>(.*)<\/title>/, SITE_NAME],
    ['icons/link-card.html', /<title>(.*) link card<\/title>/, SITE_NAME],
    ['icons/link-card.html', /<div class="sign">(.*)<\/div>/, SITE_NAME.toUpperCase()],
  ])('%s says it (%s)', (path, pattern, name) => {
    expect(found(path, pattern)).toBe(name);
  });

  it('the manifest says it', () => {
    const manifest = JSON.parse(read('public/manifest.webmanifest'));
    expect([manifest.name, manifest.short_name]).toEqual([SITE_NAME, SITE_NAME]);
  });
});
