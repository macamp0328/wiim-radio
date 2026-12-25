// WNXP 91.1. The longer text, its sources and what will go stale: docs/station-stories/wnxp.md
import type { Story } from './story';

const story: Story = {
  name: 'WNXP 91.1',
  city: 'Nashville',
  clock: 'Nashville',
  parts: [
    {
      head: 'Where it is',
      words:
        'Nashville, 91.1 FM. It is run by Nashville Public Radio, which also runs the news station WPLN and is based on Mainstream Drive, north of downtown.',
    },
    {
      head: 'How it got here',
      words:
        'The frequency has had three lives. From 1971 it was WRVU, the student station of Vanderbilt University. Vanderbilt sold it over public protest, and Nashville Public Radio paid 3.35 million dollars for it and made it a classical station. In 2020 the classical music moved to an HD channel, and on 30 November that year 91.1 came back as WNXP, short for Nashville\'s music experience.',
    },
    {
      head: 'Who runs it and who pays',
      words:
        'Nashville Public Radio, a nonprofit. Listeners and members pay, and there are on-air fund drives. The station says that since federal funding was lost it is paid for entirely by its audience.',
    },
    {
      head: 'What makes it sound like itself',
      words:
        'It is a discovery station with a home town. It was set up to back the Nashville music scene, and each month it picks a Nashville artist to play often, with a feature story, playlists and a filmed session. The Nashville you hear is indie rock and pop, rap, soul and R&B. Monday to Thursday, named hosts carry most of 7 in the morning to 9 at night, then comes an hour set aside for one kind of thing, then an unhosted "Music Mix" overnight. We have not found anyone saying how much of an hour the hosts choose. A stream may open with a short advert.',
    },
  ],
  people: [
    'Celia Gregory, weekday mornings 7 to 11.',
    'Jude Mason, weekdays 11 to 2.',
    'Marquis Munson, the music director, Monday to Thursday 5 to 9; also "Soulphonic Sounds", soul classics, forgotten ones and new soul and funk, Friday and Sunday 6 to 8.',
    'Michael Pollard, "The Cypher", Tuesday 9 to 10 at night: hip-hop from its founders to its newest.',
    'Carlos Partee and Justin Causey, "Cashville Radio", Thursday 9 to 10 at night: talk about the city with a playlist of Nashville hip-hop and R&B.',
  ],
  links: [
    { words: 'wnxp.org', href: 'https://wnxp.org' },
    { words: 'Give to WNXP', href: 'https://wnxp.org/donate/' },
  ],
};

export default story;
