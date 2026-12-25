// WMSE 91.7. The longer text, its sources and what will go stale: docs/station-stories/wmse.md
import type { Story } from './story';

const story: Story = {
  name: 'WMSE 91.7',
  city: 'Milwaukee',
  clock: 'Milwaukee',
  parts: [
    {
      head: 'Where it is',
      words:
        'Milwaukee, 91.7 FM, broadcasting from the downtown campus of the Milwaukee School of Engineering, at 1025 North Broadway.',
    },
    {
      head: 'How it got here',
      words:
        "The school was in radio as early as 1922, with a station that was later sold to a newspaper. Students started a small unlicensed campus station in 1968, and the licensed one, WMSE, went on the air on St. Patrick's Day 1981, a date chosen for the engineers' patron saint.",
    },
    {
      head: 'Who runs it and who pays',
      words:
        "The School of Engineering holds the licence, but the station pays its own way. Members' gifts make up more than two thirds of its yearly budget, and local businesses underwrite programmes. That was not always so: it held its first on-air pledge drive in 1997, and the school ended its funding in 1999. Tom Crawford, the station manager, also has a show.",
    },
    {
      head: 'What makes it sound like itself',
      words:
        "The DJs are volunteers from the community who know their corner well, mostly in three-hour blocks, and most choose what they play. So the dial turns over completely several times a day. Tuesday morning is free jazz. Sunday has jazz at dawn, an hour of classical, three of big band, then salsa, merengue and bachata, mostly in Spanish. There is an afternoon blues slot, a gearhead show, reggae on Thursday night and hours through the middle of the night with a person's name on them. It leans local, too: every Tuesday a Milwaukee act plays a full set live. And requests are welcome on every show: ring the request line and you reach whoever is on.",
    },
    {
      head: 'A thing to know',
      words:
        "Each spring the station holds Rockabilly Chili, a contest between local restaurants' chili. In 2026, its 45th year, it added Radiate, a free day of electronic dance music.",
    },
  ],
  people: [
    'Dr. Sushi, "Dr. Sushi\'s Free Jazz BBQ", Tuesday 9 to noon: European and American jazz at its most adventurous.',
    'Paul Cebar, "Way Back Home", Wednesday 9 to noon: a working musician\'s collection, deep soul and old R&B to Brazil, Cuba and Africa.',
    'Sid McCain and Matt Wild, "Local/Live", Tuesday 6 to 7: a Milwaukee band live, every week since 2005.',
    'Tom Crawford, "Radio Drill Time", Thursday 6 to 9 in the evening: a history lesson in one corner of music each week.',
    'Dewey, "Dewey Gill\'s Big Band Program", Sunday 9 to noon.',
    'Harry O, Poporo, Miguel, José and Vanessa, "Orgullo Latino", Sunday noon to 3.',
  ],
  links: [
    { words: 'wmse.org', href: 'https://wmse.org' },
    { words: 'Give to WMSE', href: 'https://wmse.org/give' },
  ],
};

export default story;
