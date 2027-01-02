import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleStore,
  createStore,
  forgetEvened,
  isEvened,
  OnAirProvider,
  OnAirSample,
  SAMPLE_SET_NAMES,
  sampleSet,
  VOLUME_READ_MS,
  type YouTubeStatus,
} from '../../api';
import { Shell } from '../../shell/Shell';
import More, { MoreKey } from './index';
import { savedLine, streamersLine } from './words';

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

const showOn = (set: Parameters<typeof sampleSet>[0]) =>
  render(
    <OnAirSample set={set}>
      <More />
    </OnAirSample>,
  );

const hrefs = () => screen.getAllByRole('link').map((link) => link.getAttribute('href'));
const link = (name: RegExp) => screen.getByRole('link', { name });

describe('the More screen in the house', () => {
  it('has a row for each screen behind it, the two knobs first (#275)', () => {
    showOn('house');
    expect(hrefs()).toEqual([
      '#/knobs',
      '#/screensaver',
      '#/map',
      '#/stations',
      '#/changes',
      '#/status',
      '#/saved',
    ]);
    expect(link(/^Signal map/)).toHaveAttribute('href', '#/map');
    expect(link(/^Screensaver/)).toHaveAttribute('href', '#/screensaver');
    expect(link(/^Open the status page/)).toHaveAttribute('href', '#/status');
    expect(link(/^Saved songs/)).toHaveAttribute('href', '#/saved');
  });

  it('has no row for the set-up pages that only cluttered it', () => {
    showOn('house');
    expect(screen.queryByText(/HTTPS|YouTube Music/)).toBeNull();
  });

  it('lists the streamers and says how many are on', () => {
    showOn('house');
    const panel = screen.getByRole('region', { name: 'Streamers' });
    const names = (sampleSet('house').now.devices ?? []).map((d) => d.name);
    expect(names).toHaveLength(3);
    for (const name of names) expect(within(panel).getByText(name)).toBeInTheDocument();
    expect(within(panel).getAllByText('playing')).toHaveLength(3);
    expect(within(panel).getByText('3 of 3 streamers are on')).toBeInTheDocument();
  });

  it('says a switched-off streamer is off', () => {
    showOn('mini-off');
    expect(screen.getByText('off')).toBeInTheDocument();
    expect(screen.getByText('2 of 3 streamers are on')).toBeInTheDocument();
  });

  it('does not say a streamer in some other group is playing', () => {
    const set = sampleSet('house');
    const kitchen = set.now.devices?.[1];
    if (!kitchen) throw new Error('sample house is missing streamers');
    kitchen.synced = false;
    render(
      <OnAirSample set={set}>
        <More />
      </OnAirSample>,
    );
    expect(screen.getByText('Kitchen').closest('li')).toHaveTextContent('Kitchenready');
    expect(screen.getAllByText('playing')).toHaveLength(2);
  });

  it('says ready when nothing plays', () => {
    showOn('stopped');
    expect(screen.getAllByText('ready')).toHaveLength(3);
  });

  it('flags a streamer that needs a look, as screen F draws it', () => {
    showOn('needs-look');
    const panel = screen.getByRole('region', { name: 'Streamers' });
    const row = (name: string) => within(panel).getByText(name).closest('li') as HTMLElement;
    const lamp = (name: string) => row(name).querySelector('.led');
    expect(within(row('Kitchen')).getByText('presets behind')).toHaveAttribute('data-look', 'true');
    expect(within(row('Bedroom')).getByText('firmware changed')).toHaveAttribute(
      'data-look',
      'true',
    );
    expect(lamp('Kitchen')).toHaveAttribute('data-tone', 'amber');
    expect(lamp('Bedroom')).toHaveAttribute('data-tone', 'amber');
    expect(lamp('Living room')).toHaveAttribute('data-tone', 'green');
    expect(panel).toHaveTextContent(
      'Kitchen missed a lineup change. Status puts it right in two taps.',
    );
    expect(panel).toHaveTextContent(
      'Bedroom needs a look after a firmware change. Status says why.',
    );
    expect(panel).not.toHaveTextContent('streamers are on');
  });

  it('has nothing amber when every streamer is well or off', () => {
    const { container } = showOn('mini-off');
    expect(container.querySelector('.led[data-tone="amber"], [data-look]')).toBeNull();
  });

  it('names every streamer that missed a lineup change', () => {
    const devices = sampleSet('house').now.devices ?? [];
    const behind = devices.map((d) => ({
      ...d,
      presets: { behind: 1, of: 12, lines: [], checked: 0 },
    }));
    expect(streamersLine(behind)).toBe(
      'Living room, Kitchen and Bedroom missed a lineup change. Status puts them right, two taps each.',
    );
  });

  it('counts the saved songs and the ones waiting to sync', () => {
    showOn('house');
    expect(link(/^Saved songs/)).toHaveTextContent('3 saved. 1 waiting to sync');
  });

  it('says when the YouTube Music sign-in has run out', () => {
    const set = sampleSet('house');
    const status = { ...set.saved.youtube, connected: false, auth_expired: true };
    set.saved.youtube = status;
    set.now.youtube = status;
    render(
      <OnAirSample set={set}>
        <More />
      </OnAirSample>,
    );
    expect(link(/^Saved songs/)).toHaveTextContent('3 saved. YouTube sign-in expired');
  });

  it('says when every saved song is in YouTube Music, and when none is saved', () => {
    const all = sampleSet('house');
    for (const song of all.saved.items) song.playlist_status = 'added';
    all.saved.pending = 0;
    render(
      <OnAirSample set={all}>
        <More />
      </OnAirSample>,
    );
    expect(link(/^Saved songs/)).toHaveTextContent('3 saved. They are in YouTube Music too');
    cleanup();

    const none = sampleSet('house');
    none.saved.items = [];
    none.saved.pending = 0;
    none.now.saved_count = 0;
    render(
      <OnAirSample set={none}>
        <More />
      </OnAirSample>,
    );
    expect(link(/^Saved songs/)).toHaveTextContent('Nothing saved yet');
  });

  it('says the sign-in has run out with nothing saved too', () => {
    const { now } = sampleSet('house');
    const status = { ...(now.youtube as YouTubeStatus), connected: false, auth_expired: true };
    expect(savedLine(0, null, status)).toBe('Nothing saved yet. YouTube sign-in expired');
    expect(savedLine(0, null, now.youtube ?? null)).toBe('Nothing saved yet');
  });

  it('says only the count while the saved list is behind it, just after a save', () => {
    const { saved, now } = sampleSet('house');
    const all = saved.items.map((song) => ({ ...song, playlist_status: 'added' }));
    const stale = { ...saved, items: all, pending: 0 };
    expect(savedLine(all.length + 1, stale, now.youtube ?? null)).toBe('4 saved');
  });

  it('says the saved songs are not in YouTube Music when it is not connected', () => {
    showOn('no-youtube');
    expect(link(/^Saved songs/)).toHaveTextContent('3 saved. Not in YouTube Music yet');
  });
});

