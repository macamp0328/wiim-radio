// Two things today's page did that the new one must go on doing (they were pinned by
// tests/test_https.py and tests/test_switch_hold.py): the link goes to the phone's share sheet once,
// not once in the words and again beside them, and the old way of copying reaches into an open dialog.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildSharePayload, copyText } from './share';

describe('what the share sheet is handed', () => {
  const link = 'https://www.youtube.com/watch?v=abc';
  const message = `I just heard "Song" by Artist on the radio (KEXP 90.3), and you should give it a listen:  ${link}`;

  it('has the link once, beside the words and not in them', () => {
    const payload = buildSharePayload('Song', 'Artist', message, link);
    expect(payload.title).toBe('Song - Artist');
    expect(payload.url).toBe(link);
    expect(payload.text).toContain('KEXP 90.3');
    expect(payload.text).not.toContain(link);
    expect(payload.text).toMatch(/listen$/);
  });

  it('sends the words alone when there is no link', () => {
    expect(buildSharePayload('Song', '', 'Listen', '')).toEqual({ title: 'Song', text: 'Listen' });
  });
});

describe('copying where there is no clipboard (plain http)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    Reflect.deleteProperty(document, 'execCommand');
  });

  // Outside an open modal dialog nothing can be selected, so the copy would be empty.
  it('selects its words inside the open dialog, and tidies up after', async () => {
    document.body.innerHTML = '<dialog open></dialog><dialog></dialog>';
    let held: Element | null = null;
    const execCommand = vi.fn(() => {
      held = document.querySelector('textarea')?.parentElement ?? null;
      return true;
    });
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    expect(await copyText('words')).toBe(true);
    expect(held).toBe(document.querySelector('dialog[open]'));
    expect(document.querySelector('textarea')).toBeNull();
  });
});
