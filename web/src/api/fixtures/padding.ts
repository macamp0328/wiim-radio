// Five stations that are not in the lineup (KALX, KMHD, KUVO, WMOT, WFMU). They pad the real
// thirteen to the design's eighteen, so the tray has to scroll. Their looks are the values in
// docs/design/tokens.md; their songs, shows and stream addresses are invented.
import type { Look, Station } from '../types';

function look(
  hue: number,
  lightness: number,
  kind: string,
  period: number | null,
  lat: number,
  lon: number,
  zone: string,
  frequency: number,
): Look {
  return { hue, lightness, pulse: { kind, period }, lat, lon, zone, frequency, signal: true };
}

/** `now` is the recorded moment (seconds); songs started a little before it. */
export function paddingStations(now: number): Station[] {
  const row = (
    slot: number,
    name: string,
    city: string,
    tag: string,
    quality: string,
    l: Look,
    song: {
      title: string;
      artist: string;
      album?: string;
      duration: number;
      ago: number;
      show: string;
    },
  ): Station => ({
    slot,
    preset: false,
    name,
    city,
    tag,
    quality,
    url: `https://sample.invalid/stream/${slot}`,
    logo: '',
    look: l,
    stale: false,
    title: song.title,
    artist: song.artist,
    ...(song.album ? { album: song.album } : {}),
    show: song.show,
    started: now - song.ago,
    duration: song.duration,
  });
  return [
    row(
      14,
      'KALX 90.7',
      'Berkeley',
      'College / eclectic',
      '128k MP3',
      look(108, 0.84, 'shimmer', 3.6, 37.87, -122.27, 'America/Los_Angeles', 90.7),
      {
        title: 'Paper Lanterns',
        artist: 'The Hollow Pines',
        album: 'Low Tide Radio',
        duration: 212,
        ago: 61,
        show: 'Late Shift',
      },
    ),
    row(
      15,
      'KMHD 89.1',
      'Portland',
      'Jazz',
      '128k AAC',
      look(146, 0.8, 'swing', 2.1, 45.52, -122.68, 'America/Los_Angeles', 89.1),
      {
        title: 'Thirteen Windows',
        artist: 'Sol Marquez',
        album: 'Rooftops',
        duration: 203,
        ago: 140,
        show: 'Jazz Crossroads',
      },
    ),
    row(
      16,
      'KUVO 89.3',
      'Denver',
      'Jazz / Latin',
      '128k MP3',
      look(210, 0.74, 'swing', 2.6, 39.74, -104.99, 'America/Denver', 89.3),
      {
        title: 'Night Bus to Marfa',
        artist: 'Dolores Vance',
        album: 'Dry County',
        duration: 247,
        ago: 33,
        show: 'The Afternoon Mix',
      },
    ),
    row(
      17,
      'WMOT 89.5',
      'Nashville',
      'Roots / AAA',
      '128k MP3',
      look(244, 0.66, 'breathe', 3.0, 36.16, -86.78, 'America/Chicago', 89.5),
      {
        title: 'Static on the Porch',
        artist: 'Juniper & Tin',
        album: 'Back Rooms',
        duration: 176,
        ago: 98,
        show: 'Roots Hour',
      },
    ),
    row(
      18,
      'WFMU 91.1',
      'Jersey City',
      'Freeform',
      '128k MP3',
      look(310, 0.66, 'shimmer', 6, 40.72, -74.06, 'America/New_York', 91.1),
      {
        title: 'Moth to Neon',
        artist: 'Cassette Saints',
        duration: 195,
        ago: 77,
        show: 'Wake and Bake',
      },
    ),
  ];
}