describe('the More screen before the first answer', () => {
  it('holds the place of the streamers, so that nothing below them moves when they come', () => {
    const { store } = createSampleStore({ set: 'house' });
    // Never started: it has been told nothing yet.
    const blank = createStore({
      client: createClient({ fetch: () => new Promise(() => {}) }),
      audio: createSampleAudio(),
    });
    render(
      <OnAirProvider store={blank}>
        <More />
      </OnAirProvider>,
    );
    const panel = screen.getByRole('region', { name: 'Streamers' });
    expect(panel.querySelectorAll('.more-streamer')).toHaveLength(
      store.getSnapshot().devices.length,
    );
    expect(within(panel).queryAllByRole('listitem')).toHaveLength(0);
    expect(within(panel).getByText('Looking for the streamers...')).toBeInTheDocument();
    expect(link(/^Saved songs/)).not.toHaveTextContent('Nothing saved');
    expect(hrefs()).toEqual([
      '#/knobs',
      '#/screensaver',
      '#/map',
      '#/stations',
      '#/changes',
      '#/status',
      '#/saved',
    ]);
  });
});

describe('the More screen on the public site', () => {
  it('has a row for Status, and none for the streamers or saved songs', () => {
    showOn('hosted');
    expect(hrefs()).toEqual([
      '#/screensaver',
      '#/map',
      '#/stations',
      '#/changes',
      '#/status',
      '/privacy',
    ]);
    expect(link(/^Status/)).toHaveTextContent('StatusHow each station is answering');
    expect(screen.queryByRole('region', { name: 'Streamers' })).toBeNull();
    expect(document.body.textContent).not.toMatch(
      /streamer|house|Mac\b|saved|YouTube|status page|comes later/i,
    );
  });

  it('opens the privacy page in a tab of its own, so the radio plays on', () => {
    showOn('hosted');
    expect(link(/^Privacy/)).toHaveAttribute('target', '_blank');
  });

  it('can bring the welcome letter back, and only there (#571)', () => {
    showOn('hosted');
    expect(screen.getByRole('button', { name: /^What is this\?/ })).toBeVisible();
    cleanup();
    showOn('house');
    expect(screen.queryByRole('button', { name: /^What is this\?/ })).toBeNull();
  });

  it('says what is behind the More key without promising saved songs', () => {
    render(
      <OnAirSample set="hosted">
        <MoreKey />
      </OnAirSample>,
    );
    expect(link(/^More/)).toHaveAccessibleName('More: the map, the screensaver and status');
    cleanup();
    render(
      <OnAirSample set="house">
        <MoreKey />
      </OnAirSample>,
    );
    expect(link(/^More/)).toHaveAccessibleName('More: the map, the screensaver and saved songs');
  });
});

