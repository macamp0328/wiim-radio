// Where each station is put, by hand. Every number here is opinion, argued from what the repository
// says about the station (docs/station-research.md, docs/who-picks-the-music.md, docs/station-stories/).
// Songs are made up. Programme names are the stations' own, and their hours are as those files give them.
//
// t: cup of tea (0) to boilermaker (100)      d: know the tune (0) to "what is this?" (100)
// c: classical (0) to rock (100), null where neither end is honest
// roam: how far it ranges, 1 (keeps to one thing) to 5 (anything)
// room: where it hangs out in the house (idea D)

export const PLACES = {
  'KUTX 98.9': {
    t: 52, d: 40, c: 78, roam: 3, room: 'front', song: ['Porchlight Economy', 'The Slow Ferries'],
    why: "Austin's own bands beside new records; about half chosen by the host, 41% of a week's plays were repeats",
  },
  'WFMU 91.1': {
    t: 66, d: 97, c: null, roam: 5, room: 'attic', song: ['Hymn for a Broken Organ', 'Marrow & Tin'],
    why: 'No playlist and no rotation: 1950s rock, prog and music by religious cults in one week',
  },
  'KEXP 90.3': {
    t: 62, d: 68, c: 80, roam: 4, room: 'garage', song: ['Salt Water Signal', 'Nettle Choir'],
    why: 'New music and live sessions; 14% repeats and 1,618 artists in a week',
  },
  'WWOZ 90.7': {
    t: 62, d: 52, c: null, roam: 3, room: 'porch', song: ['Second Line at Noon', 'Bayou Brass Society'],
    why: 'Brass, blues, R&B, Cajun and zydeco, mostly volunteers with their own records',
  },
  'WFMT 98.7': {
    t: 12, d: 34, c: 2, roam: 2, room: 'music', song: ['Serenade in D, II', 'Lakeshore Chamber Players'],
    why: 'Classical and opera, but never only that; the great names are tunes many people know',
  },
  'WXYC 89.3': {
    t: 50, d: 90, c: null, roam: 5, room: 'attic', song: ['Glass Orchard', 'Pale Commuter'],
    why: 'Student freeform that puts unlike records side by side; 18% repeats',
  },
  'The Current': {
    t: 48, d: 24, c: 76, roam: 2, room: 'front', song: ['Snowplow Waltz', 'Hennepin Kids'],
    why: 'Polished indie and 90s favourites; one song played 19 times in a week, 51% repeats',
  },
  'WKCR 89.9': {
    t: 30, d: 82, c: null, roam: 4, room: 'cellar', song: ['Blue Hour, take 3', 'The Marisol Quartet'],
    why: 'Deep jazz, whole days for one musician, then classical, hip-hop and reggae; 8% repeats',
  },
  'WUNC 91.5': {
    talk: true, c: null, roam: 1, room: 'kitchen', song: ['All Things Considered', 'news'],
    why: 'News and talk. It is not on the line at all until Back Porch Music comes on',
  },
  'KXLU 88.9': {
    t: 92, d: 85, c: 97, roam: 4, room: 'garage', song: ['Teeth on the Radiator', 'Sump Pump'],
    why: 'Free-form college radio: punk, noise and metal on weekdays; 9% repeats',
  },
  'WYEP 91.3': {
    t: 42, d: 36, c: 70, roam: 3, room: 'front', song: ['Three Rivers', 'June Harbor'],
    why: 'Easy rock and songwriters by day, turns corners at night; 39% repeats',
  },
  'WNCU 90.7': {
    t: 30, d: 52, c: null, roam: 3, room: 'cellar', song: ['Nocturne for Eleanor', 'Darnell Pike Trio'],
    why: 'Jazz is the spine, with R&B mixed in; gospel and reggae on Sunday',
  },
  '104.5 Dave FM': {
    t: 66, d: 3, c: 74, roam: 2, room: 'party', song: ['Summer of the Station Wagon', 'Night Lantern'],
    why: 'Commercial hits from the 1970s on that you mostly know',
  },
  'WMSE 91.7': {
    t: 64, d: 86, c: null, roam: 5, room: 'attic', song: ['Accordion Meets Fuzz', 'Lake Effect'],
    why: 'Record collectors, a new theme every few hours; 3% repeats, the fewest measured',
  },
  'WXPN 88.5': {
    t: 32, d: 28, c: 64, roam: 3, room: 'porch', song: ['Letters I Kept', 'Hollis Vane'],
    why: 'Songwriters, roots and long interviews; the home of World Cafe; 37% repeats',
  },
  'KALX 90.7': {
    t: 72, d: 94, c: null, roam: 5, room: 'attic', song: ['Kite Without a String', 'Ocelot Parade'],
    why: 'Freeform with a rule to mix kinds of music your grandmother would tell apart; 11% repeats',
  },
  'WNXP 91.1': {
    t: 56, d: 30, c: 72, roam: 2, room: 'front', song: ['Broadway Neon', 'The Cumberland Set'],
    why: 'New indie, soul and hip-hop with Nashville artists; 41% repeats',
  },
  'The Drop 104.7': {
    t: 82, d: 36, c: null, roam: 2, room: 'party', song: ['Colfax Nights', 'Kay Summit'],
    why: 'Hip-hop and R&B that takes requests, with room for local artists',
  },
};

