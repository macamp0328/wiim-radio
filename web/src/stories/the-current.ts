// The Current. The longer text, its sources and what will go stale: docs/station-stories/the-current.md
import type { Story } from './story';

const story: Story = {
  name: 'The Current',
  city: 'Minneapolis',
  clock: 'Minneapolis',
  parts: [
    {
      head: 'Where it is',
      words:
        "The Twin Cities, on 89.3 FM. The studio is in Minnesota Public Radio's building on Cedar Street in downtown St. Paul, across the river from Minneapolis. The call letters are KCMP.",
    },
    {
      head: 'How it got here',
      words:
        'For decades 89.3 belonged to St. Olaf College in Northfield, whose station, WCAL, went back to 1920s AM radio. In 2004 the college agreed to sell to Minnesota Public Radio, a sale that some listeners fought, unsuccessfully. The Current started on 24 January 2005. Its first song was "Say Shh" by Atmosphere, a local act, which told you a good deal about the plan.',
    },
    {
      head: 'Who runs it and who pays',
      words:
        'Minnesota Public Radio runs it as one of its three services. It takes no commercials and leans on members: when it was starting, 9,127 people paid $120 each to be Founding Members. It is not untouched by hard times. In 2025 the parent company, American Public Media Group, laid off 30 people, some of them at The Current.',
    },
    {
      head: 'What makes it sound like itself',
      words:
        "It is a station that sounds like one place while playing music from everywhere. Local artists sit in the ordinary run of the day, and on Sunday night The Local Show gives Minnesota music two hours to itself, past and present, helped by the state's arts fund. As for who chooses: in 2013 the company described hosts working from a playlist set by the music director and adding picks of their own. We have found nothing newer, so not every song need be the host's pick.",
    },
    {
      head: 'A thing to know',
      words:
        'Beside the FM signal are other streams from the same house, among them Local Current for Minnesota music, Radio Heartland for Americana and roots, and Carbon Sound for Black music.',
    },
  ],
  people: [
    'Jill Riley, "The Current Morning Show", weekdays 5 to 10, joined partway through by Nilufer Arsala and then Zach McCormick.',
    'Bill DeVille, "United States of Americana", Sunday 7 to 10 in the morning.',
    'Jake Rudh, "Transmission", Saturday 7 to 8 in the morning.',
    'Sanni Brown, "The Message", Saturday 10 to 11 at night.',
    'Diane, "The Local Show", Sunday 7 to 9 at night: Minnesota music.',
  ],
  links: [
    { words: 'thecurrent.org', href: 'https://www.thecurrent.org' },
    { words: 'Give to The Current', href: 'https://support.mpr.org/current-web' },
  ],
};

export default story;
