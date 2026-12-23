import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Key, KeyLink } from './Key';

describe('Key', () => {
  it('is a real button that does nothing until pressed, and is raised at rest', () => {
    const onClick = vi.fn();
    render(<Key onClick={onClick}>Guide</Key>);
    const key = screen.getByRole('button', { name: 'Guide' });
    expect(key).toHaveAttribute('type', 'button');
    expect(key).toHaveClass('key');
    expect(key).toHaveAttribute('data-tone', 'cream');
    expect(key).toHaveAttribute('data-depth', 'tall');
    // raised: not latched, and not a toggle either
    expect(key).not.toHaveAttribute('data-latched');
    expect(key).not.toHaveAttribute('aria-pressed');
    fireEvent.click(key);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('latches: down and announced as pressed, so state is not colour alone', () => {
    const { rerender } = render(<Key latched>Stop</Key>);
    const key = screen.getByRole('button', { name: 'Stop' });
    expect(key).toHaveAttribute('data-latched', 'true');
    expect(key).toHaveAttribute('aria-pressed', 'true');
    rerender(<Key latched={false}>Stop</Key>);
    expect(key).toHaveAttribute('data-latched', 'false');
    expect(key).toHaveAttribute('aria-pressed', 'false');
  });

  it('is disabled for real: it cannot be clicked and is skipped by the keyboard', () => {
    const onClick = vi.fn();
    render(
      <Key disabled onClick={onClick}>
        Save
      </Key>,
    );
    const key = screen.getByRole('button', { name: 'Save' });
    expect(key).toBeDisabled();
    fireEvent.click(key);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('takes its colour from a tone, or from a station look and nothing else', () => {
    const { rerender } = render(<Key tone="red">Stop</Key>);
    expect(screen.getByRole('button')).toHaveAttribute('data-tone', 'red');
    rerender(
      <Key station={{ hue: 195, lightness: 0.78 }} depth="deep">
        WFUV
      </Key>,
    );
    const key = screen.getByRole('button');
    expect(key).toHaveAttribute('data-tone', 'station');
    expect(key).toHaveAttribute('data-depth', 'deep');
    expect(key.style.getPropertyValue('--st-side')).toBe('oklch(0.56 0.15 195)');
    expect(key.style.getPropertyValue('--st-lip')).toBe('oklch(0.68 0.15 195)');
  });

  it('wears neutral cream for a station that has no look, and takes a whole look as it comes', () => {
    const { rerender } = render(<Key station={null}>No look</Key>);
    const key = screen.getByRole('button');
    expect(key).toHaveAttribute('data-tone', 'station');
    expect(key.style.getPropertyValue('--st-face')).toBe('var(--key-cream)');
    // a whole look from the data layer (pulse, lat, lon, zone and all) goes straight in
    const look = {
      hue: 28,
      lightness: 0.74,
      pulse: { kind: 'breathe', period: 3.2 },
      lat: 30.27,
      lon: -97.74,
      zone: 'America/Chicago',
    };
    rerender(<Key station={look}>KUTX</Key>);
    expect(screen.getByRole('button').style.getPropertyValue('--st-side')).toBe(
      'oklch(0.56 0.15 28)',
    );
  });

  it('lets a caller drop the room under the key, and add its own class and style', () => {
    render(
      <Key flush className="mine" style={{ height: 46 }}>
        Go
      </Key>,
    );
    const key = screen.getByRole('button');
    expect(key).toHaveClass('key', 'mine');
    expect(key.style.margin).toMatch(/^0(px)?$/);
    expect(key.style.height).toBe('46px');
  });

  it('can be a link, for a key that goes to another screen', () => {
    render(
      <KeyLink href="#/more" tone="white">
        Back to More
      </KeyLink>,
    );
    const link = screen.getByRole('link', { name: 'Back to More' });
    expect(link).toHaveAttribute('href', '#/more');
    expect(link).toHaveClass('key');
    expect(link).not.toHaveAttribute('aria-pressed');
  });
});
