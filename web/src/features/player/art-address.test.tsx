// A feed's cover or logo is only ever asked for at a plain web address: the address comes from a
// station's feed, so it is not to be trusted.
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appPicture, useLockPicture } from './picture';

afterEach(() => vi.unstubAllGlobals());

function Look() {
  return <img alt="" src={useLockPicture('javascript:alert(1)', 'data:text/html,x').src} />;
}

describe('the picture on the lock screen', () => {
  it('asks for nothing that is not a web address', () => {
    const asked: string[] = [];
    vi.stubGlobal(
      'Image',
      class {
        set src(url: string) {
          asked.push(url);
        }
      },
    );
    const { container } = render(<Look />);
    expect(asked).toEqual([]);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(appPicture().src);
  });
});
