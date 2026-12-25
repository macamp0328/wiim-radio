// KALX 90.7. The longer text, its sources and what will go stale: docs/station-stories/kalx.md
import type { Story } from './story';

const story: Story = {
  name: 'KALX 90.7',
  city: 'Berkeley',
  clock: 'Berkeley',
  parts: [
    {
      head: 'Where it is',
      words:
        'Berkeley, 90.7 FM, with studios in the Social Sciences Building on the University of California campus. The signal is a modest 500 watts, aimed at the San Francisco Bay Area.',
    },
    {
      head: 'How it got here',
      words:
        'It started in 1962 as Radio KAL, sent over wires to the university\'s dormitories by a group of students that included Marshall Reed and Jim Welsh, and at first played classical music four hours a day, Sunday to Thursday. It reached FM on 3 October 1967 with 10 watts. It spent some time off the air in the 1970s, and reached 500 watts in the early 1980s. When the campus went remote in March 2020, shows were recorded at home and sent in; by 2022 it was almost all live from the studio again, with bands playing there.',
    },
    {
      head: 'Who runs it and who pays',
      words:
        'The university holds the licence and pays for a few career staff. Everything else, down to replacement turntable parts, is paid for by listeners. The rest of the work is done by volunteers, students and people from the community, who give at least twelve hours a month in one department or another. After three months a volunteer may apply to be trained as a DJ.',
    },
    {
      head: 'What makes it sound like itself',
      words:
        'The DJs are asked not to stay in one lane. In 2012 the university\'s news service described one firm rule, the grandmother policy: a show has to include at least three or four kinds of music that your grandmother would recognise as different. DJs dig through a library that then held 100,000 records and CDs. So expect a set to jump, and the odd hour from a DJ still in training. It is not only music: there is news, sport, talk from around the campus and live bands. The overnight hours are logged to "KALX Overnights", with no DJ named.',
    },
  ],
  people: [
    'Home Alone, "Old & New Dreams", Monday 7 to 9 in the morning.',
    'Rare Earth, "The Rare Earth Show", Monday 9 to noon.',
    'Ears of Maize, "Hot Lasagna", Monday noon to 3.',
    'Test Pattern, "No Motion Picture", Monday 3 to 5.',
    'Deep Mission, Tuesday noon to 3.',
    'alisa, "queen of the cowbell.", Tuesday 3 to 5.',
  ],
  links: [
    { words: 'kalx.berkeley.edu', href: 'https://www.kalx.berkeley.edu' },
    { words: 'Give to KALX', href: 'https://www.kalx.berkeley.edu/donate' },
  ],
};

export default story;
