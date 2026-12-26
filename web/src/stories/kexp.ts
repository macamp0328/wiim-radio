// KEXP 90.3. The longer text, its sources and what will go stale: docs/station-stories/kexp.md
import type { Story } from './story';

const story: Story = {
  name: 'KEXP 90.3',
  city: 'Seattle',
  clock: 'Seattle',
  parts: [
    {
      head: 'Where it is',
      words:
        "Seattle, on 90.3 FM, in a home at Seattle Center, in the buildings left from the 1962 World's Fair, with a public room you can walk into. Since 2024 the programming has also gone out on 92.7 to the San Francisco Bay Area.",
    },
    {
      head: 'How it got here',
      words:
        "It began in 1972 as KCMU, ten watts run by University of Washington students. In 1981, short of money, it turned to new rock and started asking the public for help. Through the 1980s it gave Seattle's own bands air when commercial radio would not, and HistoryLink has it that Nirvana were first heard on the radio there. In the early 1990s management and volunteers fought bitterly, partly over paid DJs, and it went to court; by 1997 the volunteer DJs were gone. In 2001, with help from Paul Allen and his music museum, KCMU became KEXP.",
    },
    {
      head: 'Who runs it and who pays',
      words:
        'A nonprofit, Friends of KEXP, which has held the licence since 2014. The University of Washington is still an affiliate. More than 30,000 listeners give money, alongside business supporters, foundations and some public funding, and hundreds of people volunteer.',
    },
    {
      head: 'What makes it sound like itself',
      words:
        "Two things. The first is the DJ's hand: they programme their own shows, taking about half from a rotation list the music director sets and choosing the rest. The second is the live session. Bands play in the station's own room, hundreds of performances and events a year, and the films of them travel far beyond the signal. Weekdays follow a steady run of daytime DJs; nights and weekends split into shows for hip hop, African music, punk, reggae, roots and Indigenous artists.",
    },
    {
      head: 'A thing to know',
      words:
        'The station was early online. In 2000 it began streaming at a quality it says nobody else then offered, and in 2002 it put up a two week archive of its shows. In 2018 an anonymous listener left it nearly ten million dollars.',
    },
  ],
  people: [
    'Eva Walker, "Early", weekdays 5 to 7 in the morning.',
    'John Richards, "The Morning Show", weekdays 7 to 10.',
    'Cheryl Waters, "The Midday Show", weekdays 10 to 1.',
    'Larry Mizell, Jr., "The Afternoon Show", weekdays 1 to 4.',
    'Kevin Cole, "Drive Time", Tuesday to Friday 4 to 7.',
    'Kid Hops, "Positive Vibrations", Saturday 9 to noon: Jamaican music.',
    'Greg Vandy, "The Roadhouse", Sunday 9 to noon: blues and other American roots.',
  ],
  links: [
    { words: 'kexp.org', href: 'https://www.kexp.org' },
    { words: 'Give to KEXP', href: 'https://www.kexp.org/donate/' },
  ],
};

export default story;
