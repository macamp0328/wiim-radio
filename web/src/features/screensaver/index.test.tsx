import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Screensaver from './index';

describe('screensaver', () => {
  it('draws its stub', () => {
    render(<Screensaver />);
    expect(screen.getByText('screensaver')).toBeInTheDocument();
  });
});
