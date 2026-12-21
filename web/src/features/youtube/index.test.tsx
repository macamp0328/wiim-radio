import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import YouTube from './index';

describe('youtube', () => {
  it('draws its stub', () => {
    render(<YouTube />);
    expect(screen.getByText('youtube')).toBeInTheDocument();
  });
});
