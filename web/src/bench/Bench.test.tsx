import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Bench from './Bench';
import { benchId, benchPages } from './discover';

describe('bench discovery', () => {
  it('turns a file path into an id', () => {
    expect(benchId('../features/bottom-keys/bench.tsx')).toBe('bottom-keys');
    expect(benchId('../theme/bench.tsx')).toBe('theme');
    expect(benchId('../theme/keys/bench.tsx')).toBe('theme-keys');
  });

  it('finds the pages by itself, with no list to edit', () => {
    const ids = benchPages.map((p) => p.id);
    expect(ids).toContain('light');
    expect(ids).toContain('theme');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('shows every piece on #/bench/all and says so for an unknown id', () => {
    const { unmount } = render(<Bench id="all" />);
    for (const page of benchPages) {
      expect(screen.getByRole('region', { name: page.title })).toBeInTheDocument();
    }
    unmount();
    render(<Bench id="nope" />);
    expect(screen.getByRole('alert')).toHaveTextContent('nope');
  });
});
