import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Keys from './index';

describe('keys', () => {
  it('draws its stub', () => {
    render(<Keys />);
    expect(screen.getByText('keys')).toBeInTheDocument();
  });
});
