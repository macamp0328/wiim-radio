// Invented sample material for the history of each station and the saved list. The first row of a
// station's history is always the song its feed names now, so the pool only fills what came before.
export interface SampleSong {
  title: string;
  artist: string;
  album?: string;
  /** Length in seconds. */
  duration: number;
}

export const SONG_POOL: SampleSong[] = [
  { title: 'A Quiet Kind of Loud', artist: 'Ines Halloran', album: 'Overtones', duration: 232 },
  { title: 'River Tax', artist: 'Big Dill & the Pickles', duration: 168 },
  { title: 'Gold Hour', artist: 'Teodoro Lim', album: 'Gold Hour', duration: 276 },
  { title: 'Paper Lanterns', artist: 'The Hollow Pines', album: 'Low Tide Radio', duration: 212 },
  { title: 'Night Bus to Marfa', artist: 'Dolores Vance', album: 'Dry County', duration: 247 },
  { title: 'Summer Kept Its Promise', artist: 'Okapi Choir', duration: 189 },
  {
    title: 'Slow Fire (Remastered)',
    artist: 'Mina Okafor feat. Jules Reyes',
    album: 'Slow Fire',
    duration: 301,
  },
  { title: 'Static on the Porch', artist: 'Juniper & Tin', album: 'Back Rooms', duration: 176 },
  { title: 'Cartwheel', artist: 'Bright Machine', duration: 224 },
  {
    title: 'Hold the Light',
    artist: 'The Velvet Cartographers',
    album: 'Maps of Nowhere',
    duration: 258,
  },
  { title: 'Thirteen Windows', artist: 'Sol Marquez', album: 'Rooftops', duration: 203 },
  { title: 'Moth to Neon', artist: 'Cassette Saints', duration: 195 },
];
