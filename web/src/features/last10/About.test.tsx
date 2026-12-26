import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSampleStore, OnAirProvider, type SampleSetName } from '../../api';
import { CHOOSE } from '../../stories/lines';
import { shortName } from './About';
import Last10 from './index';

// Every station of the lineup has a story: one is taken away, to see the paper of a station without.
vi.mock('../../stories/lines', async (original) => {
  const real = await original<typeof import('../../stories/lines')>();
  const CHOOSE = { ...real.CHOOSE };
  delete CHOOSE['WYEP 91.3'];
  return { CHOOSE };
});

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

async function open(slot: string, set: SampleSetName = 'house') {
  const sample = createSampleStore({ set });
  const view = render(
    <OnAirProvider store={sample.store}>
      <Last10 slot={slot} />
    </OnAirProvider>,
  );
  await settle();
  return { ...sample, ...view };
}

const heading = () => screen.getByRole('heading', { level: 2 });
const more = () => screen.queryByRole('button', { name: /More about/ });

afterEach(cleanup);

describe('the station story on the paper (#321)', () => {
  it('turns the paper over and back, plays nothing, and takes the focus along', async () => {
    const s = await open('2');
    const before = s.server.calls.length;
    expect(more()).toHaveAccessibleName(`${CHOOSE['WFMU 91.1']} More about WFMU`);
    fireEvent.click(more() as HTMLElement);
    await settle();
    expect(heading()).toHaveTextContent('About WFMU 91.1');
    expect(document.activeElement).toBe(heading());
    expect(screen.queryAllByRole('listitem').length).toBeGreaterThan(0);
    expect(document.querySelector('.last10-list')).toBeNull();
    expect(screen.getByRole('link', { name: 'Give to WFMU' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to the songs' }));
    expect(heading()).toHaveTextContent('WFMU 91.1: the last 10');
    expect(document.activeElement).toBe(more());
    expect(document.querySelectorAll('.last10-row')).toHaveLength(10);
    expect(s.server.calls.slice(before).filter((c) => c.startsWith('POST'))).toEqual([]);
  });

  it('keeps the focus in the paper when what plays changed while the story was read', async () => {
    const sample = createSampleStore();
    render(
      <OnAirProvider store={sample.store}>
        <Last10 />
      </OnAirProvider>,
    );
    await act(async () => sample.store.getSnapshot().actions.play(2));
    await settle();
    fireEvent.click(more() as HTMLElement);
    await act(async () => sample.store.getSnapshot().actions.play(11));
    await settle();
    expect(heading()).toHaveTextContent('About WFMU 91.1');
    fireEvent.click(screen.getByRole('button', { name: 'Back to the songs' }));
    expect(heading()).toHaveTextContent('WYEP 91.3: the last 10');
    expect(document.activeElement).toBe(heading());
  });

  it('leaves a station with no story as it was', async () => {
    await open('11');
    expect(more()).toBeNull();
  });

  it('turns over on the public site too', async () => {
    await open('2', 'hosted');
    fireEvent.click(more() as HTMLElement);
    await settle();
    expect(heading()).toHaveTextContent('About WFMU 91.1');
    expect(screen.getByRole('link', { name: 'Give to WFMU' })).toBeInTheDocument();
  });

  it('names a station without its place on the dial', () => {
    expect(['WFMU 91.1', 'The Drop 104.7', '104.5 Dave FM', 'The Current'].map(shortName)).toEqual([
      'WFMU',
      'The Drop',
      '104.5 Dave FM',
      'The Current',
    ]);
  });
});
