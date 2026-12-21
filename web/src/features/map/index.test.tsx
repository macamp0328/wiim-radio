import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import MapScreen from './index';

describe('map', () => {
  it('draws its stub', () => {
    render(<MapScreen />);
    expect(screen.getByText('map')).toBeInTheDocument();
  });
});