describe('the More key', () => {
  it.each(SAMPLE_SET_NAMES)('is a plain key with no dot on the %s sample', (set) => {
    render(
      <OnAirSample set={set}>
        <MoreKey />
      </OnAirSample>,
    );
    const key = link(/^More/);
    expect(key).toHaveAttribute('href', '#/more');
    expect(key.textContent).toBe('More');
    // Its icon and its word, and nothing else.
    expect([...key.children].map((part) => part.localName)).toEqual(['svg', 'span']);
  });

  it('opens the More screen, and the back crumb closes it', async () => {
    const { store } = createSampleStore({ set: 'house' });
    render(
      <OnAirProvider store={store}>
        <Shell />
      </OnAirProvider>,
    );
    expect(screen.queryByRole('region', { name: 'More' })).toBeNull();

    link(/^More:/).click();
    const more = await screen.findByRole('region', { name: 'More' });
    expect(window.location.hash).toBe('#/more');
    expect(within(more).getByRole('link', { name: /^Signal map/ })).toBeInTheDocument();

    within(more).getByRole('link', { name: 'Back to the deck' }).click();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'More' })).toBeNull());
    store.destroy();
  });
});

describe('the switch for evening the stations out (#247)', () => {
  const row = () => screen.queryByRole('button', { name: /^Even out loud stations/ });
  /** More as it stands once the browser has said whether it keeps a volume. */
  const open = async (set: Parameters<typeof sampleSet>[0]) => {
    showOn(set);
    await act(() => vi.advanceTimersByTimeAsync(VOLUME_READ_MS));
  };
  beforeEach(() => {
    vi.useFakeTimers();
    forgetEvened();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.localStorage.clear();
    forgetEvened();
  });

  it('is on where nothing is kept, comes up when tapped and stays off', async () => {
    await open('hosted');
    expect(row()).toHaveAttribute('aria-pressed', 'true');
    expect(row()).toHaveTextContent('On: loud ones play softer');
    fireEvent.click(row() as HTMLElement);
    expect(row()).toHaveAttribute('aria-pressed', 'false');
    expect(row()).toHaveTextContent('Off');
    expect(isEvened()).toBe(false);
    cleanup();
    forgetEvened(); // a reload
    await open('hosted');
    expect(row()).toHaveAttribute('aria-pressed', 'false');
  });

  it('is not on the Mac’s page, where the streamers do the playing', async () => {
    await open('house');
    expect(row()).toBeNull();
  });

  it('is not there where the browser ignores a page’s volume, as on an iPhone', async () => {
    // Reads back as set at first, and full a moment later.
    vi.stubGlobal(
      'Audio',
      class {
        private set = 1;
        get volume() {
          return this.set;
        }
        set volume(next: number) {
          this.set = next;
          setTimeout(() => {
            this.set = 1;
          }, 7);
        }
      },
    );
    await open('hosted');
    expect(row()).toBeNull();
    // The rows around it are there all the same.
    expect(screen.getByRole('button', { name: /^Button sounds/ })).toBeInTheDocument();
  });
});
