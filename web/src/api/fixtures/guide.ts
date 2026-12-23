// Recorded from `python3 dashboard.py --trial` on 21 Dec 2026 (the eight stations of #257 on 23 Dec,
// moved back two days to sit beside the rest), then scrubbed: streamer names and
// addresses are invented (192.0.2.x is reserved for documentation), there are no playlist links,
// and nothing came from config.json. Times are as recorded: the sample server moves them to now.
// The `about` lines were written for the sample: they are not the stations' words.
import type { GuideAnswer } from '../types';

export const recordedGuide: GuideAnswer = {
  now: 1797881287.087521,
  ready: true,
  stations: [
    {
      slot: 1,
      name: 'KUTX 98.9',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797865200,
          end: 1797879600,
          title: 'Susan Castle',
        },
        {
          start: 1797879600,
          end: 1797894000,
          title: 'Laurie Gallardo',
        },
        {
          start: 1797894000,
          end: 1797904800,
          title: 'Rick McNulty',
        },
        {
          start: 1797904800,
          end: 1797915600,
          title: 'Fresh',
        },
        {
          start: 1797915600,
          end: 1797940800,
          title: 'KUTX Music Mix',
        },
        {
          start: 1797940800,
          end: 1797951600,
          title: 'Taylor Wallace-Riegel',
        },
        {
          start: 1797951600,
          end: 1797966000,
          title: 'Susan Castle',
        },
        {
          start: 1797966000,
          end: 1797980400,
          title: 'Laurie Gallardo',
        },
        {
          start: 1797980400,
          end: 1797991200,
          title: 'Rick McNulty',
        },
        {
          start: 1797991200,
          end: 1798002000,
          title: 'Ryan Wen',
        },
        {
          start: 1798002000,
          end: 1798027200,
          title: 'KUTX Music Mix',
        },
        {
          start: 1798027200,
          end: 1798038000,
          title: 'Taylor Wallace-Riegel',
        },
        {
          start: 1798038000,
          end: 1798052400,
          title: 'Susan Castle',
        },
        {
          start: 1798052400,
          end: 1798066800,
          title: 'Laurie Gallardo',
        },
      ],
    },
    {
      slot: 2,
      name: 'WFMU 91.1',
      state: 'ok',
      scraped: true,
      shows: [
        {
          start: 1797872400,
          end: 1797883200,
          title: 'Polyglot',
          host: 'Jesse Dorris',
          about:
            'Beats mismatched. New mystic moods. The International Style. Pressed and dressed. Queasy listening. New ways to fail. More is more. Backroom room tones.',
        },
        {
          start: 1797883200,
          end: 1797894000,
          title: 'Irwin Chusid',
          about: 'Sad Lesbian Breakup Songs',
        },
        {
          start: 1797894000,
          end: 1797897600,
          title: 'Well Dressed Fancy Dandies with Ken and Andy',
          about:
            "The program formerly known as Dinner at Andy's, The Fuzzy Glove Hour, Whores, and The Happiness Hut. Ken and Andy, also known as The Enema Boys, further lower WFMU's already abysmal standards on a weekly basis.",
        },
        {
          start: 1797897600,
          end: 1797901200,
          title: '"21" Lounge',
          host: 'Don Fleming',
          about:
            'A weekly variety show of private press artifacts from the golden age of lounge performers. Hits of the day done by one-man bands, husband & wife teams, family bands, pipe organ players in pizza joints, electric zither and Cordovox players, and other unique singers and musicians.',
        },
        {
          start: 1797901200,
          end: 1797904800,
          title: 'Transpacific Sound Paradise',
          host: 'Rob Weisberg',
          about: 'Popular and Unpopular Music From Around the World',
        },
        {
          start: 1797904800,
          end: 1797915600,
          title: 'Sydney',
          about: 'What all the cool kids are listening to these days.',
        },
        {
          start: 1797915600,
          end: 1797926400,
          title: 'Jamie',
          about:
            'Long walks down crunchy icy sidewalks and laying in the park on the grass with no blanket!!! Music for all seasons!!!',
        },
        {
          start: 1797926400,
          end: 1797937200,
          title: 'A Brief History of WFMU',
          about:
            'Archives of long-lost WFMU broadcast moments, many never before re-aired and/or lost to the dustbin of history.',
        },
        {
          start: 1797937200,
          end: 1797948000,
          title: 'Wake',
          host: 'Clay Pigeon',
          about:
            "WFMU's morning show, featuring new technology that will sonically force caffeine directly into your bloodstream. Hosted by Clay Pigeon.",
        },
        {
          start: 1797948000,
          end: 1797958800,
          title: 'This Is The Modern World',
          host: 'Trouble',
          about:
            'A viking ship appears on the horizon, a likeness of Alice Coltrane carved into its bow. Rare birds flock together to sing Francoise Hardy as soul hits. A sunset of blips and bleeps fills the air.',
        },
        {
          start: 1797958800,
          end: 1797969600,
          title: 'Push Button Heaven',
          host: 'Jody Peyote',
          about:
            'Psych pop, no wave, foley, second-hand personality shopping and post-third-rail clarity',
        },
        {
          start: 1797969600,
          end: 1797980400,
          title: 'Strength Through Failure',
          host: 'Fabio',
          about:
            'The Failure of Noise The Failure of Sound The Failure of Rock The Failure of the Avant Garde The Failure of the Space Age The Failure of Jazz The Failure of Psychedelia The Failure of Krautrock The Failure of Electronic The Failure of Pop The Failure of Free-form The Failure of the 21st Century',
        },
        {
          start: 1797980400,
          end: 1797984000,
          title: 'Joe Frank',
          about:
            "Stark and surreal floating dramas that could only work on radio. Quite a few episodes from the vaults this season that haven't aired yet on WFMU.",
        },
        {
          start: 1797984000,
          end: 1797987600,
          title: 'Mahogany',
          host: 'Bailey',
          about:
            'A show that seeks to explore and celebrate the varied textures in which black and brown artists have expressed their experience of the world spirit over time.',
        },
        {
          start: 1797987600,
          end: 1797991200,
          title: "Sinner's Crossroads",
          host: 'Kevin Nutt',
          about:
            "Scratchy vanity 45s, pilfered field recordings, muddy off-the-radio sounds, homemade congregational tapes and vintage commercial gospel throw-downs; a little preachin', a little salvation, a little audio tomfoolery.",
        },
        {
          start: 1797991200,
          end: 1798002000,
          title: 'Music To Spazz By',
          host: 'Dave the Spazz',
          about: 'A chimpified, sonic soiree of overmodulated, toe-stubbing rock and roll.',
        },
        {
          start: 1798002000,
          end: 1798012800,
          title: "India's Show",
          about:
            'I have no concrete theme, none planned at least. I do not want to restrict myself in that way. I want to mix and match and have fun with it. But, I guess there might be a connecting thread. A thread of field recording. Few tracks that fall in that category will appear in each show.',
        },
        {
          start: 1798012800,
          end: 1798023600,
          title: 'Showy McShowface',
          host: 'Jim the Poet',
          about:
            'Classic overnight radio with that feel of an unanticipated fill-in! Hour-long installation pieces, murmurs in the dark, endless hurtling to the bottomless abyss! Hi Mom!',
        },
        {
          start: 1798023600,
          end: 1798034400,
          title: 'Wake',
          host: 'Clay Pigeon',
          about:
            "WFMU's morning show, featuring new technology that will sonically force caffeine directly into your bloodstream. Hosted by Clay Pigeon.",
        },
        {
          start: 1798034400,
          end: 1798045200,
          title: 'JA In The AM',
          host: 'John Allen',
          about:
            "\"I listened yesterday. It's no reflection on you but I could'nt see where you were going or what you were going for. This early seventies thing did'nt get noticed the first time and you talk about friends of like Dealney and Bonnie who had records out like we're supposed to remember who they are.",
        },
        {
          start: 1798045200,
          end: 1798056000,
          title: 'Jessica',
          about:
            'Music for nothing to do all day but to sit on the porch in your underwear and drink cheap wine!',
        },
      ],
    },
    {
      slot: 3,
      name: 'KEXP 90.3',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797865200,
          end: 1797876000,
          title: 'The Morning Show',
          host: 'John Richards',
        },
        {
          start: 1797876000,
          end: 1797886800,
          title: 'The Midday Show',
          about: 'Rock · Eclectic · Variety Mix',
          host: 'Cheryl Waters',
        },
        {
          start: 1797886800,
          end: 1797897600,
          title: 'The Afternoon Show',
          about:
            'Hand-picked records for the drive home, with new releases beside old favourites and a guest in the studio now and then.',
          host: 'Larry Mizell, Jr.',
        },
        {
          start: 1797897600,
          end: 1797908400,
          title: 'Drive Time',
          host: 'DJ Riz',
        },
        {
          start: 1797908400,
          end: 1797919200,
          title: 'El Sonido',
          host: 'Albina Cabrera, Chilly',
        },
        {
          start: 1797919200,
          end: 1797930000,
          title: 'Variety Mix',
          host: 'Sean',
        },
        {
          start: 1797930000,
          end: 1797944400,
          title: 'Variety Mix',
          host: 'Mike Ramos',
        },
        {
          start: 1797944400,
          end: 1797951600,
          title: 'Early',
          host: 'Eva Walker',
        },
        {
          start: 1797951600,
          end: 1797962400,
          title: 'The Morning Show',
          host: 'John Richards',
        },
        {
          start: 1797962400,
          end: 1797973200,
          title: 'The Midday Show',
          about: 'Rock · Eclectic · Variety Mix',
          host: 'Cheryl Waters',
        },
        {
          start: 1797973200,
          end: 1797984000,
          title: 'The Afternoon Show',
          about:
            'Hand-picked records for the drive home, with new releases beside old favourites and a guest in the studio now and then.',
          host: 'Larry Mizell, Jr.',
        },
        {
          start: 1797984000,
          end: 1797994800,
          title: 'Drive Time',
          host: 'Kevin Cole',
        },
        {
          start: 1797994800,
          end: 1798005600,
          title: "Wo' Pop",
          host: 'Darek Mazzone, Jyoti B.Fly',
        },
        {
          start: 1798005600,
          end: 1798016400,
          title: 'Variety Mix',
          host: 'DJ Michele Myers',
        },
        {
          start: 1798016400,
          end: 1798030800,
          title: 'Variety Mix',
          host: 'Abbie',
        },
        {
          start: 1798030800,
          end: 1798038000,
          title: 'Early',
          host: 'Eva Walker',
        },
        {
          start: 1798038000,
          end: 1798048800,
          title: 'The Morning Show',
          host: 'John Richards',
        },
        {
          start: 1798048800,
          end: 1798059600,
          title: 'The Midday Show',
          about: 'Rock · Eclectic · Variety Mix',
          host: 'Cheryl Waters',
        },
      ],
    },
    {
      slot: 4,
      name: 'WWOZ 90.7',
      state: 'ok',
      scraped: true,
      shows: [
        {
          start: 1797872400,
          end: 1797883200,
          title: 'New Orleans Music Show with Murf Reeves',
        },
        {
          start: 1797883200,
          end: 1797890400,
          title: 'Blues Eclectic with Andrew Grafe',
        },
        {
          start: 1797890400,
          end: 1797901200,
          title: 'Jazz from Jax Brewery with Maryse Dejean',
        },
        {
          start: 1797901200,
          end: 1797912000,
          title: 'R & B with DJ Swamp Boogie',
        },
        {
          start: 1797912000,
          end: 1797919200,
          title: 'Kitchen Sink with Derrick Freeman',
        },
        {
          start: 1797919200,
          end: 1797926400,
          title: 'Adjacent with Benny Poppins',
        },
        {
          start: 1797926400,
          end: 1797940800,
          title: 'Overnight Music - Tuesday',
        },
        {
          start: 1797940800,
          end: 1797951600,
          title: 'The Morning Set with Mark LaMaire',
        },
        {
          start: 1797951600,
          end: 1797958800,
          title: 'Traditional Jazz with Leslie Cooper',
        },
        {
          start: 1797958800,
          end: 1797969600,
          title: 'New Orleans Music Show with Cole Williams',
        },
        {
          start: 1797969600,
          end: 1797976800,
          title: 'Soul Serenade with Marc Stone',
        },
        {
          start: 1797976800,
          end: 1797987600,
          title: 'Jazz from Jax Brewery with T.R. Johnson',
        },
        {
          start: 1797987600,
          end: 1797998400,
          title: '50s R&B with Neil Pellegrin',
        },
        {
          start: 1797998400,
          end: 1798005600,
          title: 'The Freaknologist Lunatique Show with David Kunian',
        },
        {
          start: 1798005600,
          end: 1798016400,
          title: 'Over Night Music with D Rootzmaster, MID - 3am',
        },
        {
          start: 1798016400,
          end: 1798027200,
          title: 'Over Night Music with D Rootzmaster, 3am - 6am',
        },
        {
          start: 1798027200,
          end: 1798038000,
          title: 'The Morning Set with Breaux Bridges',
        },
        {
          start: 1798038000,
          end: 1798045200,
          title: 'Traditional Jazz with Tom Saunders',
        },
        {
          start: 1798045200,
          end: 1798056000,
          title: 'New Orleans Music Show with Missy Bowen',
        },
      ],
    },
    {
      slot: 5,
      name: 'WFMT 98.7',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797872400,
          end: 1798074499,
          title: 'WFMT 98.7',
          always: true,
        },
      ],
    },
    {
      slot: 6,
      name: 'WXYC 89.3',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797872521,
          end: 1797879478,
          title: 'Freeform',
          host: 'DJ Moo',
        },
        {
          start: 1797879603,
          end: 1797883699,
          title: 'Freeform',
          host: 'dj lil guy',
          open: true,
        },
      ],
    },
    {
      slot: 7,
      name: 'The Current',
      state: 'ok',
      scraped: true,
      shows: [
        {
          start: 1797868800,
          end: 1797883200,
          title: 'The Current Music',
          host: 'Zach McCormick',
        },
        {
          start: 1797883200,
          end: 1797901200,
          title: 'The Current Music',
          host: 'Jessica Paxton',
          usual: true,
        },
        {
          start: 1797901200,
          end: 1797919200,
          title: 'The Current Music',
          host: 'Mac Wilson',
          usual: true,
        },
        {
          start: 1797955200,
          end: 1797969600,
          title: 'The Current Music',
          host: 'Zach McCormick',
          usual: true,
        },
        {
          start: 1797969600,
          end: 1797987600,
          title: 'The Current Music',
          host: 'Jessica Paxton',
          usual: true,
        },
        {
          start: 1797987600,
          end: 1798005600,
          title: 'The Current Music',
          host: 'Mac Wilson',
          usual: true,
        },
        {
          start: 1798005600,
          end: 1798023600,
          title: 'The Current Music',
          host: 'Gannon',
          usual: true,
        },
        {
          start: 1798023600,
          end: 1798030800,
          title: 'The Current Morning Show',
          host: 'Jill Riley',
          usual: true,
        },
        {
          start: 1798030800,
          end: 1798038900,
          title: 'The Current Morning Show',
          host: 'Jill Riley and Nilufer Arsala',
          usual: true,
        },
        {
          start: 1798038900,
          end: 1798041600,
          title: 'The Current Morning Show',
          host: 'Jill Riley and Zach McCormick',
          usual: true,
        },
        {
          start: 1798041600,
          end: 1798056000,
          title: 'The Current Music',
          host: 'Zach McCormick',
          usual: true,
        },
      ],
    },
    {
      slot: 8,
      name: 'WKCR 89.9',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797872400,
          end: 1797883200,
          title: 'Sin Fronteras',
        },
        {
          start: 1797883200,
          end: 1797894000,
          title: 'Extended Technique',
        },
        {
          start: 1797894000,
          end: 1797904800,
          title: "Jazz Alternatives- Musician's Show",
        },
        {
          start: 1797904800,
          end: 1797908400,
          title: 'News and Arts',
        },
        {
          start: 1797908400,
          end: 1797912000,
          title: 'Nueva Cancion',
        },
        {
          start: 1797912000,
          end: 1797915600,
          title: 'Som do Brasil',
        },
        {
          start: 1797915600,
          end: 1798174800,
          title: 'BACHFEST',
        },
      ],
    },
    {
      slot: 9,
      name: 'WUNC 91.5',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797872400,
          end: 1797876000,
          title: 'Due South',
        },
        {
          start: 1797876000,
          end: 1797879600,
          title: 'On Point',
        },
        {
          start: 1797879600,
          end: 1797883200,
          title: 'Here & Now',
        },
        {
          start: 1797883200,
          end: 1797886800,
          title: 'The World',
        },
        {
          start: 1797886800,
          end: 1797895800,
          title: 'All Things Considered',
        },
        {
          start: 1797895800,
          end: 1797897600,
          title: 'Marketplace',
        },
        {
          start: 1797897600,
          end: 1797901200,
          title: 'Fresh Air',
        },
        {
          start: 1797901200,
          end: 1797904800,
          title: 'Due South',
        },
        {
          start: 1797904800,
          end: 1797908400,
          title: 'Embodied',
        },
        {
          start: 1797908400,
          end: 1797933600,
          title: 'BBC World News',
        },
        {
          start: 1797933600,
          end: 1797948000,
          title: 'Morning Edition',
        },
        {
          start: 1797948000,
          end: 1797951600,
          title: 'BBC Newshour',
        },
        {
          start: 1797951600,
          end: 1797958800,
          title: '1A',
        },
        {
          start: 1797958800,
          end: 1797962400,
          title: 'Due South',
        },
        {
          start: 1797962400,
          end: 1797966000,
          title: 'On Point',
        },
        {
          start: 1797966000,
          end: 1797969600,
          title: 'Here & Now',
        },
        {
          start: 1797969600,
          end: 1797973200,
          title: 'The World',
        },
        {
          start: 1797973200,
          end: 1797982200,
          title: 'All Things Considered',
        },
        {
          start: 1797982200,
          end: 1797984000,
          title: 'Marketplace',
        },
        {
          start: 1797984000,
          end: 1797987600,
          title: 'Fresh Air',
        },
        {
          start: 1797987600,
          end: 1797991200,
          title: 'Due South',
        },
        {
          start: 1797991200,
          end: 1797994800,
          title: 'Left, Right & Center',
        },
        {
          start: 1797994800,
          end: 1798020000,
          title: 'BBC World News',
        },
        {
          start: 1798020000,
          end: 1798034400,
          title: 'Morning Edition',
        },
        {
          start: 1798034400,
          end: 1798038000,
          title: 'BBC Newshour',
        },
        {
          start: 1798038000,
          end: 1798045200,
          title: '1A',
        },
        {
          start: 1798045200,
          end: 1798048800,
          title: 'Due South',
        },
        {
          start: 1798048800,
          end: 1798052400,
          title: 'On Point',
        },
        {
          start: 1798052400,
          end: 1798056000,
          title: 'Here & Now',
        },
      ],
    },
    {
      slot: 10,
      name: 'KXLU 88.9',
      state: 'ok',
      scraped: true,
      shows: [
        {
          start: 1797872400,
          end: 1797876000,
          title: 'Notes From Underground',
        },
        {
          start: 1797876000,
          end: 1797883200,
          title: 'Thx 4 Everything',
        },
        {
          start: 1797883200,
          end: 1797890400,
          title: 'Magical Thinking',
        },
        {
          start: 1797890400,
          end: 1797897600,
          title: 'Champion Player',
        },
        {
          start: 1797897600,
          end: 1797904800,
          title: 'Emotional P.E',
        },
        {
          start: 1797904800,
          end: 1797908400,
          title: 'The Kids Are Alright',
        },
        {
          start: 1797908400,
          end: 1797912000,
          title: 'She Rocks!',
        },
        {
          start: 1797912000,
          end: 1797915600,
          title: 'Prole Art Threat',
        },
        {
          start: 1797915600,
          end: 1797919200,
          title: 'Trilogy',
        },
        {
          start: 1797919200,
          end: 1797922800,
          title: 'Neuz Pollution',
        },
        {
          start: 1797922800,
          end: 1797926400,
          title: 'Cuban Fantasy',
        },
        {
          start: 1797926400,
          end: 1797933600,
          title: 'LIVATION',
        },
        {
          start: 1797933600,
          end: 1797937200,
          title: 'LIVATION Late',
        },
        {
          start: 1797937200,
          end: 1797948000,
          title: 'KXLU Archives',
        },
        {
          start: 1797948000,
          end: 1797951600,
          title: 'Many Voices, One World',
        },
        {
          start: 1797951600,
          end: 1797955200,
          title: 'PAPUNKY',
        },
        {
          start: 1797955200,
          end: 1797962400,
          title: 'Gateway to Music',
        },
        {
          start: 1797962400,
          end: 1797966000,
          title: 'State Beaches County Parks',
        },
        {
          start: 1797966000,
          end: 1797969600,
          title: 'The Essential Hour',
        },
        {
          start: 1797969600,
          end: 1797973200,
          title: 'Bang Yr Head',
        },
        {
          start: 1797973200,
          end: 1797976800,
          title: 'Sagebrush',
        },
        {
          start: 1797976800,
          end: 1797980400,
          title: 'The Bennett Show',
        },
        {
          start: 1797980400,
          end: 1797991200,
          title: 'Part Time Punks',
        },
        {
          start: 1797991200,
          end: 1797998400,
          title: 'Collegium Musicum',
        },
        {
          start: 1797998400,
          end: 1798002000,
          title: 'Behind The Scenes',
        },
        {
          start: 1798002000,
          end: 1798005600,
          title: 'A Fistful of Vinyl',
        },
        {
          start: 1798005600,
          end: 1798009200,
          title: 'NEW GLOOM',
        },
        {
          start: 1798009200,
          end: 1798012800,
          title: "Lala's Playlist",
        },
        {
          start: 1798016400,
          end: 1798030800,
          title: 'KXLU Archives',
        },
        {
          start: 1798030800,
          end: 1798034400,
          title: 'General Management',
        },
        {
          start: 1798034400,
          end: 1798045200,
          title: 'Livation AM',
        },
        {
          start: 1798045200,
          end: 1798052400,
          title: 'Mall Service',
        },
        {
          start: 1798052400,
          end: 1798059600,
          title: 'Polarity',
        },
      ],
    },
    {
      slot: 11,
      name: 'WYEP 91.3',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797865200,
          end: 1797879600,
          title: 'Kyle Smith',
        },
        {
          start: 1797879600,
          end: 1797894000,
          title: 'Rosemary Welsch',
        },
        {
          start: 1797894000,
          end: 1797904800,
          title: 'Andy Cook',
        },
        {
          start: 1797904800,
          end: 1797908400,
          title: 'Pittsburgh Music Hour',
        },
        {
          start: 1797908400,
          end: 1797912000,
          title: 'Sheroes',
        },
        {
          start: 1797912000,
          end: 1797937200,
          title: 'WYEP Music',
        },
        {
          start: 1797937200,
          end: 1797951600,
          title: 'Joey Spehar',
        },
        {
          start: 1797951600,
          end: 1797966000,
          title: 'Kyle Smith',
        },
        {
          start: 1797966000,
          end: 1797980400,
          title: 'Rosemary Welsch',
        },
        {
          start: 1797980400,
          end: 1797994800,
          title: 'Andy Cook',
        },
        {
          start: 1797994800,
          end: 1798009200,
          title: "Kaitlyn O'Toole",
        },
        {
          start: 1798009200,
          end: 1798016400,
          title: 'Leah Revo',
        },
        {
          start: 1798016400,
          end: 1798023600,
          title: 'WYEP Music',
        },
        {
          start: 1798023600,
          end: 1798038000,
          title: 'Joey Spehar',
        },
        {
          start: 1798038000,
          end: 1798052400,
          title: 'Kyle Smith',
        },
        {
          start: 1798052400,
          end: 1798066800,
          title: 'Rosemary Welsch',
        },
      ],
    },
    {
      slot: 12,
      name: 'WNCU 90.7',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797868800,
          end: 1797876000,
          title: 'The Midday Jazz Adjustment',
        },
        {
          start: 1797876000,
          end: 1797883200,
          title: 'The Afternoon Jam',
          about: 'Grooves and laid-back jazz to see the afternoon out.',
        },
        {
          start: 1797883200,
          end: 1797897600,
          title: 'Afternoon Jazz',
        },
        {
          start: 1797897600,
          end: 1797901200,
          title: 'Democracy Now!',
        },
        {
          start: 1797901200,
          end: 1797908400,
          title: 'Evening Jazz',
        },
        {
          start: 1797908400,
          end: 1797940800,
          title: 'Jazz Network Overnight',
        },
        {
          start: 1797940800,
          end: 1797955200,
          title: 'Morning Jazz',
        },
        {
          start: 1797955200,
          end: 1797962400,
          title: 'The Midday Jazz Adjustment',
        },
        {
          start: 1797962400,
          end: 1797969600,
          title: 'The Afternoon Jam',
          about: 'Grooves and laid-back jazz to see the afternoon out.',
        },
        {
          start: 1797969600,
          end: 1797984000,
          title: 'Afternoon Jazz',
        },
        {
          start: 1797984000,
          end: 1797987600,
          title: 'Democracy Now!',
        },
        {
          start: 1797987600,
          end: 1797994800,
          title: 'Evening Jazz',
        },
        {
          start: 1797994800,
          end: 1798027200,
          title: 'Jazz Network Overnight',
        },
        {
          start: 1798027200,
          end: 1798041600,
          title: 'Morning Jazz',
        },
        {
          start: 1798041600,
          end: 1798048800,
          title: 'The Midday Jazz Adjustment',
        },
        {
          start: 1798048800,
          end: 1798056000,
          title: 'The Afternoon Jam',
          about: 'Grooves and laid-back jazz to see the afternoon out.',
        },
      ],
    },
    {
      slot: 13,
      name: '104.5 Dave FM',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797872400,
          end: 1798075670,
          title: '104.5 Dave FM',
          always: true,
        },
      ],
    },
    {
      slot: 14,
      name: 'WMSE 91.7',
      state: 'ok',
      scraped: true,
      shows: [
        {
          start: 1797865200,
          end: 1797876000,
          title: 'Way Back Home',
          host: 'Paul Cebar',
        },
        {
          start: 1797876000,
          end: 1797877800,
          title: 'LOCAL/LIVE REDUX!',
          host: 'Maggie Iken, Sidney McCain, Matt Wild',
        },
        {
          start: 1797877800,
          end: 1797886800,
          title: 'Squid Inc.',
          host: 'Sid',
        },
        {
          start: 1797886800,
          end: 1797897600,
          title: 'The Wednesday Blues Drive',
          host: 'Terry Havel, Jeff Joy',
        },
        {
          start: 1797897600,
          end: 1797908400,
          title: 'City Rock Showgram',
          host: 'Rich Mars, Matt',
        },
        {
          start: 1797908400,
          end: 1797919200,
          title: 'Into Battle!!',
          host: 'Jason and Edgar',
        },
        {
          start: 1797919200,
          end: 1797930000,
          title: 'Found All the Parts',
          host: 'Dennis Clarke',
        },
        {
          start: 1797930000,
          end: 1797940800,
          title: "One Man's Trash",
          host: 'Dave Cornils',
        },
        {
          start: 1797940800,
          end: 1797951600,
          title: 'Poundcake Punk',
          host: 'Drew, DJ Avalon',
        },
        {
          start: 1797951600,
          end: 1797962400,
          title: 'five and dime show',
          host: 'Shopkeeper Ken, Grasscutter Andy',
        },
        {
          start: 1797962400,
          end: 1797973200,
          title: 'Von Munz Vinyl Variety Show',
        },
        {
          start: 1797973200,
          end: 1797984000,
          title: 'The Tom Wanderer Radio Experience',
        },
        {
          start: 1797984000,
          end: 1797994800,
          title: 'Radio Drill Time',
          host: 'Tom Crawford',
        },
        {
          start: 1797994800,
          end: 1798005600,
          title: 'Thursday Night Reggae Vibrations',
          host: 'Robert G',
        },
        {
          start: 1798005600,
          end: 1798016400,
          title: 'Friday Morning Shrapnel',
          host: 'DJ Russ',
        },
        {
          start: 1798016400,
          end: 1798027200,
          title: 'Mish Mosh Radio',
          host: 'Grant S',
        },
        {
          start: 1798027200,
          end: 1798038000,
          title: 'Jing Jong Triple Play',
          host: 'DJ Ascot',
        },
        {
          start: 1798038000,
          end: 1798048800,
          title: 'The Chickenshack',
          host: 'Jonny Z',
        },
        {
          start: 1798048800,
          end: 1798059600,
          title: 'Zero Hour',
          host: 'Andy',
        },
      ],
    },
    {
      slot: 15,
      name: 'WXPN 88.5',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797865200,
          end: 1797879600,
          title: 'WXPN Middays',
          host: 'Mike Vasilikos',
        },
        {
          start: 1797879600,
          end: 1797886800,
          title: 'World Cafe',
          about:
            'Interviews and live sessions with musicians old and new, from a first single to a fiftieth year on the road, mixed in with the records they say made them. Some days the whole hour is one band, playing in the room, and then the phones open for whoever has a song they want to hear once more…',
          host: 'Raina Douris, Stephen Kallao',
        },
        {
          start: 1797886800,
          end: 1797894000,
          title: 'WXPN Afternoons',
          host: 'Dan Reed',
        },
        {
          start: 1797894000,
          end: 1797897600,
          title: 'Highs in the 70s',
          host: 'Dan Reed',
        },
        {
          start: 1797897600,
          end: 1797901200,
          title: 'WXPN Afternoons',
          host: 'Dan Reed',
        },
        {
          start: 1797901200,
          end: 1797908400,
          title: 'JamNation',
          host: 'Bruce Warren',
        },
        {
          start: 1797908400,
          end: 1797915600,
          title: 'The New Music Show On XPN',
          host: 'Amber Miller',
        },
        {
          start: 1797915600,
          end: 1797922800,
          title: 'Echoes',
          host: 'John Diliberto',
        },
        {
          start: 1797922800,
          end: 1797933600,
          title: 'WXPN Overnight',
        },
        {
          start: 1797933600,
          end: 1797937200,
          title: 'Your First Cup',
          host: 'Robert Drake',
        },
        {
          start: 1797937200,
          end: 1797951600,
          title: 'WXPN Morning Show',
          host: 'Kristen Kurtis, Bob Bumbera',
        },
        {
          start: 1797951600,
          end: 1797966000,
          title: 'WXPN Middays',
          host: 'Mike Vasilikos',
        },
        {
          start: 1797966000,
          end: 1797973200,
          title: 'World Cafe',
          about:
            'Interviews and live sessions with musicians old and new, from a first single to a fiftieth year on the road, mixed in with the records they say made them. Some days the whole hour is one band, playing in the room, and then the phones open for whoever has a song they want to hear once more…',
          host: 'Raina Douris, Stephen Kallao',
        },
        {
          start: 1797973200,
          end: 1797980400,
          title: 'WXPN Afternoons',
          host: 'Dan Reed',
        },
        {
          start: 1797980400,
          end: 1797984000,
          title: 'Highs in the 70s',
          host: 'Dan Reed',
        },
        {
          start: 1797984000,
          end: 1797987600,
          title: 'WXPN Afternoons',
          host: 'Dan Reed',
        },
        {
          start: 1797987600,
          end: 1797994800,
          title: 'Homegrown – The XPN Local Show',
          host: 'Mike Vasilikos',
        },
        {
          start: 1797994800,
          end: 1798002000,
          title: 'Indie Rock Hit Parade',
          host: 'Eric Schuman',
        },
        {
          start: 1798002000,
          end: 1798009200,
          title: 'Echoes',
          host: 'John Diliberto',
        },
        {
          start: 1798009200,
          end: 1798020000,
          title: 'WXPN Overnight',
        },
        {
          start: 1798020000,
          end: 1798023600,
          title: 'Your First Cup',
          host: 'Robert Drake',
        },
        {
          start: 1798023600,
          end: 1798038000,
          title: 'WXPN Morning Show',
          host: 'Kristen Kurtis, Bob Bumbera',
        },
        {
          start: 1798038000,
          end: 1798052400,
          title: 'WXPN Middays',
          host: 'Mike Vasilikos',
        },
        {
          start: 1798052400,
          end: 1798059600,
          title: 'World Cafe',
          about:
            'Interviews and live sessions with musicians old and new, from a first single to a fiftieth year on the road, mixed in with the records they say made them. Some days the whole hour is one band, playing in the room, and then the phones open for whoever has a song they want to hear once more…',
          host: 'Raina Douris, Stephen Kallao',
        },
      ],
    },
    {
      slot: 16,
      name: 'KALX 90.7',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797872400,
          end: 1797883200,
          title: 'FREEFORM',
          host: 'Sex 14s',
        },
        {
          start: 1797883200,
          end: 1797894000,
          title: 'All Bangers',
          host: 'Polly Vinyl',
        },
        {
          start: 1797894000,
          end: 1797901200,
          title: 'FREEFORM',
          host: 'No Cilantro',
        },
        {
          start: 1797901200,
          end: 1797904800,
          title: 'Radio Dunya',
          host: 'Rotating DJ',
        },
        {
          start: 1797904800,
          end: 1797912000,
          title: 'FREEFORM',
          host: 'Superbloom',
        },
        {
          start: 1797912000,
          end: 1797919200,
          title: 'FREEFORM',
          host: 'Kowalski Jr.',
        },
        {
          start: 1797919200,
          end: 1797926400,
          title: 'FREEFORM',
          host: 'DJ Trainee',
        },
        {
          start: 1797926400,
          end: 1797933600,
          title: "Santa's Sludge",
          host: 'Sludge Hammer',
        },
        {
          start: 1797933600,
          end: 1797951600,
          title: 'OVERNIGHTS',
          host: 'KALX Overnights',
        },
        {
          start: 1797951600,
          end: 1797958800,
          title: 'The Garden of Kalx',
          host: 'Suhnharini Vasahn Suundelehguntah',
        },
        {
          start: 1797958800,
          end: 1797969600,
          title: 'Sonic Sounds',
          host: 'Berkestir',
        },
        {
          start: 1797969600,
          end: 1797980400,
          title: 'FREEFORM',
          host: 'Jon The Reptilian',
        },
        {
          start: 1797980400,
          end: 1797987600,
          title: 'Lucky Lucky You',
          host: 'Kelso',
        },
        {
          start: 1797987600,
          end: 1797991200,
          title: "Dealer's Choice",
          host: 'Majority Whip',
        },
        {
          start: 1797991200,
          end: 1798005600,
          title: 'FREEFORM',
          host: 'The Parasitic Twin',
        },
        {
          start: 1798005600,
          end: 1798012800,
          title: 'FREEFORM',
          host: 'DJ Trainee',
        },
        {
          start: 1798012800,
          end: 1798023600,
          title: 'Dwindling Party',
          host: 'qb(X)',
        },
        {
          start: 1798023600,
          end: 1798038000,
          title: 'OVERNIGHTS',
          host: 'KALX Overnights',
        },
        {
          start: 1798038000,
          end: 1798045200,
          title: 'Supermarket of Sound',
          host: 'Eli',
        },
        {
          start: 1798045200,
          end: 1798056000,
          title: 'All Cats Are Beautiful',
          host: 'The Genderwave',
        },
      ],
    },
    {
      slot: 17,
      name: 'WNXP 91.1',
      state: 'ok',
      scraped: true,
      shows: [
        {
          start: 1797872400,
          end: 1797883200,
          title: 'Jude Mason',
        },
        {
          start: 1797883200,
          end: 1797894000,
          title: 'Adam Culver',
        },
        {
          start: 1797894000,
          end: 1797908400,
          title: 'Marquis Munson',
        },
        {
          start: 1797908400,
          end: 1797912000,
          title: 'Baroque Down Palace',
        },
        {
          start: 1797912000,
          end: 1797940800,
          title: 'Music Mix',
        },
        {
          start: 1797944400,
          end: 1797951600,
          title: 'Celia Gregory',
        },
        {
          start: 1797951600,
          end: 1797955200,
          title: 'Thematic Static',
        },
        {
          start: 1797955200,
          end: 1797958800,
          title: 'Celia Gregory',
        },
        {
          start: 1797958800,
          end: 1797969600,
          title: 'Jude Mason',
        },
        {
          start: 1797969600,
          end: 1797980400,
          title: 'Adam Culver',
        },
        {
          start: 1797980400,
          end: 1797994800,
          title: 'Marquis Munson',
        },
        {
          start: 1797994800,
          end: 1797998400,
          title: 'Cashville Radio',
        },
        {
          start: 1797998400,
          end: 1798027200,
          title: 'Music Mix',
        },
        {
          start: 1798030800,
          end: 1798045200,
          title: 'Celia Gregory',
        },
        {
          start: 1798045200,
          end: 1798056000,
          title: 'Jude Mason',
        },
      ],
    },
  ],
};
