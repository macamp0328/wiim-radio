import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createSampleStore,
  OnAirProvider,
  OnAirSample,
  SAMPLE_SET_NAMES,
  sampleSet,
} from '../../api';
import { Shell } from '../../shell/Shell';
import More, { MoreKey } from './index';
import { savedLine } from './words';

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
const httpsPage = () => `${window.location.origin}/https`;

describe('the More screen in the house', () => {
  it('has a row for each screen behind it, in the order of screen F', () => {
    showOn('house');
    expect(hrefs()).toEqual(['#/map', '#/status', '#/saved', httpsPage(), '#/youtube']);
    expect(link(/^Signal map/)).toHaveAttribute('href', '#/map');
    expect(link(/^Open the status page/)).toHaveAttribute('href', '#/status');
    expect(link(/^Saved songs/)).toHaveAttribute('href', '#/saved');
    expect(link(/^Full screen and HTTPS/)).toHaveAttribute('href', httpsPage());
    expect(link(/^YouTube Music/)).toHaveAttribute('href', '#/youtube');
  });

  it("opens today's /https page, not one under the preview's own folder", () => {
    window.history.replaceState(null, '', '/next/#/more');
    showOn('house');
    const href = link(/^Full screen and HTTPS/).getAttribute('href');
    expect(href).toBe(httpsPage());
    expect(href).toMatch(/^https?:\/\/[^/#]+\/https$/);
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

  it('says ready when nothing plays', () => {
    showOn('stopped');
    expect(screen.getAllByText('ready')).toHaveLength(3);
  });

  it('calls for no attention when a streamer needs a look: Status says that', () => {
    const { container } = showOn('needs-look');
    expect(container).not.toHaveTextContent(/behind|firmware|changed|missed/i);
    expect(container.querySelector('.led[data-tone="amber"], .led[data-tone="red"]')).toBeNull();
    expect(container.querySelector('[data-blink]')).toBeNull();
  });

  it('counts the saved songs and the ones waiting to sync', () => {
    showOn('house');
    expect(link(/^Saved songs/)).toHaveTextContent('3 saved. 1 waiting to sync');
    expect(link(/^YouTube Music/)).toHaveTextContent(
      'Connected. Saved songs go to your On Air playlist',
    );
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

  it('says only the count while the saved list is behind it, just after a save', () => {
    const { saved, now } = sampleSet('house');
    const all = saved.items.map((song) => ({ ...song, playlist_status: 'added' }));
    const stale = { ...saved, items: all, pending: 0 };
    expect(savedLine(all.length + 1, stale, now.youtube ?? null)).toBe('4 saved');
  });

  it('says YouTube Music is not connected', () => {
    showOn('no-youtube');
    expect(link(/^Saved songs/)).toHaveTextContent('3 saved. Not in YouTube Music yet');
    expect(link(/^YouTube Music/)).toHaveTextContent('Not connected');
  });
});

describe('the More screen away from the house', () => {
  it('draws no Status or HTTPS row, and keeps the rest', () => {
    showOn('hosted');
    expect(hrefs()).toEqual(['#/map', '#/saved', '#/youtube']);
    expect(screen.queryByRole('region', { name: 'Streamers' })).toBeNull();
    expect(screen.queryByText(/status page|HTTPS/i)).toBeNull();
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
    expect(key.children).toHaveLength(0);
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
