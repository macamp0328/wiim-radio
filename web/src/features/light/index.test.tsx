import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Light from './index';

describe('light', () => {
  it('draws its stub', () => {
    render(<Light />);
    expect(screen.getByText('light')).toBeInTheDocument();
  });
});
