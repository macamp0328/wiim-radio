// What happens after the server has made a share link: the phone's own share sheet if it has one,
// else the clipboard, else the person copies it by hand. Ported from today's page (`shareSong`).

export interface SharePayload {
  title: string;
  text?: string;
  url?: string;
}

/** What to hand the share sheet: the heading, the message without its trailing link, and the link. */
export function buildSharePayload(
  title: string,
  artist: string,
  message: string,
  link: string,
): SharePayload {
  const heading = artist ? `${title} - ${artist}` : title || 'On Air';
  if (!link) return { title: heading, text: message || heading };
  let intro = message || '';
  if (intro.endsWith(link)) intro = intro.slice(0, -link.length).replace(/[\s:]+$/, '');
  return intro ? { title: heading, text: intro, url: link } : { title: heading, url: link };
}

export type ShareOutcome = 'shared' | 'cancelled' | 'unsupported' | 'failed';

/** Try the phone's share sheet. */
export async function nativeShare(
  payload: SharePayload,
  nav: Navigator = navigator,
  secure: boolean = window.isSecureContext,
): Promise<ShareOutcome> {
  if (!secure || typeof nav.share !== 'function') return 'unsupported';
  if (typeof nav.canShare === 'function') {
    try {
      if (!nav.canShare(payload)) return 'unsupported';
    } catch {
      return 'unsupported';
    }
  }
  try {
    await nav.share(payload);
    return 'shared';
  } catch (e) {
    return e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

/** Put text on the clipboard. False when the browser will not let this page. */
export async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to the old way
    }
  }
  const previous = document.activeElement as HTMLElement | null;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '-9999px';
  area.style.left = '-9999px';
  const open = document.querySelectorAll('dialog[open]');
  (open[open.length - 1] ?? document.body).append(area);
  area.focus();
  area.select();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  previous?.focus?.({ preventScroll: true });
  return ok;
}
