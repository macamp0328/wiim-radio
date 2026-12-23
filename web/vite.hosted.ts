import { readdirSync, readFileSync } from 'node:fs';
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
 * What only a build made with VITE_ONAIR_HOSTED=1 has: the files Cloudflare Pages reads (`web/hosted/`:
 * headers, routes, the page for a wrong address) and the site's full address in the page's link card.
 * The Mac's build has none of it.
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
      for (const fileName of readdirSync(FOLDER)) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(`${FOLDER}/${fileName}`) });
      }
    },
  };
}
