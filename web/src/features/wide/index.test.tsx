import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Wide from './index';

describe('wide', () => {
  it('draws its stub', () => {
    render(<Wide />);
    expect(screen.getByText('wide')).toBeInTheDocument();
  });
});
