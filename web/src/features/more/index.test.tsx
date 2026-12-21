import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import More from './index';

describe('more', () => {
  it('draws its stub', () => {
    render(<More />);
    expect(screen.getByText('more')).toBeInTheDocument();
  });
});
