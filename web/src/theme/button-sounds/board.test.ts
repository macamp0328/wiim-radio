import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from './board';

afterEach(() => vi.restoreAllMocks());

/** Presses "Play a station" on a page whose station fails to start with this error. */
async function playFailing(name: string) {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new DOMException('', name));
  const root = document.createElement('div');
  const down = mount(root);
  const under = root.querySelector<HTMLButtonElement>('.sb-under') as HTMLButtonElement;
  under.click();
  await new Promise((r) => setTimeout(r, 0));
  const found = {
    key: under.textContent,
    said: root.querySelector('[role="status"]')?.textContent,
  };
  down();
  return found;
}

describe('the station underneath', () => {
  it('says so when it does not start', async () => {
    expect(await playFailing('NotSupportedError')).toEqual({
      key: 'Play a station',
      said: 'That station did not start.',
    });
  });

  it('says nothing when another press cut its loading short', async () => {
    expect(await playFailing('AbortError')).toEqual({ key: 'Stop the station', said: '' });
  });
});
