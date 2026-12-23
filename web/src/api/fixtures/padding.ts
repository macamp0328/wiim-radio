// A station that is not in the lineup (KMHD). It pads the real seventeen to the design's eighteen. Its
// look is the value in docs/design/tokens.md; its song, show and stream address are invented.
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
      18,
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
  ];
}
