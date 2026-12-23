import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSampleAudio } from './audio';
import { apiMode, apiModeFor } from './index';
import {
  OnAirProvider,
  resetSharedStore,
  sampleFromAddress,
  useOnAir,
  useServerClock,
} from './react';
import { createSampleStore, OnAirSample } from './sampleStore';

// A tiny piece, the way a feature uses the hook.
function Piece({ label = 'piece' }: { label?: string }) {
  const { stations, playing, mode, actions, inHouse } = useOnAir();
  return (
    <section aria-label={label}>
      <p>
        {stations.length} stations, {playing ? `playing ${playing.name}` : 'stopped'}, {mode},{' '}
        {inHouse ? 'in the house' : 'not in the house'}
      </p>
      <button type="button" onClick={() => void actions.play(11)}>
        play 11
      </button>
      <button type="button" onClick={() => void actions.stop()}>
        stop
      </button>
    </section>
  );
}

function Phone() {
  const { stations, phone, actions } = useOnAir();
  return (
    <>
      <p>
        {stations.length} stations, {phone.status}
      </p>
      <button type="button" onClick={() => actions.setMode('phone')}>
        this phone
      </button>
      <button type="button" onClick={() => void actions.play(11)}>
        play 11
      </button>
    </>
  );
}

afterEach(() => resetSharedStore());

describe('useOnAir with nothing mounted above it', () => {
  it('works, on sample data in a test, and never reaches the network', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<Piece />);
    expect(screen.getByLabelText('piece')).toHaveTextContent('0 stations');
    await waitFor(() =>
      expect(screen.getByLabelText('piece')).toHaveTextContent('17 stations, playing The Current'),
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('shares one store between pieces', async () => {
    render(
      <>
        <Piece label="a" />
        <Piece label="b" />
      </>,
    );
    await waitFor(() => expect(screen.getByLabelText('a')).toHaveTextContent('17 stations'));
    fireEvent.click(screen.getAllByRole('button', { name: 'play 11' })[0] as HTMLElement);
    await waitFor(() => expect(screen.getByLabelText('b')).toHaveTextContent('playing WYEP 91.3'));
  });
});

describe('<OnAirSample>', () => {
  it('makes the hook inside it read a named set, filled in at once', () => {
    render(
      <OnAirSample set="stopped">
        <Piece />
      </OnAirSample>,
    );
    expect(screen.getByLabelText('piece')).toHaveTextContent(
      '17 stations, stopped, house, in the house',
    );
  });

  it('can show several sets on one page, each its own', () => {
    render(
      <>
        <OnAirSample set="house">
          <Piece label="house" />
        </OnAirSample>
        <OnAirSample set="padded">
          <Piece label="padded" />
        </OnAirSample>
        <OnAirSample set="hosted">
          <Piece label="hosted" />
        </OnAirSample>
      </>,
    );
    expect(screen.getByLabelText('house')).toHaveTextContent('17 stations, playing The Current');
    expect(screen.getByLabelText('padded')).toHaveTextContent('18 stations');
    expect(screen.getByLabelText('hosted')).toHaveTextContent('phone, not in the house');
  });

  it('acts on its own sample: a press latches a key there and nowhere else', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(
      <>
        <OnAirSample set="stopped">
          <Piece label="one" />
        </OnAirSample>
        <OnAirSample set="stopped">
          <Piece label="two" />
        </OnAirSample>
      </>,
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'play 11' })[0] as HTMLElement);
    await waitFor(() =>
      expect(screen.getByLabelText('one')).toHaveTextContent('playing WYEP 91.3'),
    );
    expect(screen.getByLabelText('two')).toHaveTextContent('stopped');
    fireEvent.click(screen.getAllByRole('button', { name: 'stop' })[0] as HTMLElement);
    await waitFor(() => expect(screen.getByLabelText('one')).toHaveTextContent('stopped'));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('starts over when the set changes', () => {
    const { rerender } = render(
      <OnAirSample set="stopped">
        <Piece />
      </OnAirSample>,
    );
    expect(screen.getByLabelText('piece')).toHaveTextContent('stopped');
    rerender(
      <OnAirSample set="house">
        <Piece />
      </OnAirSample>,
    );
    expect(screen.getByLabelText('piece')).toHaveTextContent('playing The Current');
  });

  it('still hears the speaker under StrictMode, which runs every effect cleanup once', async () => {
    const audio = createSampleAudio();
    render(
      <StrictMode>
        <OnAirSample set="stopped" audio={audio}>
          <Phone />
        </OnAirSample>
      </StrictMode>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'this phone' }));
    fireEvent.click(screen.getByRole('button', { name: 'play 11' }));
    await waitFor(() => expect(screen.getByText('17 stations, playing')).toBeInTheDocument());
    expect(audio.log[0]).toMatch(/^play /);
  });

  it('takes a set that a test has changed', () => {
    const set = createSampleStore({ set: 'house' }).server.state;
    set.now.stations.length = 4;
    render(
      <OnAirSample set={set}>
        <Piece />
      </OnAirSample>,
    );
    expect(screen.getByLabelText('piece')).toHaveTextContent('4 stations');
  });
});

