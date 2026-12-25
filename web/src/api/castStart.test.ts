import { afterEach, describe, expect, it } from 'vitest';
import { CAST_TEST_KEY, canCast, castOptions } from './castStart';

const browser = (can = true) => {
  const win = Object.create(window, {
    navigator: { value: can ? { presentation: {} } : {} },
    ...(can ? { chrome: { value: {} } } : {}),
    location: { get: () => window.location },
    history: { get: () => window.history },
    localStorage: { get: () => window.localStorage },
  }) as Window;
  return win;
};
const open = (address: string) => window.history.replaceState({ kept: 1 }, '', address);

afterEach(() => {
  open('/');
  window.localStorage.clear();
});

describe('who can cast', () => {
  it('nobody, until this browser was asked to try it', () => {
    expect(castOptions(true, browser())).toBeUndefined();
    open('/?cast=test#/more');
    expect(castOptions(true, browser())).toBeDefined();
    open('/');
    expect(castOptions(true, browser())).toBeDefined(); // it remembers
    open('/?cast=off');
    expect(castOptions(true, browser())).toBeUndefined();
    open('/');
    expect(castOptions(true, browser())).toBeUndefined();
  });

  it('the word is taken off the address, and nothing else is', () => {
    open('/?a=1&cast=test#/more');
    castOptions(true, browser());
    expect(window.location.search + window.location.hash).toBe('?a=1#/more');
    expect(window.history.state).toEqual({ kept: 1 });
  });

  it('never the page on the Mac, nor a browser with no Cast', () => {
    window.localStorage.setItem(CAST_TEST_KEY, 'on');
    expect(castOptions(false, browser())).toBeUndefined();
    expect(castOptions(true, browser(false))).toBeUndefined();
    expect(canCast(browser(false))).toBe(false);
  });

  it('asks nothing of Google by itself', () => {
    open('/?cast=test');
    castOptions(true, browser());
    expect(document.querySelector('script[src*="gstatic"]')).toBeNull();
  });
});
