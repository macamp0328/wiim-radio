import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Player from './index';

describe('player', () => {
  it('draws its stub', () => {
    render(<Player />);
    expect(screen.getByText('player')).toBeInTheDocument();
  });
});