describe('<OnAirProvider>', () => {
  it('points the hook at a store a test made, so it can look at the sample server and speaker', async () => {
    const sample = createSampleStore({ set: 'hosted' });
    render(
      <OnAirProvider store={sample.store}>
        <Piece />
      </OnAirProvider>,
    );
    expect(screen.getByLabelText('piece')).toHaveTextContent('phone, not in the house');
    fireEvent.click(screen.getByRole('button', { name: 'play 11' }));
    await waitFor(() =>
      expect(screen.getByLabelText('piece')).toHaveTextContent('playing WYEP 91.3'),
    );
    expect(sample.audio.log[0]).toMatch(/^play /);
  });
});

function Clock({ local }: { local: () => number }) {
  return <p>{Math.round(useServerClock(1000) - local())}</p>;
}

describe('useServerClock', () => {
  it("moves on with the server's clock while the page is visible", async () => {
    vi.useFakeTimers();
    try {
      let local = 1_000_000;
      const sample = createSampleStore({ set: 'house', clock: () => local });
      render(
        <OnAirProvider store={sample.store}>
          <Clock local={() => local} />
        </OnAirProvider>,
      );
      const skew = Number(screen.getByText(/-?\d+/).textContent);
      local += 10;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1100);
      });
      // The reading is the phone's clock plus the same skew as before: the phone moved on 10 s.
      expect(Number(screen.getByText(/-?\d+/).textContent)).toBe(skew);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('where the data comes from', () => {
  it('is sample data in the dev server and in tests, the server in a build and under dev:trial', () => {
    expect(apiModeFor('development')).toBe('sample');
    expect(apiModeFor('trial')).toBe('live');
    expect(apiModeFor('production')).toBe('live');
    expect(apiMode).toBe('live');
  });

  it('picks the dev sample set from the address: ?sample=stopped', () => {
    expect(sampleFromAddress('?sample=stopped')).toBe('stopped');
    expect(sampleFromAddress('?x=1&sample=padded')).toBe('padded');
    expect(sampleFromAddress('?sample=nonsense')).toBe('house');
    expect(sampleFromAddress('')).toBe('house');
  });
});

describe('in a build, or under dev:trial', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('reads the real server through same-origin /api, with no code changed', async () => {
    vi.stubEnv('MODE', 'trial');
    const sample = createSampleStore({ set: 'stopped' });
    const asked: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      asked.push(`${init?.method ?? 'GET'} ${String(input)}`);
      return sample.server.fetch(String(input), init);
    });
    render(<Piece />);
    await waitFor(() =>
      expect(screen.getByLabelText('piece')).toHaveTextContent('17 stations, stopped'),
    );
    expect(asked).toContain('GET /api/now');
    expect(asked).toContain('GET /api/saved');
  });
});
