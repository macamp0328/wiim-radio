// WFMU 91.1. The longer text, its sources and what will go stale: docs/station-stories/wfmu.md
import type { Story } from './story';

const story: Story = {
  name: 'WFMU 91.1',
  city: 'Jersey City',
  clock: 'New York',
  parts: [
    {
      head: 'Where it is',
      words:
        'Jersey City, across the Hudson from lower Manhattan, at 43 Montgomery Street. It is on 91.1 FM there, and on 90.1 up in the Hudson Valley.',
    },
    {
      head: 'How it got here',
      words:
        'WFMU went on the air in April 1958 as the station of Upsala College in East Orange. The college ran into trouble and closed in 1995. Just before that, people from the station and its listeners, organised as a nonprofit called Auricle Communications, bought the licence and took WFMU with them. It moved to Jersey City in 1998, and in 2014 it took over its building on Montgomery Street and opened a room for live shows there, Monty Hall. No college and no radio network stands behind it.',
    },
    {
      head: 'Who pays',
      words:
        "Mostly listeners, in an on-air fundraising marathon, and then whatever comes in from the station's record fair. It takes no advertising, no underwriting and no sponsors. There is some foundation and government grant money, with no say over what goes on air. That is the whole bargain: nobody to please but the people listening.",
    },
    {
      head: 'What makes it sound like itself',
      words:
        'There is no playlist and no rotation. Each DJ decides everything in their own hours, so the station changes character every few hours, and on purpose. In one week you can meet 1950s rock and roll, Latin American music from well beyond the usual map, an hour of prog, and an hour of music made by religious cults. Some of it you will love, some of it you will wait out. Both are the point. Most of the DJs are volunteers. Ken Freedman, a DJ there since 1983, has run the station since the mid-1980s and still has a show of their own, "Ken", on Wednesday from 9 to noon.',
    },
    {
      head: 'A thing to know',
      words:
        'When Hurricane Katrina put WWOZ in New Orleans off the air in 2005, WFMU\'s servers carried it online as "WWOZ in Exile" until it could get home.',
    },
  ],
  people: [
    'Clay Pigeon, weekdays 6 to 9 in the morning: the wake-up show, "Wake". A good first hour.',
    'Michael Shelley, Saturday 11 to 1: pop in the widest sense, with interviews.',
    'Rex, "Fool\'s Paradise", Saturday 1 to 3: the lesser-known names of early rock and roll, from 45s.',
    'Evan "Funk" Davies, Tuesday 3 to 6: starts every show in the 1970s, then heads for new releases.',
    'Kevin Nutt, "Sinner\'s Crossroads", Thursday 8 to 9 at night: gospel from tiny labels, home tapes and old church recordings.',
    'Dave the Spazz, "Music To Spazz By", Thursday 9 to midnight: rock and roll played loud and loose.',
  ],
  links: [
    { words: 'wfmu.org', href: 'https://wfmu.org' },
    { words: 'Give to WFMU', href: 'https://pledge.wfmu.org/donate' },
  ],
};

export default story;
