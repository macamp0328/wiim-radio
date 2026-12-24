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
import { stationMark } from './mark';
import { Panel, Readout, Well } from './Panel';
import { Paper, PaperRow } from './Paper';
import { LinkRow, ScreenAside, ScreenFrame } from './Screen';
import { Sheet } from './Sheet';
import { Stub } from './Stub';
import { type StationLook, stationColours } from './station';
import { Toast } from './Toast';
import { FACES, TEXT_STYLES } from './type';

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
  city: string;
  look: StationLook;
  song: string;
  artist: string;
}> = [
  {
    name: 'KUTX',
    city: 'Austin',
    look: { hue: 28, lightness: 0.74 },
    song: 'Texas Sun',
    artist: 'Khruangbin & Leon Bridges',
  },
  {
    name: 'KEXP',
    city: 'Seattle',
    look: { hue: 58, lightness: 0.78 },
    song: 'Not Strong Enough',
    artist: 'boygenius',
  },
  {
    name: 'KCRW',
    city: 'Los Angeles',
    look: { hue: 88, lightness: 0.85 },
    song: 'Nightrider',
    artist: 'Tom Misch',
  },
  {
    name: 'The Current',
    city: 'Minneapolis',
    look: { hue: 128, lightness: 0.8 },
    song: 'Right Back to It',
    artist: 'Waxahatchee',
  },
  {
    name: 'WXPN',
    city: 'Philadelphia',
    look: { hue: 165, lightness: 0.78 },
    song: 'Cranes in the Sky',
    artist: 'Solange',
  },
  {
    name: 'WFUV',
    city: 'New York',
    look: { hue: 195, lightness: 0.78 },
    song: 'Bright Future',
    artist: 'Adrianne Lenker',
  },
  {
    name: 'WYEP',
    city: 'Pittsburgh',
    look: { hue: 225, lightness: 0.7 },
    song: 'Good Luck, Babe!',
    artist: 'Chappell Roan',
  },
  {
    name: 'WWOZ',
    city: 'New Orleans',
    look: { hue: 262, lightness: 0.64 },
    song: 'Hey Pocky A-Way',
    artist: 'The Meters',
  },
  {
    name: 'WBGO',
    city: 'Newark',
    look: { hue: 295, lightness: 0.64 },
    song: 'So What',
    artist: 'Miles Davis',
  },
  {
    name: 'WNCU',
    city: 'Durham',
    look: { hue: 325, lightness: 0.68 },
    song: "Moanin'",
    artist: 'Art Blakey',
  },
  {
    name: 'WQXR',
    city: 'New York',
    look: { hue: 350, lightness: 0.68 },
    song: 'Symphony No. 7',
    artist: 'Beethoven',
  },
  {
    name: 'WUNC',
    city: 'Chapel Hill',
    look: { hue: 12, lightness: 0.59 },
    song: 'All Things Considered',
    artist: 'NPR news',
  },
];

