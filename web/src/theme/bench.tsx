import { useOnAir } from '../api';
import { defineBench } from '../bench/types';
import './bench.css';
import {
  BackIcon,
  ChevronIcon,
  CloseIcon,
  GuideIcon,
  HeartIcon,
  Last10Icon,
  MapIcon,
  MoreIcon,
  NoteIcon,
  PhoneIcon,
  PlayIcon,
  ShareIcon,
  StatusIcon,
  StopIcon,
} from './icons';
import { Key, KeyLink } from './Key';
import { Led } from './Led';
import { Panel, Readout, Well } from './Panel';
import { Paper, PaperRow } from './Paper';
import { LinkRow, ScreenFrame } from './Screen';
import { Sheet } from './Sheet';
import { Stub } from './Stub';
import { type StationLook, stationColours } from './station';
import { Toast } from './Toast';

const ICONS = [
  ['Last 10', Last10Icon],
  ['Save', HeartIcon],
  ['Share', ShareIcon],
  ['Guide', GuideIcon],
  ['Stop', StopIcon],
  ['More', MoreIcon],
  ['Map', MapIcon],
  ['Status', StatusIcon],
  ['YouTube Music', NoteIcon],
  ['Full screen', PhoneIcon],
  ['Play', PlayIcon],
  ['Close', CloseIcon],
  ['Go', ChevronIcon],
  ['Back', BackIcon],
] as const;

// The reference for every shared part, in each of its states. The station keys here are only a
// composition to judge the look by (screen A); the real ones are built in features/keys (#70).
const SAMPLE: Array<{
  name: string;
  mark: string;
  city: string;
  look: StationLook;
  song: string;
  artist: string;
}> = [
  {
    name: 'KUTX',
    mark: 'KU',
    city: 'Austin',
    look: { hue: 28, lightness: 0.74 },
    song: 'Texas Sun',
    artist: 'Khruangbin & Leon Bridges',
  },
  {
    name: 'KEXP',
    mark: 'KX',
    city: 'Seattle',
    look: { hue: 58, lightness: 0.78 },
    song: 'Not Strong Enough',
    artist: 'boygenius',
  },
  {
    name: 'KCRW',
    mark: 'KC',
    city: 'Los Angeles',
    look: { hue: 88, lightness: 0.85 },
    song: 'Nightrider',
    artist: 'Tom Misch',
  },
  {
    name: 'The Current',
    mark: 'TC',
    city: 'Minneapolis',
    look: { hue: 128, lightness: 0.8 },
    song: 'Right Back to It',
    artist: 'Waxahatchee',
  },
  {
    name: 'WXPN',
    mark: 'XPN',
    city: 'Philadelphia',
    look: { hue: 165, lightness: 0.78 },
    song: 'Cranes in the Sky',
    artist: 'Solange',
  },
  {
    name: 'WFUV',
    mark: 'FUV',
    city: 'New York',
    look: { hue: 195, lightness: 0.78 },
    song: 'Bright Future',
    artist: 'Adrianne Lenker',
  },
  {
    name: 'WYEP',
    mark: 'YEP',
    city: 'Pittsburgh',
    look: { hue: 225, lightness: 0.7 },
    song: 'Good Luck, Babe!',
    artist: 'Chappell Roan',
  },
  {
    name: 'WWOZ',
    mark: 'OZ',
    city: 'New Orleans',
    look: { hue: 262, lightness: 0.64 },
    song: 'Hey Pocky A-Way',
    artist: 'The Meters',
  },
  {
    name: 'WBGO',
    mark: 'BGO',
    city: 'Newark',
    look: { hue: 295, lightness: 0.64 },
    song: 'So What',
    artist: 'Miles Davis',
  },
  {
    name: 'WNCU',
    mark: 'NCU',
    city: 'Durham',
    look: { hue: 325, lightness: 0.68 },
    song: "Moanin'",
    artist: 'Art Blakey',
  },
  {
    name: 'WQXR',
    mark: 'QXR',
    city: 'New York',
    look: { hue: 350, lightness: 0.68 },
    song: 'Symphony No. 7',
    artist: 'Beethoven',
  },
  {
    name: 'WUNC',
    mark: 'UNC',
    city: 'Chapel Hill',
    look: { hue: 12, lightness: 0.59 },
    song: 'All Things Considered',
    artist: 'NPR news',
  },
];

