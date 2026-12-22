// Recorded from `python3 dashboard.py --trial` on 21 Dec 2026, then scrubbed: streamer names and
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
      slot: 3,
      name: 'KCRW Eclectic24',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797872400,
          end: 1798075669,
          title: 'KCRW Eclectic24',
          always: true,
        },
      ],
    },
    {
      slot: 4,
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
      slot: 5,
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
            'Interviews and live sessions with musicians old and new, from a first single to a fiftieth year on the road, mixed in with the records they say made them. Some days the whole hour is one band, playing in the room, and then the phones open for whoever has a song they want to hear once more\u2026',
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
            'Interviews and live sessions with musicians old and new, from a first single to a fiftieth year on the road, mixed in with the records they say made them. Some days the whole hour is one band, playing in the room, and then the phones open for whoever has a song they want to hear once more\u2026',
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
            'Interviews and live sessions with musicians old and new, from a first single to a fiftieth year on the road, mixed in with the records they say made them. Some days the whole hour is one band, playing in the room, and then the phones open for whoever has a song they want to hear once more\u2026',
          host: 'Raina Douris, Stephen Kallao',
        },
      ],
    },
    {
      slot: 6,
      name: 'WFUV 90.7',
      state: 'ok',
      scraped: true,
      shows: [
        {
          start: 1797879600,
          end: 1797894000,
          title: 'FUV Music with Dennis Elsas',
        },
        {
          start: 1797894000,
          end: 1797908400,
          title: 'FUV Music with Emma Philippas',
        },
        {
          start: 1797908400,
          end: 1797937200,
          title: 'FUV Music',
        },
        {
          start: 1797937200,
          end: 1797940800,
          title: "FUV Music with Corny O'Connell",
          open: true,
        },
      ],
    },
    {
      slot: 7,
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
      slot: 8,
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
      slot: 9,
      name: 'WBGO 88.3',
      state: 'ok',
      scraped: false,
      shows: [
        {
          start: 1797868800,
          end: 1797883200,
          title: 'Favorite Things From WBGO',
          about: 'Favourite songs and artists, chosen around a theme.',
        },
        {
          start: 1797883200,
          end: 1797897600,
          title: 'Drive Time From WBGO',
        },
        {
          start: 1797897600,
          end: 1797908400,
          title: "WBGO's Dinner Jazz",
        },
        {
          start: 1797908400,
          end: 1797937200,
          title: "WBGO's Jazz Overnight",
        },
        {
          start: 1797937200,
          end: 1797955200,
          title: 'Daybreak with WBGO',
        },
        {
          start: 1797955200,
          end: 1797969600,
          title: 'Favorite Things From WBGO',
          about: 'Favourite songs and artists, chosen around a theme.',
        },
        {
          start: 1797969600,
          end: 1797984000,
          title: 'Drive Time From WBGO',
        },
        {
          start: 1797984000,
          end: 1797994800,
          title: "WBGO's Dinner Jazz",
        },
        {
          start: 1797994800,
          end: 1798023600,
          title: "WBGO's Jazz Overnight",
        },
        {
          start: 1798023600,
          end: 1798041600,
          title: 'Daybreak with WBGO',
        },
        {
          start: 1798041600,
          end: 1798056000,
          title: 'Favorite Things From WBGO',
          about: 'Favourite songs and artists, chosen around a theme.',
        },
      ],
    },
    {
      slot: 10,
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
      slot: 11,
      name: 'WQXR 105.9',
      state: 'ok',
      scraped: true,
      shows: [
        {
          start: 1797868800,
          end: 1797886800,
          title: 'Middays with Elliott Forrest: Guest Host Kevin Gordon',
        },
        {
          start: 1797886800,
          end: 1797901200,
          title: 'Afternoons and Evenings with Terrance McKnight',
        },
        {
          start: 1797901200,
          end: 1797904800,
          title: 'WQXR Holiday Celebration',
        },
        {
          start: 1797904800,
          end: 1797908400,
          title: "A New Yorker's Christmas with Nimet Habachy",
        },
        {
          start: 1797908400,
          end: 1797912000,
          title: 'Fiesta',
        },
        {
          start: 1797912000,
          end: 1797915600,
          title: 'Exploring Music',
        },
        {
          start: 1797915600,
          end: 1797935400,
          title: 'New York At Night',
        },
        {
          start: 1797935400,
          end: 1797955200,
          title: 'Mornings with Paul Cavalconte',
        },
        {
          start: 1797955200,
          end: 1797973200,
          title: 'Middays with Elliott Forrest',
        },
        {
          start: 1797973200,
          end: 1797987600,
          title: 'Afternoons and Evenings with Terrance McKnight',
        },
        {
          start: 1797987600,
          end: 1797998400,
          title: "Handel's Messiah from Trinity Church",
        },
        {
          start: 1797998400,
          end: 1798002000,
          title: 'Exploring Music',
        },
        {
          start: 1798002000,
          end: 1798021800,
          title: 'New York At Night',
        },
        {
          start: 1798021800,
          end: 1798041600,
          title: 'Mornings with Paul Cavalconte',
        },
        {
          start: 1798041600,
          end: 1798059600,
          title: 'Middays with Elliott Forrest',
        },
      ],
    },
    {
      slot: 12,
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
  ],
};
