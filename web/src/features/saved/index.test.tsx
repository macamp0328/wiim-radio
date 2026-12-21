import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Saved from './index';

describe('saved', () => {
  it('draws its stub', () => {
    render(<Saved />);
    expect(screen.getByText('saved')).toBeInTheDocument();
  });
});