function StationKey({ s, latched }: { s: (typeof SAMPLE)[number]; latched?: boolean }) {
  return (
    <div>
      <Key station={s.look} depth="deep" latched={latched} className="demo-station" flush>
        <span className="demo-station-name">
          <Well tone="white" className="demo-mark" aria-hidden="true">
            {s.mark}
          </Well>
          {s.name}
        </span>
        <span className="demo-station-city">
          {s.city}
          <Led size={10} tone={latched ? 'red' : 'off'} />
        </span>
        <Well className="demo-song">
          <Readout>{s.song}</Readout>
          <Readout tone="teal">{s.artist}</Readout>
        </Well>
      </Key>
    </div>
  );
}

function Tray({ latch }: { latch?: string }) {
  return (
    <Panel tone="tray" className="demo-tray" aria-label="Stations">
      <div className="demo-tray-grid">
        {SAMPLE.slice(0, 9).map((s) => (
          <StationKey key={s.name} s={s} latched={s.name === latch} />
        ))}
      </div>
    </Panel>
  );
}

// The join with the data layer: real stations from a sample set, their `look` passed straight in.
// The bench wraps this in the sample the state names, so a key latches when its station plays.
function SampleTray() {
  const { stations, playing } = useOnAir();
  return (
    <Panel tone="tray" className="demo-tray" aria-label="Stations from the sample set">
      <div className="demo-tray-grid">
        {stations.slice(0, 6).map((st) => (
          <div key={st.slot}>
            <Key station={st.look} depth="deep" latched={st.playing} className="demo-station" flush>
              <span className="demo-station-name">{st.name}</span>
              <span className="demo-station-city">
                {st.city}
                <Led size={10} tone={st.playing ? 'red' : 'off'} />
              </span>
            </Key>
          </div>
        ))}
      </div>
      <p className="demo-sample-note">{playing ? `Playing: ${playing.name}` : 'Nothing playing'}</p>
    </Panel>
  );
}

function BottomKeys({ stopped }: { stopped?: boolean }) {
  return (
    <div className="demo-bottom">
      <Key>Last 10</Key>
      <Key font="label" stack disabled={stopped} aria-label="Save this song">
        <HeartIcon />
        <span>SAVE</span>
      </Key>
      <Key font="label" stack disabled={stopped} aria-label="Share this song">
        <ShareIcon />
        <span>SHARE</span>
      </Key>
      <Key tone="teal">Guide</Key>
      <Key tone="red" latched={stopped}>
        Stop
      </Key>
    </div>
  );
}

const swatchRows = [
  ['KUTX', 28, 0.74],
  ['KCRW', 88, 0.85],
  ['WXPN', 165, 0.78],
  ['WYEP', 225, 0.7],
  ['WWOZ', 262, 0.64],
  ['WUNC', 12, 0.59],
] as const;

const longList = Array.from({ length: 14 }, (_, i) => `Song ${i + 1}, and who plays it`);

