import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Tuning from './index';

describe('tuning', () => {
  it('draws its stub', () => {
    render(<Tuning />);
    expect(screen.getByText('tuning')).toBeInTheDocument();
  });
});