// Programmes that sit somewhere other than their station. A station not named at an hour is at home.
// `room` moves it in the house; `talk` takes it off the line, `talk: false` puts a talker on it.
export const HOURS = [
  { id: 'tue2', label: 'Tuesday, 2 pm', on: {} },
  {
    id: 'tue7',
    label: 'Tuesday, 7 pm',
    on: {
      'WNCU 90.7': { show: 'Democracy Now!', talk: true, room: 'kitchen' },
      'WMSE 91.7': { show: 'Local/Live', song: ['Basement Set', 'The Tin Foxes'], t: 80, d: 78, room: 'garage' },
    },
  },
  {
    id: 'sat1',
    label: 'Saturday, 1 pm',
    on: {
      'KXLU 88.9': { show: 'Alma del Barrio', song: ['Calle de Verano', 'Orquesta Lucero'], t: 74, d: 58, room: 'party' },
      'WFMT 98.7': { show: 'The Saturday opera', song: ['Act II', 'a made-up opera company'], t: 38, d: 32 },
      'WFMU 91.1': { show: "Fool's Paradise", song: ['Jukebox Comet', 'Dot & the Daylights'], t: 76, d: 90 },
      'WWOZ 90.7': { show: 'Tiene Sabor', song: ['Sabor del Río', 'Los Faroles'], t: 74, d: 66, room: 'party' },
    },
  },
  {
    id: 'sat9',
    label: 'Saturday, 9 pm',
    on: {
      'WUNC 91.5': { show: 'Back Porch Music', song: ['Creek Road Reel', 'The Pine Sisters'], talk: false, t: 18, d: 48, room: 'porch' },
      'WXPN 88.5': { show: 'The Blues Show', song: ['Rent Day Shuffle', 'Otis Lanyard'], t: 56, d: 46, room: 'cellar' },
      'WFMT 98.7': { show: 'The Midnight Special', song: ['The Ballad of Lake Shore', 'June Appleby'], t: 36, d: 56, room: 'porch' },
      'KXLU 88.9': { show: 'The Reggae Show', song: ['Harbour Light Riddim', 'The Low Tide Crew'], t: 56, d: 64, room: 'party' },
      'WWOZ 90.7': { show: 'Soul Power', song: ['Hold the Door', 'Velma Raines'], t: 76, d: 52, room: 'party' },
      'WNCU 90.7': { show: 'Saturday soul and blues', song: ['Slow Burner', 'The Eastside Five'], t: 56, d: 42, room: 'party' },
    },
  },
  {
    id: 'sun8a',
    label: 'Sunday, 8 am',
    on: {
      'WXPN 88.5': { show: 'Sleepy Hollow', song: ['Fog on the Fields', 'Elm & Ash'], t: 6, d: 46, room: 'bed' },
      'WFMT 98.7': { show: 'With Heart and Voice', song: ['Morning Canticle', 'a made-up choir'], t: 8, d: 44, room: 'music' },
      'WMSE 91.7': { show: 'Jazz at dawn', song: ['First Ferry', 'Sol Bremer Trio'], t: 20, d: 70, room: 'cellar' },
      'WNCU 90.7': { show: 'Traditional gospel', song: ['Lift Me Early', 'The Carver Singers'], t: 48, d: 36, room: 'music' },
    },
  },
  {
    id: 'sun8p',
    label: 'Sunday, 8 pm',
    on: {
      'WUNC 91.5': { show: 'Back Porch Music', song: ['Creek Road Reel', 'The Pine Sisters'], talk: false, t: 18, d: 48, room: 'porch' },
      'WYEP 91.3': { show: 'Bluegrass Jam Session', song: ['Ridge Runner', 'Hollow Creek Boys'], t: 46, d: 62, room: 'porch' },
      'WXPN 88.5': { show: 'The Folk Show', song: ['Kitchen Lamp', 'Mara Quill'], t: 18, d: 42, room: 'porch' },
      'The Current': { show: 'The Local Show', song: ['Frozen Lake Radio', 'Loon Parade'], t: 56, d: 58, room: 'garage' },
      'WNCU 90.7': { show: 'Public affairs', talk: true, room: 'kitchen' },
    },
  },
];
