import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createSampleStore,
  OnAirProvider,
  type SampleSetName,
  type SampleStoreOptions,
} from '../../api';
import Knobs from './index';
import { resetKnobs } from './kept';
import { knobsShown } from './shown';

/** 21 Dec 2026, 18:17 UTC. */
const NOW = Date.UTC(2026, 11, 21, 18, 17) / 1000;

function show(set: SampleSetName = 'house', options: SampleStoreOptions = {}) {
  const s = createSampleStore({ set, clock: () => NOW, ...options });
  const view = render(
    <OnAirProvider store={s.store}>
      <Knobs />
    </OnAirProvider>,
  );
  return { ...s, ...view };
}

const faces = (c: HTMLElement) => [...c.querySelectorAll('.knobs-face:not(.knobs-gone)')];
const who = (c: HTMLElement) => faces(c).map((f) => f.getAttribute('aria-label'));
const main = (c: HTMLElement) =>
  c.querySelector('.knobs-face[data-spot="main"]')?.getAttribute('aria-label');
const tea = () => screen.getByRole('slider', { name: 'Cup of tea to boilermaker' });
const odd = () => screen.getByRole('slider', { name: 'Know the tune to what is this' });
const playKey = () => screen.getByRole('button', { name: 'Play' });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(resetKnobs);

describe('round the back (#275)', () => {
  it('is on the Mac’s page only', () => {
    expect(knobsShown(false)).toBe(true);
    expect(knobsShown(true)).toBe(false);
  });

  it('shows three faces at the first look, and the nearest one’s card', () => {
    const { container } = show();
    expect(faces(container)).toHaveLength(3);
    expect(main(container)).toBe('WMSE 91.7, Milwaukee');
    expect(screen.getByRole('region', { name: 'WMSE 91.7' })).toHaveTextContent(
      'Our guess at where it sits',
    );
  });

  it('gives the knobs as sliders with a name and a value in words', () => {
    show();
    expect(tea()).toHaveValue('70');
    expect(tea()).toHaveAttribute('aria-valuetext', 'Nearer boilermaker');
    expect(odd()).toHaveValue('80');
  });

  it('turns by keyboard, brings others out, and plays nothing', () => {
    const { container, server } = show();
    const before = who(container);
    for (let i = 0; i < 5; i += 1) fireEvent.keyDown(tea(), { key: 'PageDown' });
    fireEvent.keyDown(odd(), { key: 'ArrowLeft' });
    expect(tea()).toHaveValue('0');
    expect(odd()).toHaveValue('75');
    expect(who(container)).not.toEqual(before);
    expect(server.calls.filter((c) => c.startsWith('POST'))).toEqual([]);
  });

  it('turns as a screen reader turns it: through the slider’s own value', () => {
    show();
    fireEvent.change(tea(), { target: { value: '12' } });
    expect(tea()).toHaveValue('12');
  });

  it('turns with a finger dragged, and steps with a tap on a side', () => {
    const { container } = show();
    const knob = container.querySelector('.knob') as HTMLElement;
    fireEvent.pointerDown(knob, { clientX: 60, clientY: 60 });
    fireEvent.pointerMove(knob, { clientX: 20, clientY: 60 });
    fireEvent.pointerUp(knob, { clientX: 20, clientY: 60 });
    expect(tea()).toHaveValue('42');
    // jsdom gives every box no width, so this tap lands right of the middle.
    fireEvent.pointerDown(knob, { clientX: 1, clientY: 1 });
    fireEvent.pointerUp(knob, { clientX: 1, clientY: 1 });
    expect(tea()).toHaveValue('54');
  });

  it('still takes a thumb that rolls a few pixels for a tap', () => {
    const { container } = show();
    const knob = container.querySelector('.knob') as HTMLElement;
    fireEvent.pointerDown(knob, { clientX: 60, clientY: 60 });
    fireEvent.pointerMove(knob, { clientX: 65, clientY: 55 });
    fireEvent.pointerUp(knob, { clientX: 65, clientY: 55 });
    expect(tea()).toHaveValue('82');
  });

  it.each([
    ['down and to the right', 100, 100],
    ['up and to the left', 20, 20],
  ])('never takes a long slide %s for a tap', (_, x, y) => {
    const { container } = show();
    const knob = container.querySelector('.knob') as HTMLElement;
    fireEvent.pointerDown(knob, { clientX: 60, clientY: 60 });
    fireEvent.pointerMove(knob, { clientX: x, clientY: y });
    fireEvent.pointerUp(knob, { clientX: x, clientY: y });
    expect(tea()).toHaveValue('70');
  });

  it('keeps the knobs where they were left', () => {
    const first = show();
    fireEvent.keyDown(tea(), { key: 'End' });
    fireEvent.change(tea(), { target: { value: '5' } });
    first.unmount();
    show();
    expect(tea()).toHaveValue('5');
  });

  it('switches to talk, and a turn of a knob brings the music back', () => {
    const { container } = show();
    press('Talk');
    expect(who(container)).toEqual(['WUNC 91.5, Chapel Hill']);
    fireEvent.keyDown(odd(), { key: 'ArrowUp' });
    expect(who(container)).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Music' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('steps the ones turned away back into the speaker, out of reach, and then they are gone', () => {
    const { container } = show();
    press('Talk');
    const gone = () => [...container.querySelectorAll('.knobs-gone')];
    expect(gone()).toHaveLength(3);
    for (const face of gone()) expect(face).toHaveAttribute('aria-hidden', 'true');
    // jsdom has no AnimationEvent, and React then listens for the old WebKit name.
    for (const face of gone()) {
      for (const name of ['animationend', 'webkitAnimationEnd']) {
        fireEvent(face, new Event(name, { bubbles: true }));
      }
    }
    expect(gone()).toHaveLength(0);
  });

  it('never moves a face in the page, however the knobs rank them, so that it can glide', () => {
    const { container } = show();
    const written = () => faces(container).map((f) => f.getAttribute('aria-label') as string);
    for (const knob of [odd, tea]) {
      for (let i = 0; i < 20; i += 1) {
        fireEvent.keyDown(knob(), { key: 'ArrowDown' });
        expect(written()).toEqual([...written()].sort((a, b) => a.localeCompare(b)));
      }
    }
  });

  it('brings a face to the card on a tap, without playing it', () => {
    const { container, server } = show();
    const other = who(container).find((name) => name !== main(container)) as string;
    press(other);
    expect(main(container)).toBe(other);
    expect(server.calls.filter((c) => c.startsWith('POST'))).toEqual([]);
  });

  it('changes the station only from the Play key', async () => {
    const { server } = show();
    await act(async () => {
      fireEvent.click(playKey());
    });
    expect(server.calls).toContain('POST /api/play/14');
  });

  it('does not wash Play out while the house switches, as no key on the deck does', () => {
    const { store } = show('switching');
    expect(store.getSnapshot().switching).not.toBeNull();
    expect(playKey()).not.toHaveAttribute('aria-disabled');
  });

  it('says why when the speakers are off, as a key on the deck does', async () => {
    const { server, store } = show('no-speakers');
    expect(playKey()).toHaveAttribute('aria-disabled', 'true');
    await act(async () => {
      fireEvent.click(playKey());
    });
    expect(store.getSnapshot().toast?.message).toBe('The speakers are off or not answering');
    expect(server.calls.filter((c) => c.startsWith('POST'))).toEqual([]);
  });
});
