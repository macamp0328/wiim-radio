// Every text style, with its job: what the bench page draws and type.test.ts holds against
// tokens.css. The values live in tokens.css alone.

export const FACES = [
  { face: 'name', title: 'Round letters: what is moulded on the radio' },
  { face: 'label', title: 'Display letters: what the radio reports' },
  { face: 'hand', title: 'The pen: a person, and what they write or say' },
] as const;

/** [style, size token, face, job, words to show it with] */
export const TEXT_STYLES = [
  ['sign', 'sign', 'name', 'The ON AIR light, and nothing else', 'ON AIR'],
  ['heading', 'heading', 'name', 'The top of a screen or a sheet', 'Signal map'],
  ['title', 'title', 'name', 'A heading inside a sheet or a box', 'No speakers are on'],
  ['name', 'name', 'name', 'A station, the song on air, a row, a wide key', 'The Current'],
  ['key', 'key', 'name', 'A name on a station key, a medium key', 'WQXR'],
  ['key-small', 'key-small', 'name', 'A word on a small key, a show in the Guide', 'Last 10'],
  ['talk', 'talk', 'label', 'A sentence, in ordinary letters', 'Where the stations are'],
  ['readout', 'readout', 'label', 'Song boxes, times, places, tags', 'Hot Blooded 1:43 / 3:55'],
  [
    'paper-title',
    'paper-title',
    'hand',
    'The top of a sheet of paper',
    'Saved, from every station',
  ],
  ['paper-song', 'paper-song', 'hand', 'A song on paper', 'Static on the Porch'],
  ['paper-letter', 'paper-song', 'hand', 'A letter on paper', 'Picked by somebody who loves it'],
  ['paper-note', 'paper-note', 'hand', 'An artist, a DJ, a time or a hint', 'Juniper & Tin'],
  ['person', 'person', 'hand', 'The artist on air', 'Wyclef Jean'],
] as const;
