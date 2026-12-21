import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Status from './index';

describe('status', () => {
  it('draws its stub', () => {
    render(<Status />);
    expect(screen.getByText('status')).toBeInTheDocument();
  });
});
