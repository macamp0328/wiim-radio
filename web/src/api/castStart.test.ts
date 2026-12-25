import { describe, expect, it } from 'vitest';
import { canCast, castOptions } from './castStart';

const browser = (can = true) =>
  Object.create(window, {
    navigator: { value: can ? { presentation: {} } : {} },
    ...(can ? { chrome: { value: {} } } : {}),
  }) as Window;

describe('who can cast', () => {
  it('the public site, in a browser with Cast', () => {
    expect(castOptions(true, browser())).toBeDefined();
  });

  it('never the page on the Mac, nor a browser with no Cast', () => {
    expect(castOptions(false, browser())).toBeUndefined();
    expect(castOptions(true, browser(false))).toBeUndefined();
    expect(canCast(browser(false))).toBe(false);
  });

  it('asks nothing of Google by itself', () => {
    castOptions(true, browser());
    expect(document.querySelector('script[src*="gstatic"]')).toBeNull();
  });
});
