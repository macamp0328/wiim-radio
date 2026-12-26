// WNCU 90.7. The longer text, its sources and what will go stale: docs/station-stories/wncu.md
import type { Story } from './story';

const story: Story = {
  name: 'WNCU 90.7',
  city: 'Durham',
  clock: 'Durham',
  parts: [
    {
      head: 'Where it is',
      words:
        'Durham, North Carolina, 90.7 FM, with 50,000 watts across the Triangle and beyond. It is at North Carolina Central University, in the Farrison-Newton Communications Building. In March 2026 it moved into renovated rooms there, with a glass-walled studio at the front where passers-by can watch a host at work.',
    },
    {
      head: 'How it got here',
      words:
        'The university, a historically Black one, had the idea in the 1980s. The station tested its signal in July 1995 and went on the air that August. For decades its tapes and discs sat in boxes and filing cabinets. A preservation project for Black college radio paid to have them digitised, and in October 2025 nearly 400 hours came back to the university: jazz, gospel and campus programmes.',
    },
    {
      head: 'Who runs it and who pays',
      words:
        'North Carolina Central University holds the licence and runs it; Lackisha Freeman, who studied there, is the general manager. The station asks listeners for gifts, one time or recurring, sells underwriting to businesses and takes donated cars. It is also where students train, with an online channel of their own, AudioNet.',
    },
    {
      head: 'What makes it sound like itself',
      words:
        "Jazz is the spine: mornings, middays, afternoons and most nights, with rhythm and blues mixed into some of it. Around that sits the rest of a Black American record shelf. Friday night turns to funk, then old underground hip-hop. Saturday runs from soul through older classics and 1970s funk to two blues shows. Sunday is five hours of traditional gospel, then more gospel, then four hours of reggae and dancehall. There is talk too: Democracy Now! at 7 on weekdays, and public affairs on Sunday evening, some of it from the university's law professors.",
    },
    {
      head: 'Who chooses',
      words:
        'Overnight, a set of rotating jazz hosts each bring their own taste. The daytime shows have hosts, and nothing we read says who picks their records.',
    },
  ],
  people: [
    'Jasmyn Harper, weekdays 7 to 11 in the morning: classic jazz with a touch of R&B.',
    'Dr. Tim Holley, "The Midday Jazz Adjustment", weekdays 11 to 1: a member of the university\'s music faculty, a cellist, and a nephew of the bassist Major Holley.',
    'DL Underdue, weekdays 3 to 7 in the afternoon: mainstream and contemporary jazz with a dash of R&B.',
    'DL, "Reggae Scene", Sunday 2 to 6 in the afternoon: reggae and dancehall, old and new.',
    'Carolyn Pettiford Ryals, "Hallelujah Praise", Sunday 6 to 11 in the morning.',
    'Jim Davis, "8-Track Flashback", Saturday noon to 4: from the late 1940s to the 1960s.',
    'Howard Burchette, "The Funk Show", Saturday 4 to 7.',
    'Al Dawson, "All Blues Central", Saturday 9 to 11 at night.',
  ],
  links: [
    { words: 'wncu.org', href: 'https://www.wncu.org' },
    { words: 'Give to WNCU', href: 'https://www.wncu.org/ways-to-support/' },
  ],
};

export default story;
