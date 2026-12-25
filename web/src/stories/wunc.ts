// WUNC 91.5. The longer text, its sources and what will go stale: docs/station-stories/wunc.md
import type { Story } from './story';

const story: Story = {
  name: 'WUNC 91.5',
  city: 'Chapel Hill',
  clock: 'Chapel Hill',
  parts: [
    {
      head: 'Where it is',
      words:
        "Chapel Hill, 91.5 FM, on the University of North Carolina's campus, with news studios in Durham too. The signal reaches across the Research Triangle, and repeaters carry it on into eastern North Carolina and elsewhere.",
    },
    {
      head: 'How it got here',
      words:
        "Students ran an FM station here from 1952 until lightning struck it in 1970. Today's WUNC signed on in April 1976 and became the second NPR member in the state. It used to mix news with classical music and jazz before settling into news and information. Its first programme director, Gary Shivers, also hosted a jazz show, and in 1999 the studios left Swain Hall for a site near the Friday Center.",
    },
    {
      head: 'Who runs it and who pays',
      words:
        'The University of North Carolina at Chapel Hill owns and runs it, but its president said in 2025 that it gets no state money, and that listeners provide roughly 85 percent of revenue. It also sells underwriting to businesses. Federal money was about $800,000 a year, some 5 percent, until Congress took it away in 2025.',
    },
    {
      head: 'What makes it sound like itself',
      words:
        'This is the talking station among these. Most of the week is news: Morning Edition, All Things Considered, Fresh Air, the BBC, and reporting from its own newsroom, which also leads a project on military life and veterans. Then on Friday, Saturday and Sunday nights the talk gives way to Back Porch Music, acoustic and folk music from old-time players of the 1920s and 1930s to songwriters working now, with Celtic and blues along the way.',
    },
    {
      head: 'A thing to know',
      words:
        'Back Porch Music has been on since 1977, and WUNC calls it the longest continuously running show it makes itself. Music had another home here for a while: a separate WUNC Music stream on HD radio ran from 2016 until June 2024, when the BBC World Service took its place.',
    },
  ],
  people: [
    'Freddy Jenkins, "Back Porch Music", Friday and Saturday 8 to midnight, Sunday 8 to 10. Jenkins started at the station in 1979 as a work-study student and helped in the music library.',
  ],
  links: [
    { words: 'wunc.org', href: 'https://www.wunc.org' },
    { words: 'Give to WUNC', href: 'https://www.wunc.org/donate' },
  ],
};

export default story;
