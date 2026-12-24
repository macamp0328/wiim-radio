// Two "about this station" pieces (#321), as the page tells them. Their sources and what will go
// stale are written up with the pieces in pull request #360. Read on 24 Dec 2026. WWOZ's own site refused the
// reader, so its history is not checked against it: that is one reason these are the Mac's only.

export interface Story {
  name: string;
  city: string;
  clock: string; // whose time the hours are
  choose: string;
  parts: readonly { head: string; words: string }[];
  people: readonly string[];
  links: readonly { words: string; href: string }[];
}

export const STORIES: readonly Story[] = [
  {
    name: 'WFMU 91.1',
    city: 'Jersey City',
    clock: 'New York',
    choose: 'Anything at all, picked by whoever is on. The wildest station on the dial.',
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
  },
  {
    name: 'WWOZ 90.7',
    city: 'New Orleans',
    clock: 'New Orleans',
    choose:
      'New Orleans around the clock: jazz, blues, R&B, Cajun and zydeco, picked by volunteers.',
    parts: [
      {
        head: 'Where it is',
        words:
          'New Orleans, 90.7 FM. The studio is upstairs in the old Jax Brewery, on the edge of the French Quarter beside the river.',
      },
      {
        head: 'How it got here',
        words:
          'Two brothers, Walter and Jerry Brock, spent the second half of the 1970s trying to get a station on the air for the city\'s own music. It went live in December 1980 from a small transmitter shack across the river in Bridge City, and within months moved into two rooms above Tipitina\'s, the Uptown music club. From there it went to Armstrong Park, and after Hurricane Katrina to the French Quarter. When the storm took it off the air in August 2005 it kept going online as "WWOZ in Exile", carried by WFMU in New Jersey, came back over the air from Baton Rouge that October, and was broadcasting from New Orleans again in December.',
      },
      {
        head: 'Who runs it and who pays',
        words:
          'The New Orleans Jazz & Heritage Foundation, the nonprofit behind Jazz Fest, has held the licence since 1986. The station is paid for by listeners, with membership drives twice a year where local musicians turn up and play. Like other public stations it lost its federal money in 2025. Beth Arroyo Utterback has been general manager since 2017. The hosts are volunteers, and much of what they play comes from their own collections.',
      },
      {
        head: 'What makes it sound like itself',
        words:
          "A weekday has a shape. Traditional jazz mid-morning, then the New Orleans Music Show over lunch, blues or soul in the early afternoon, jazz at drive time and mostly R&B into the evening. Some nights end with a show called the Kitchen Sink. Weekends travel: Latin music and Brazil on Saturday, and on Sunday jazz, gospel, old-time country, Cajun and zydeco. A different person takes each day's slot, so the Tuesday lunch and the Wednesday lunch do not sound alike. And every Jazz Fest, it broadcasts live from the fairgrounds.",
      },
    ],
    people: [
      'Soul Sister, "Soul Power", Saturday 8 to 10 at night.',
      'Hazel the Delta Rambler, Sunday 10 to noon: old-time country and bluegrass.',
      'Yolanda Estrada, "Tiene Sabor", Saturday noon to 2: Latin music.',
      'Baba Geno, "Spirits of Congo Square", Sunday 8 to 10 at night.',
      "Missy Bowen, Wednesday 11 to 2, and Cole Williams, Tuesday 11 to 2, two of the New Orleans Music Show's hosts.",
      'Andrew Grafe, "Blues Eclectic", Monday 2 to 4.',
    ],
    links: [
      { words: 'wwoz.org', href: 'https://www.wwoz.org' },
      { words: 'Give to WWOZ', href: 'https://www.wwoz.org/donate/' },
    ],
  },
];
