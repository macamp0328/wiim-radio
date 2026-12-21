import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Last10 from './index';

describe('last10', () => {
  it('draws its stub, for the playing station or for a slot', () => {
    const { unmount } = render(<Last10 />);
    expect(screen.getByText('last10')).toBeInTheDocument();
    unmount();
    render(<Last10 slot="7" />);
    expect(screen.getByText('last10 (slot 7)')).toBeInTheDocument();
  });
});