function StationKey({
  s,
  latched,
  disabled,
}: {
  s: (typeof SAMPLE)[number];
  latched?: boolean;
  disabled?: boolean;
}) {
  return (
    <div>
      <Key
        station={s.look}
        depth="deep"
        latched={latched}
        disabled={disabled}
        className="demo-station"
        flush
      >
        <span className="demo-station-name">
          <Well tone="white" className="demo-mark" aria-hidden="true">
            {stationMark(s.name)}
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

function Tray({ latch, faded }: { latch?: string; faded?: boolean }) {
  return (
    <Panel tone="tray" className="demo-tray" aria-label="Stations">
      <div className="demo-tray-grid">
        {SAMPLE.slice(0, 9).map((s) => (
          <StationKey key={s.name} s={s} latched={s.name === latch} disabled={faded} />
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
      <Key stack disabled={stopped} aria-label="Save this song">
        <HeartIcon />
        <span>SAVE</span>
      </Key>
      <Key stack disabled={stopped} aria-label="Share this song">
        <ShareIcon />
        <span>SHARE</span>
      </Key>
      <Key>Guide</Key>
      <Key tone="red" disabled={stopped}>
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

// Every step of the type scale (tokens.css), with something that is really set in it.
const COLOURS = [
  ...['faceplate', 'tray', 'panel', 'paper', 'key-cream', 'groove', 'well-white', 'well-dark'],
  ...['well-faded', 'ink', 'ink-soft', 'ink-faded', 'amber-pale', 'red', 'red-deep', 'red-pale'],
  ...['ok-green', 'switch-off', 'led-green', 'led-amber', 'led-red', 'led-off'],
  ...['shade-1', 'shade-2', 'shade-3', 'shade-4', 'shade-dark'],
];

// The line heights for text that is not cut, and the room between letters.
const ROOM = [
  ['lh-wrap', 'label', 'A few words that go on over two lines of the row they are in'],
  ['lh-name-wrap', 'name', 'The same in round letters, which hang a little lower'],
  ['lh-easy', 'label', 'Whole sentences. They are to be read at ease, so they stand apart.'],
  ['lh-roomy', 'name', 'One line, with room for a taller one'],
  ['ls-name', 'name', 'The song on air'],
  ['ls-sign', 'name', 'ON AIR'],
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
      name: 'Station keys faded: no speakers are on (pale, and still readable)',
      render: () => <Tray faded />,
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
          <Key tone="red">Stop</Key>
          <Key tone="ink">Try again</Key>
          <Key tone="white" latched aria-label="Saved">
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
            <Readout tone="cream">Programme in cream</Readout>
            <Readout tone="sand">Its second line in sand</Readout>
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
                  tone={i === 1 ? 'white' : 'cream'}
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
            <LinkRow title="Signal map" sub="Where the stations are" href="#/map" />
            <Panel>
              <p>STREAMERS</p>
              <p style={{ display: 'flex', alignItems: 'center', gap: 10, height: 42 }}>
                <Led tone="green" label="On" />
                <strong
                  style={{ font: '400 var(--size-name)/var(--lh-name-clip) var(--font-name)' }}
                >
                  BeatBaton
                </strong>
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
          </ScreenFrame>
        </div>
      ),
    },
    {
      name: 'A sub-screen frame: back goes to More',
      render: () => (
        <div className="demo-screen">
          <ScreenFrame title="Status" backHref="#/more" backLabel="Back to More">
            <ScreenAside>as of 3:40 PM</ScreenAside>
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
                font: '700 var(--size-heading)/var(--lh-hand-clip) var(--font-hand)',
                borderBottom: 'var(--border-mid) solid var(--ink)',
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
                font: '700 var(--size-heading)/var(--lh-hand-clip) var(--font-hand)',
                borderBottom: 'var(--border-mid) solid var(--ink)',
              }}
            >
              The Current: last 10
            </h2>
            {longList.map((title, i) => (
              <p
                key={title}
                style={{ padding: '9px 0', borderBottom: 'var(--border-hair) dashed var(--ink)' }}
              >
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
      name: 'Type: every text style, by job (tokens.css)',
      render: () => (
        <div className="demo-stack">
          {FACES.map(({ face, title }) => (
            <div key={face} className="demo-type">
              <h3>{title}</h3>
              {TEXT_STYLES.filter(([, , of]) => of === face).map(([style, size, , job, words]) => (
                <p key={style}>
                  <span style={{ font: `var(--type-${style})` }}>{words}</span>
                  <small>
                    {style},{' '}
                    {getComputedStyle(document.documentElement).getPropertyValue(`--size-${size}`)}.{' '}
                    {job}.
                  </small>
                </p>
              ))}
            </div>
          ))}
        </div>
      ),
    },
    {
      name: 'Tails and accents, cut to their box at the safe line heights',
      render: () => (
        <div className="demo-stack">
          {(['name', 'label', 'hand'] as const).map((face) => (
            <p
              key={face}
              className="demo-clip"
              style={{ font: `600 var(--size-heading)/var(--lh-${face}-clip) var(--font-${face})` }}
            >
              WQXR Ågy Éjp Çq, and on past the edge of the box
            </p>
          ))}
        </div>
      ),
    },
    {
      name: 'Line heights and letter spacing, by job (tokens.css)',
      render: () => (
        <div className="demo-stack demo-type">
          {ROOM.map(([token, face, words]) => (
            <p key={token}>
              <span
                style={{
                  font: `400 var(--size-name) / 1 var(--font-${face})`,
                  [token.startsWith('ls') ? 'letterSpacing' : 'lineHeight']: `var(--${token})`,
                }}
              >
                {words}
              </span>
              <small>
                {token}, {getComputedStyle(document.documentElement).getPropertyValue(`--${token}`)}
              </small>
            </p>
          ))}
        </div>
      ),
    },
    {
      name: 'Colours, shades and lines',
      render: () => (
        <div className="demo-tokens">
          {COLOURS.map((name) => (
            <div key={name}>
              <i style={{ background: `var(--${name})` }} />
              {name}
            </div>
          ))}
          {['border', 'border-mid', 'border-fine', 'border-hair'].map((name) => (
            <div key={name}>
              <b style={{ borderTop: `var(--${name}) solid var(--ink)` }} />
              {name}
            </div>
          ))}
        </div>
      ),
    },
  ],
});
