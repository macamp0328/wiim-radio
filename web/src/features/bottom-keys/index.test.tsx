import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import BottomKeys from './index';

describe('bottom-keys', () => {
  it('draws its stub', () => {
    render(<BottomKeys />);
    expect(screen.getByText('bottom-keys')).toBeInTheDocument();
  });
});
