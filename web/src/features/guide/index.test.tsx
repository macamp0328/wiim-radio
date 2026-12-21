import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Guide from './index';

describe('guide', () => {
  it('draws its stub', () => {
    render(<Guide />);
    expect(screen.getByText('guide')).toBeInTheDocument();
  });
});
