// KXLU 88.9. The longer text, its sources and what will go stale: docs/station-stories/kxlu.md
import type { Story } from './story';

const story: Story = {
  name: 'KXLU 88.9',
  city: 'Los Angeles',
  clock: 'Los Angeles',
  parts: [
    {
      head: 'Where it is',
      words:
        "Los Angeles, 88.9 FM, on the Westchester campus of Loyola Marymount University, up on the bluffs on the city's west side. The signal is a small one for so big a city, about 3,000 watts, reaching roughly 30 miles; the stream goes everywhere.",
    },
    {
      head: 'How it got here',
      words:
        'It has broadcast from the university since 1957. In 1973 two students, Enrique "Kiki" Soto and Raul Villa, started Alma del Barrio, a Latin music programme that is still going more than fifty years later.',
    },
    {
      head: 'Who runs it and who pays',
      words:
        "The licence is held by the university's trustees, and students, faculty and volunteers run it. It calls itself listener-supported and plays no commercials. Its yearly drive, Fundrazor, raised about $155,000 in 2025 for the station and student scholarships, which the university's own account called a record.",
    },
    {
      head: 'What makes it sound like itself',
      words:
        "Two stations in one. Weekdays are free-form: independent rock, punk, noise, metal, electronic, jazz, classical and even a children's slot turn up, and the station says it exists to give overlooked artists and styles a way in. Then Saturday and Sunday, from 6 in the morning to 6 in the evening, are given mostly to Alma del Barrio and salsa, with an hour of Brazilian music inside it. In the small hours some blocks are archive reruns.",
    },
    {
      head: 'A thing to know',
      words:
        "Demolisten, on Friday evenings, has played demo tapes from unsigned bands since 1984. If you want to hear a group before anyone has put money behind it, that is the place. Another door in is the Wildwood Flower Radio Hour on Tuesday nights, which had 118 live sessions in the studio by the university's latest count.",
    },
  ],
  people: [
    '"Alma del Barrio", Saturday and Sunday, most of the daylight hours.',
    '"Demolisten", Friday 6 to 8 at night.',
    'Junor Francis, "The Reggae Show", Saturday 8 to 11 at night.',
    'Reverend Dan, "Music for Nimrods", Saturday 3 to 6 in the morning, and "Lunch Brigade", Tuesday noon to 2.',
    'Mystic Pete, "In a Dream", Saturday 11 at night to 2.',
    'Charles Sharp, "Trilogy", Wednesday 9 to 10 at night.',
    'Pat Murphy, "Alien Air Music", Sunday 8 to 10 at night.',
  ],
  links: [
    { words: 'kxlu.com', href: 'https://kxlu.com' },
    { words: 'Give to KXLU', href: 'https://kxlu.com/donate/' },
  ],
};

export default story;
