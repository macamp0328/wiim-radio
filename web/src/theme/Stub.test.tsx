import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Stub } from './Stub';

describe('Stub', () => {
  it('names the piece and the issue that builds it', () => {
    render(<Stub name="light" issue="#69" />);
    expect(screen.getByText('light')).toBeInTheDocument();
    expect(screen.getByText(/#69/)).toBeInTheDocument();
  });
});
