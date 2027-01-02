import { describe, expect, it } from 'vitest';
import { mix } from './palette';

describe('the colours of the canvas', () => {
  it('mixes as a style sheet does', () => {
    expect(mix('#ffffff', 0.5, '#000000')).toBe('#808080');
    expect(mix('#efe2c4', 0.45, '#d9c79f')).toBe('#e3d3b0');
    expect(mix('#0a0b0c', 1, '#ffffff')).toBe('#0a0b0c');
  });
});
