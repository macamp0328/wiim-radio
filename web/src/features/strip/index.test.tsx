import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Strip from './index';

describe('strip', () => {
  it('draws its stub', () => {
    render(<Strip />);
    expect(screen.getByText('strip')).toBeInTheDocument();
  });
});
