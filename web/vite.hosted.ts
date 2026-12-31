import { readdirSync, readFileSync } from 'node:fs';
import { relative } from 'node:path';
import type { Plugin } from 'vite';

const FOLDER = `${import.meta.dirname}/hosted`;

/** The public site's own address. Written once, in `site.json`: `hosted/check_site.py` reads it too. */
export const siteAddress = (): string =>
  JSON.parse(readFileSync(`${import.meta.dirname}/site.json`, 'utf8')).address;

/**
 * Apps that show a preview of a shared link want the picture's full address (#225). The Mac has no
 * address to give, so its build keeps the short one. The tag is matched whatever it names by now:
 * the build has already made `/link-card.png` into `./link-card.png`.
 */
function withAddress(html: string, address: string): string {
  const card = /<meta property="og:image" content="[^"]*"\s*\/>/;
  if (!card.test(html)) throw new Error('index.html has no og:image tag to give its address to');
  return html.replace(
    card,
    `<meta property="og:url" content="${address}/" />\n    <meta property="og:image" content="${address}/link-card.png" />`,
  );
}

/**
 * RFC 9116 wants a security.txt to say when it runs out, within a year. Every deploy builds the site again, so the date
 * is the build's own: the first of the month, eleven months on. To the month, not the day, because the deploy compares
 * the page with the live one (`page_id` in hosted/package.py), and a new date would make every build look new.
 */
export function withDate(text: string, address: string, now = new Date()): string {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 11, 1));
  return text
    .replace('BUILD_PLUS_11_MONTHS', end.toISOString().replace('.000', ''))
    .replace('SITE_ADDRESS', address);
}

/**
 * What only a build made with VITE_ONAIR_HOSTED=1 has: the files Cloudflare Pages reads (`web/hosted/`:
 * headers, routes, the page for a wrong address), the files programs look for (robots.txt, ads.txt, `.well-known/`), the
 * privacy page, and the site's full address in the page's link card. The Mac's build has none of it.
 *
 * It has no preload of `/api/now` (tried 30 Dec 2026): Chrome uses it for the page's own request, which would bring the
 * songs a little sooner on a slow line, but Safari's engine asks a second time, and each ask costs the site one.
 */
export function hostedFiles(env: Record<string, string | undefined> = process.env): Plugin {
  return {
    name: 'hosted-files',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => (env.VITE_ONAIR_HOSTED === '1' ? withAddress(html, siteAddress()) : html),
    },
    generateBundle() {
      if (env.VITE_ONAIR_HOSTED !== '1') return;
      for (const file of readdirSync(FOLDER, { recursive: true, withFileTypes: true })) {
        if (!file.isFile()) continue;
        const path = `${file.parentPath}/${file.name}`;
        const fileName = relative(FOLDER, path);
        const source = readFileSync(path);
        this.emitFile({
          type: 'asset',
          fileName,
          source:
            file.name === 'security.txt' ? withDate(source.toString(), siteAddress()) : source,
        });
      }
    },
  };
}
