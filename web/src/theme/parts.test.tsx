import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeartIcon } from './icons';
import { Led } from './Led';
import { Panel, Readout, Well } from './Panel';
import { Paper, PaperRow } from './Paper';
import { LinkRow, ScreenFrame } from './Screen';
import { Sheet } from './Sheet';
import { TOAST_MS, ToastProvider, useToast } from './Toast';

describe('Led', () => {
  it('is decoration unless it is given a label', () => {
    const { container, rerender } = render(<Led tone="green" />);
    expect(container.querySelector('.led')).toHaveAttribute('aria-hidden', 'true');
    rerender(<Led tone="amber" label="Presets behind" size={10} blink />);
    const led = screen.getByRole('img', { name: 'Presets behind' });
    expect(led).toHaveAttribute('data-tone', 'amber');
    expect(led).toHaveAttribute('data-blink', 'true');
    expect(led.style.getPropertyValue('--led-size')).toBe('10px');
  });
});

describe('Panel, Well, Paper', () => {
  it('draw their tone', () => {
    render(
      <>
        <Panel aria-label="a panel" />
        <Panel tone="strip" aria-label="a strip" />
        <Panel tone="tray" aria-label="a tray" />
        <Well tone="white" aria-label="a logo" />
        <Readout tone="teal">artist</Readout>
      </>,
    );
    expect(screen.getByLabelText('a panel')).toHaveAttribute('data-tone', 'panel');
    expect(screen.getByLabelText('a strip')).toHaveAttribute('data-tone', 'strip');
    expect(screen.getByLabelText('a tray')).toHaveAttribute('data-tone', 'tray');
    expect(screen.getByLabelText('a logo')).toHaveAttribute('data-tone', 'white');
    expect(screen.getByText('artist')).toHaveAttribute('data-tone', 'teal');
  });

  it('puts a heading on the paper, and ruled rows under it', () => {
    render(
      <Paper title="Saved, from every station">
        <PaperRow>Bull Believer</PaperRow>
      </Paper>,
    );
    expect(screen.getByRole('heading', { name: 'Saved, from every station' })).toBeInTheDocument();
    expect(screen.getByText('Bull Believer')).toHaveClass('paper-row');
  });

  it('draws a heart that is only coloured when filled', () => {
    const { container, rerender } = render(<HeartIcon />);
    expect(container.querySelector('path')).toHaveAttribute('fill', 'none');
    rerender(<HeartIcon filled />);
    expect(container.querySelector('path')).toHaveAttribute('fill', 'var(--heart)');
  });
});

describe('ScreenFrame and LinkRow', () => {
  it('names the region, shows the heading and puts the back crumb at the bottom', () => {
    render(
      <ScreenFrame title="Status" aside="read only" backHref="#/more" backLabel="Back to More">
        <p>body</p>
      </ScreenFrame>,
    );
    const region = screen.getByRole('region', { name: 'Status' });
    expect(within(region).getByRole('heading', { name: 'Status' })).toBeInTheDocument();
    expect(within(region).getByText('read only')).toBeInTheDocument();
    const back = within(region).getByRole('link', { name: 'Back to More' });
    expect(back).toHaveAttribute('href', '#/more');
    expect(back).toHaveAttribute('data-tone', 'amber');
  });

  it('goes back to the deck unless told otherwise, and can be bare', () => {
    render(<ScreenFrame title="Screensaver" bare />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to the deck' })).toHaveAttribute('href', '#/');
  });

  it('leads to another screen with a row that reads as one link', () => {
    render(<LinkRow title="Saved songs" sub="9 saved" href="#/saved" />);
    const link = screen.getByRole('link', { name: /Saved songs/ });
    expect(link).toHaveAttribute('href', '#/saved');
    expect(link).toHaveTextContent('9 saved');
  });
});

describe('Sheet', () => {
  it('is a dialog that holds focus, closes on its key, on Escape and on the dim area', () => {
    const onClose = vi.fn();
    const { container } = render(
      <Sheet label="Last 10" onClose={onClose}>
        <h2>Last 10</h2>
      </Sheet>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Last 10' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    const scrim = container.querySelector('.sheet-scrim');
    if (!scrim) throw new Error('no scrim');
    fireEvent.click(scrim);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('gives focus back to what had it', () => {
    const { rerender } = render(<button type="button">Last 10</button>);
    const opener = screen.getByRole('button', { name: 'Last 10' });
    opener.focus();
    rerender(
      <>
        <button type="button">Last 10</button>
        <Sheet label="Last 10" onClose={() => undefined} />
      </>,
    );
    expect(screen.getByRole('dialog')).toHaveFocus();
    rerender(<button type="button">Last 10</button>);
    expect(opener).toHaveFocus();
  });
});

function Raise({ message }: { message: string }) {
  const toast = useToast();
  return (
    <button type="button" onClick={() => toast(message)}>
      raise
    </button>
  );
}
describe('Toast', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('is announced politely, then goes by itself', () => {
    render(
      <ToastProvider>
        <Raise message="Link copied" />
      </ToastProvider>,
    );
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    fireEvent.click(screen.getByRole('button', { name: 'raise' }));
    expect(screen.getByRole('status')).toHaveTextContent('Link copied');
    act(() => {
      vi.advanceTimersByTime(TOAST_MS + 10);
    });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('does nothing, and does not throw, where no provider is mounted', () => {
    render(<Raise message="nobody hears" />);
    fireEvent.click(screen.getByRole('button', { name: 'raise' }));
    expect(screen.queryByText('nobody hears')).toBeNull();
  });
});
