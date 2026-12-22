import { describe, expect, it } from 'vitest';
import { deviceWord, isPhone, PHONE_SIDE } from './device';

/** A window as far as the rule looks: what its pointer is like, and how big its screen is. */
const like = (touch: boolean, width: number, height: number) =>
  ({
    matchMedia: (query: string) => ({
      matches: touch
        ? query === '(pointer: coarse) and (hover: none)'
        : query === '(pointer: fine)',
    }),
    screen: { width, height },
  }) as unknown as Window;

describe('isPhone', () => {
  it.each([
    ['a Pixel 11 Pro, upright', true, 427, 952],
    ['the same on its side', true, 952, 427],
    ['a small phone', true, 320, 568],
  ])('is true of %s', (_, touch, width, height) => {
    expect(isPhone(like(touch, width, height))).toBe(true);
  });

  it.each([
    ['a tablet', true, 800, 1280],
    ['an unfolded phone, as wide as a small tablet', true, 673, 841],
    ['a touch screen right at the limit', true, PHONE_SIDE, 960],
    ['a laptop', false, 1512, 982],
    ['a small screen worked with a mouse', false, 480, 800],
  ])('is false of %s', (_, touch, width, height) => {
    expect(isPhone(like(touch, width, height))).toBe(false);
  });

  it('is false where the browser cannot say', () => {
    expect(isPhone({ screen: { width: 320, height: 568 } } as unknown as Window)).toBe(false);
  });
});

describe('deviceWord', () => {
  it('says phone on a phone, and device on a computer or a tablet', () => {
    expect(deviceWord(like(true, 427, 952))).toBe('phone');
    expect(deviceWord(like(false, 1512, 982))).toBe('device');
    expect(deviceWord(like(true, 800, 1280))).toBe('device');
  });

  it('keeps the phone words where the browser cannot say', () => {
    const screen = { width: 1512, height: 982 };
    expect(deviceWord({ screen } as unknown as Window)).toBe('phone');
    const neither = { screen, matchMedia: () => ({ matches: false }) };
    expect(deviceWord(neither as unknown as Window)).toBe('phone');
  });
});
