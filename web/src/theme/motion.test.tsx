import { act, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  REDUCED_MOTION_QUERY,
  useMediaQuery,
  useMotionAttribute,
  useReducedMotion,
} from './motion';
import { readCss } from './readCss';
import { stubMedia, unstubMedia } from './testMedia';

const cssFiles = readCss();

afterEach(() => {
  unstubMedia();
  delete document.documentElement.dataset.motion;
});

function Probe() {
  useMotionAttribute();
  return null;
}

describe('reduce motion, in script', () => {
  it('is false where the browser cannot say', () => {
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
  });

  it('follows the device setting, and again when it changes while the page is open', () => {
    const media = stubMedia({ [REDUCED_MOTION_QUERY]: true });
    const { result, unmount } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
    act(() => media.set(REDUCED_MOTION_QUERY, false));
    expect(result.current).toBe(false);
    act(() => media.set(REDUCED_MOTION_QUERY, true));
    expect(result.current).toBe(true);
    unmount();
    expect(media.listeners(REDUCED_MOTION_QUERY)).toBe(0);
  });

  it('is the same switch as any other media query', () => {
    stubMedia({ '(min-width: 900px)': true });
    expect(renderHook(() => useMediaQuery('(min-width: 900px)')).result.current).toBe(true);
    expect(renderHook(() => useMediaQuery('(min-width: 1200px)')).result.current).toBe(false);
  });

  it('keeps <html data-motion> in step, so the CSS and the script agree', () => {
    const media = stubMedia({ [REDUCED_MOTION_QUERY]: false });
    render(<Probe />);
    expect(document.documentElement.dataset.motion).toBe('full');
    act(() => media.set(REDUCED_MOTION_QUERY, true));
    expect(document.documentElement.dataset.motion).toBe('reduce');
  });
});

describe('reduce motion, in CSS', () => {
  const byName = (name: string) =>
    Object.entries(cssFiles).find(([path]) => path.endsWith(name))?.[1] ?? '';

  it('cuts every animation and transition under both ways of asking, in motion.css', () => {
    const css = byName('motion.css');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(css).toMatch(/:root\[data-motion=["']reduce["']\]/);
    expect(css).toMatch(/animation-duration:\s*0\.001ms\s*!important/);
    expect(css).toMatch(/animation-iteration-count:\s*1\s*!important/);
    expect(css).toMatch(/transition-duration:\s*0\.001ms\s*!important/);
  });

  it('is the only place in the theme and the shell that asks for it', () => {
    const askers = Object.entries(cssFiles)
      .filter(([path]) => !path.startsWith('features/'))
      .filter(([, css]) => css.includes('prefers-reduced-motion'))
      .map(([path]) => path.split('/').pop());
    expect(askers).toEqual(['motion.css']);
  });
});
