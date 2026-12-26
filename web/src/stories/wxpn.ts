// WXPN 88.5. The longer text, its sources and what will go stale: docs/station-stories/wxpn.md
import type { Story } from './story';

const story: Story = {
  name: 'WXPN 88.5',
  city: 'Philadelphia',
  clock: 'Philadelphia',
  parts: [
    {
      head: 'Where it is',
      words:
        'Philadelphia, 88.5 FM, at 3025 Walnut Street, sharing a building with the music venue World Cafe Live. Its signal and its relays reach past the city into New Jersey, Delaware, Maryland and central Pennsylvania.',
    },
    {
      head: 'How it got here',
      words:
        'It began in 1945 as a University of Pennsylvania station on AM that reached the campus through its wiring, and got a 10 watt FM licence in 1957. It nearly lost that licence: after an obscenity complaint about one of its programmes, the Federal Communications Commission refused to renew it in 1975. Citizens asked for a second look, Penn promised to hire professional staff, and the station stayed. It moved to 88.5 in 1986, and World Cafe began here in October 1991.',
    },
    {
      head: 'Who runs it and who pays',
      words:
        'It belongs to the University of Pennsylvania, whose trustees hold the licence, and calls itself member-supported. Listeners give, and businesses underwrite. Until 2025 about 550,000 dollars a year came from federal funding, roughly a twentieth of the budget. When that was cut, its general manager, Roger LaMay, estimated it would need to raise about a million dollars more every year.',
    },
    {
      head: 'What makes it sound like itself',
      words:
        'This is the station for hearing the person behind the song. World Cafe, made here and carried by NPR to other stations, is an artist talking and then playing. Weekends go slower and stranger: Sleepy Hollow is jazz, folk and quiet music for early Saturday and Sunday, a folk show covers a century of it, the blues gets four hours on Saturday night, and then comes ambient music for the small hours. On weekdays it is a steadier mix of new and established artists. Daytime has named hosts. We have not found anyone saying how much of each hour they choose, and the overnight mix has no host named.',
    },
    {
      head: 'A thing to know',
      words:
        'Since 2004 the station has run Musicians On Call, which takes live music to patients in hospitals around the Delaware Valley. On Fridays at noon it puts on a free concert, Free at Noon.',
    },
  ],
  people: [
    'Raina Douris with Stephen Kallao, "World Cafe", weekdays 2 to 4 in the afternoon.',
    'Mike Vasilikos, "Homegrown", Tuesday 8 to 10 at night: new bands from the Philadelphia region.',
    'Keith Kelleher and Joey Sweeney, "Sleepy Hollow", Saturday and Sunday 6 to 10 in the morning.',
    'Bruce Warren and Brittany Ann Tranbaugh, "The Folk Show", Sunday 8 to 10 at night.',
    'Jonny Meister, "The Blues Show", Saturday 7 to 11 at night: from the 1920s to now.',
    'Chuck van Zyl, "Star\'s End", Sunday 1 to 6 in the morning: ambient music to fall asleep to.',
  ],
  links: [
    { words: 'xpn.org', href: 'https://xpn.org' },
    { words: 'Give to WXPN', href: 'https://xpn.org/donate' },
  ],
};

export default story;
