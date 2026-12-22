import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HeartIcon } from './icons';
import { Led } from './Led';
import { Panel, Readout, Well } from './Panel';
import { Paper, PaperRow } from './Paper';
import { readCss } from './readCss';
import { LinkRow, ScreenAside, ScreenFrame } from './Screen';
import { Sheet } from './Sheet';
import { Toast } from './Toast';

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

  it('goes back to the deck unless told otherwise', () => {
    render(<ScreenFrame title="Map" />);
    expect(screen.getByRole('link', { name: 'Back to the deck' })).toHaveAttribute('href', '#/');
  });

  it('draws nothing of its own round a bare screen, not even a way back', () => {
    render(<ScreenFrame title="Screensaver" bare />);
    expect(screen.getByRole('region', { name: 'Screensaver' })).toBeInTheDocument();
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('puts a screen\u2019s own small text beside its heading', () => {
    const page = (words: string) => (
      <ScreenFrame title="Saved songs">
        <ScreenAside>{words}</ScreenAside>
      </ScreenFrame>
    );
    const { container, rerender } = render(page('9 saved'));
    const aside = container.querySelector('.screen-head > .screen-aside');
    expect(aside).toHaveTextContent('9 saved');
    expect(container.querySelector('.screen-body')).toBeEmptyDOMElement();
    rerender(page('10 saved'));
    expect(aside).toHaveTextContent('10 saved');
  });

  it('draws that text where it is written when there is no frame', () => {
    render(<ScreenAside>9 saved</ScreenAside>);
    expect(screen.getByText('9 saved')).toHaveClass('screen-aside');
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

describe('Toast', () => {
  it('is a plate with a tone: ok, warn or error', () => {
    render(
      <>
        <Toast message="Link copied" />
        <Toast message="Saved locally" tone="warn" />
        <Toast message="Could not save" tone="error" />
      </>,
    );
    expect(screen.getByText('Link copied')).toHaveAttribute('data-tone', 'ok');
    expect(screen.getByText('Saved locally')).toHaveAttribute('data-tone', 'warn');
    expect(screen.getByText('Could not save')).toHaveAttribute('data-tone', 'error');
  });
});

describe('Sheet and Key rules (CSS)', () => {
  const css = readCss()['theme/parts.css'] ?? '';
  const rule = (selector: string) =>
    css.match(
      new RegExp(`(?:^|\\n)${selector.replace(/[.[\]"=*]/g, '\\$&')} \\{([^}]*)\\}`),
    )?.[1] ?? '';

  it('scrolls the sheet body, not the sheet, so the close key never scrolls away', () => {
    expect(rule('.sheet')).toMatch(/overflow:\s*hidden/);
    expect(rule('.sheet')).not.toMatch(/overflow-y:\s*auto/);
    expect(rule('.sheet-body')).toMatch(/overflow-y:\s*auto/);
    expect(rule('.sheet-close')).toMatch(/position:\s*absolute/);
    expect(rule('.sheet-close')).toMatch(/width:\s*var\(--tap\)/);
    expect(rule('.sheet-close')).toMatch(/height:\s*var\(--tap\)/);
  });

  it('leaves room for the close key beside the heading only, with or without the shell wrapper', () => {
    expect(css).toMatch(
      /\.sheet-body > :first-child:not\(\[data-slot\]\),\s*\.sheet-body > \[data-slot\] > :first-child \{[^}]*padding-right:\s*var\(--tap\)/,
    );
    expect(css).not.toMatch(/\.sheet-body > :first-child \{/);
  });

  it('keeps a flat key at least a tap target wide, whatever is inside', () => {
    expect(rule('.key[data-depth="flat"]')).toMatch(/min-width:\s*var\(--tap-min\)/);
  });
});