export default defineBench({
  title: 'Theme: the shared parts',
  states: [
    {
      name: 'Station keys in the tray, one latched (screen A)',
      render: () => <Tray latch="The Current" />,
    },
    {
      name: 'Real stations, house playing (the default sample)',
      render: () => <SampleTray />,
    },
    {
      name: 'Real stations, nothing playing',
      sample: 'stopped',
      render: () => <SampleTray />,
    },
    {
      name: 'A station with no look is cream',
      render: () => (
        <div className="demo-row">
          <Key station={null} depth="deep" style={{ height: 60 }}>
            No look
          </Key>
        </div>
      ),
    },
    {
      name: 'Tall key: raised, held down, latched, disabled',
      render: () => (
        <div className="demo-row">
          <Key>Raised</Key>
          <Key data-pressed="true">Pressed</Key>
          <Key latched>Latched</Key>
          <Key disabled>Disabled</Key>
        </div>
      ),
    },
    {
      name: 'Key tones',
      render: () => (
        <div className="demo-row">
          <Key>Last 10</Key>
          <Key tone="teal">Guide</Key>
          <Key tone="red">Stop</Key>
          <Key tone="amber">Back</Key>
          <Key tone="pink" latched aria-label="Saved">
            Saved
          </Key>
        </div>
      ),
    },
    {
      name: 'Key depths: deep, tall, low, flat',
      render: () => (
        <div className="demo-row">
          <Key depth="deep" station={{ hue: 195, lightness: 0.78 }} style={{ height: 60 }}>
            Deep
          </Key>
          <Key depth="tall">Tall</Key>
          <Key depth="low">Low</Key>
          <Key depth="flat" aria-label="Flat">
            Flat
          </Key>
        </div>
      ),
    },
    {
      name: 'Bottom keys, playing (screen A)',
      render: () => <BottomKeys />,
    },
    {
      name: 'Bottom keys, stopped (screen C)',
      render: () => <BottomKeys stopped />,
    },
    {
      name: 'Panel, strip, wells (screen A)',
      render: () => (
        <div className="demo-stack">
          <Panel>
            <p>A panel: the inset block on a screen.</p>
          </Panel>
          <Panel tone="strip" style={{ padding: '10px 12px' }}>
            <p>The strip: the now-playing plate.</p>
          </Panel>
          <Well style={{ display: 'flex', flexDirection: 'column', padding: '4px 8px' }}>
            <Readout>Song title in green</Readout>
            <Readout tone="teal">Artist in teal</Readout>
          </Well>
          <Well
            tone="white"
            style={{ width: 50, height: 50, display: 'grid', placeItems: 'center' }}
          >
            TC
          </Well>
        </div>
      ),
    },
    {
      name: 'Lamps: green, amber, red, off, blinking, a key lamp',
      render: () => (
        <div className="demo-row" style={{ alignItems: 'center' }}>
          <Led tone="green" label="Playing" />
          <Led tone="amber" label="Presets behind" />
          <Led tone="red" label="Problem" />
          <Led tone="off" label="Off" />
          <Led tone="amber" blink label="Coming up" />
          <Led tone="red" size={10} label="Playing key lamp" />
        </div>
      ),
    },
    {
      name: 'The handwritten paper',
      render: () => (
        <Paper title="Saved, from every station">
          {['4:31', '4:26'].map((t, i) => (
            <PaperRow key={t} className="demo-hand-row">
              <div className="demo-row-hand">
                <span className="demo-hand-time">{t}</span>
                <span className="demo-hand-text">
                  <span>{i ? 'Alligator Tears' : 'Bull Believer'}</span>
                  <span>{i ? 'Beyonce' : 'Wednesday'}</span>
                </span>
                <Key
                  depth="flat"
                  latched={i === 1}
                  tone={i === 1 ? 'pink' : 'cream'}
                  aria-label="Save"
                >
                  <HeartIcon filled={i === 1} size={21} />
                </Key>
                <Key depth="flat" aria-label="Share">
                  <ShareIcon size={21} />
                </Key>
              </div>
            </PaperRow>
          ))}
        </Paper>
      ),
    },
    {
      name: 'More: the screen frame and the rows that lead on (screen F)',
      render: () => (
        <div className="demo-screen">
          <ScreenFrame title="More" aside="Round the back">
            <LinkRow
              title="Signal map"
              sub="Where the stations are, and the time there"
              href="#/map"
            />
            <Panel>
              <p>STREAMERS</p>
              <p style={{ display: 'flex', alignItems: 'center', gap: 10, height: 42 }}>
                <Led tone="green" label="On" />
                <strong style={{ font: '400 17px/1 var(--font-name)' }}>BeatBaton</strong>
              </p>
              <KeyLink href="#/status" style={{ width: '100%' }}>
                Open the status page
              </KeyLink>
            </Panel>
            <LinkRow
              title="Saved songs"
              sub="9 saved. They are in YouTube Music too"
              href="#/saved"
            />
            <LinkRow
              title="YouTube Music"
              sub="Connected. Songs go to your On Air playlist"
              href="#/youtube"
            />
          </ScreenFrame>
        </div>
      ),
    },
    {
      name: 'A sub-screen frame: back goes to More',
      render: () => (
        <div className="demo-screen">
          <ScreenFrame title="Status" backHref="#/more" backLabel="Back to More">
            <Stub name="status" issue="#78" />
          </ScreenFrame>
        </div>
      ),
    },
    {
      name: 'Toast',
      render: () => (
        <div className="demo-stack" style={{ alignItems: 'center' }}>
          <Toast message="Link copied, ready to paste" />
          <Toast message="Saved locally. No YouTube Music match found." tone="warn" />
          <Toast message="Could not save: no YouTube Music" tone="error" />
        </div>
      ),
    },
    {
      name: 'Sheet over the deck (screen D)',
      render: () => (
        <div className="demo-sheet-room">
          <Sheet label="The Current: last 10" onClose={() => undefined}>
            <h2
              style={{
                font: '700 26px/1.1 var(--font-hand)',
                borderBottom: '2px solid var(--ink)',
              }}
            >
              The Current: last 10
            </h2>
            <p style={{ padding: '9px 0' }}>Rows go here.</p>
          </Sheet>
        </div>
      ),
    },
    {
      name: 'Sheet with a long list (the close key stays put while it scrolls)',
      render: () => (
        <div className="demo-sheet-room">
          <Sheet label="The Current: last 10" onClose={() => undefined}>
            <h2
              style={{
                font: '700 26px/1.1 var(--font-hand)',
                borderBottom: '2px solid var(--ink)',
              }}
            >
              The Current: last 10
            </h2>
            {longList.map((title, i) => (
              <p key={title} style={{ padding: '9px 0', borderBottom: '1px dashed var(--ink)' }}>
                {i + 1}. {title}
              </p>
            ))}
          </Sheet>
        </div>
      ),
    },
    {
      name: 'Station colours from hue and lightness',
      render: () => (
        <div className="demo-swatches">
          {swatchRows.map(([name, hue, lightness]) => {
            const c = stationColours({ hue, lightness });
            return (
              <div className="demo-swatch" key={name}>
                {name} {hue} / {lightness}
                <i style={{ background: c.face }} />
                <i style={{ background: c.side }} />
                <i style={{ background: c.neon, boxShadow: `0 0 10px 2px ${c.glow}` }} />
              </div>
            );
          })}
        </div>
      ),
    },
    {
      name: 'Icons: the whole set, at the size of a key, a row and three times up',
      render: () => (
        <div className="demo-icons">
          {ICONS.map(([name, Icon]) => (
            <div key={name}>
              <Icon size={19} />
              <Icon size={24} />
              <Icon size={57} />
              <p>{name}</p>
            </div>
          ))}
          <div>
            <HeartIcon filled size={19} />
            <HeartIcon filled size={24} />
            <HeartIcon filled size={57} />
            <p>Saved</p>
          </div>
        </div>
      ),
    },
    {
      name: 'Type: names, labels, handwriting',
      render: () => (
        <div className="demo-stack">
          <p style={{ font: '400 27px/1 var(--font-name)' }}>ON AIR, Last 10</p>
          <p style={{ font: '400 18px/1.1 var(--font-label)' }}>
            NOTHING PLAYING. LAST: THE CURRENT
          </p>
          <p style={{ font: '700 24px/1.2 var(--font-hand)' }}>Saved, from every station</p>
          <p style={{ font: '600 18px/1.2 var(--font-hand)' }}>Bull Believer, Wednesday</p>
        </div>
      ),
    },
  ],
});
