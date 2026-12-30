// Round the back (#275): two knobs, and three faces step out of the speaker. A cup of tea to a
// boilermaker, a tune you know to "what is this?", and a switch for talk. Where each station sits is
// picked by hand (places.ts). Turning a knob plays nothing: only the Play key changes the station.
import { useState } from 'react';
import { deviceWord, type StationRow, sounds, UNREACHABLE, UNREACHABLE_HOUSE } from '../../api';
import { Key, Led, Panel, Readout, stationStyle, Well } from '../../theme';
import { shortName, songBox } from '../keys/what';
import { StationFace } from '../screensaver/faces/StationFace';
import { useTunedOnAir } from '../tuning';
import { BoilerIcon, TeaIcon, TuneIcon, WhatIcon } from './icons';
import { Knob } from './Knob';
import { left } from './kept';
import { Gone, type Stood, useLeaving } from './Leaving';
import './knobs.css';
import { type Placed, pickThree } from './pick';
import { between } from './words';

/** The name under a face, without its frequency: "KEXP", "Dave FM". */
const tag = (name: string) => shortName(name).replace(/^\d+\.\d\s+/, '');

/** What the card says about where the station is: a guess, said as one. */
const whereLine = ({ spot, moved }: Placed) => {
  if (spot.talk) return 'Talking just now';
  return moved ? 'Our guess for this programme' : 'Our guess at where it sits';
};

function Card({
  found,
  busy,
  onPlay,
}: {
  found: Placed;
  /** The house is switching: nothing washes out meanwhile, as on the keys and the map. */
  busy: boolean;
  onPlay: (st: StationRow) => void;
}) {
  const st = found.station;
  const song = songBox(st);
  const programme = song.kind === 'programme';
  return (
    <Panel className="knobs-card" style={stationStyle(st.look)} aria-label={st.name}>
      <p className="knobs-name">
        {st.name} <span>{st.city}</span>
      </p>
      <Well className="knobs-song">
        <Readout tone={programme ? 'cream' : 'green'}>{song.main}</Readout>
        <Readout tone={programme ? 'sand' : 'teal'}>{song.sub}</Readout>
      </Well>
      <Key
        className="knobs-play"
        stack
        latched={sounds(st)}
        aria-disabled={!st.canPlay && !st.playing && !busy ? true : undefined}
        onClick={() => onPlay(st)}
      >
        <Led tone={sounds(st) ? 'green' : 'off'} />
        <span>Play</span>
      </Key>
      <p className="knobs-where">{whereLine(found)}</p>
    </Panel>
  );
}

export default function Knobs() {
  const { onAir } = useTunedOnAir();
  const { stations, mode, switching, actions, ready, connection, publicSite } = onAir;
  const [want, setWant] = useState(left.want);
  const [talk, setTalk] = useState(left.talk);
  // By name: a slot is only a place (#257).
  const [chosen, setChosen] = useState<string | null>(null);

  const found = pickThree(stations, want, talk);
  const main = found.find((f) => f.station.name === chosen) ?? found[0];
  const sides = found.filter((f) => f !== main);
  const standing = found.map(
    (one): Stood => ({
      station: one.station,
      spot: one === main ? 'main' : sides.indexOf(one) === 0 ? 'left' : 'right',
    }),
  );
  const { gone, forget } = useLeaving(standing);

  const switchTo = (next: boolean) => {
    left.talk = next;
    setTalk(next);
    setChosen(null);
  };
  // A turn always does something: it brings the music back from Talk.
  const turn = (end: 'tea' | 'odd') => (value: number) => {
    left.want = { ...left.want, [end]: value };
    setWant(left.want);
    switchTo(false);
  };

  // The same rules and words as the keys and the map: one switch at a time, and say why not.
  const busy = mode === 'house' && switching !== null;
  const play = (st: StationRow) => {
    if (mode === 'house' && switching) {
      if (switching.slot !== st.slot) actions.toast(`Switching to ${switching.name}`, 'warn');
      return;
    }
    if (!st.canPlay) {
      actions.toast(
        mode === 'house'
          ? 'The speakers are off or not answering'
          : `No stream to play for ${st.name} on this ${deviceWord()}`,
        'warn',
      );
      return;
    }
    void actions.play(st.slot);
  };

  if (!stations.length) {
    return (
      <p className="knobs-words" aria-live="polite">
        {ready && connection === 'down'
          ? publicSite
            ? UNREACHABLE
            : UNREACHABLE_HOUSE
          : 'Looking for the stations...'}
      </p>
    );
  }

  return (
    <div className="knobs">
      <Panel className="knobs-back" aria-label="Two knobs and a speaker">
        <div className="knobs-pair">
          <div className="knobs-one">
            <Knob
              value={want.tea}
              label="Cup of tea to boilermaker"
              valueText={between(want.tea, 'cup of tea', 'boilermaker')}
              onTurn={turn('tea')}
            />
            <div className="knobs-ends" aria-hidden="true">
              <span>
                <TeaIcon />
                Cup of tea
              </span>
              <span>
                <BoilerIcon />
                Boiler&shy;maker
              </span>
            </div>
          </div>
          <div className="knobs-one">
            <Knob
              value={want.odd}
              label="Know the tune to what is this"
              valueText={between(want.odd, 'know the tune', 'what is this')}
              onTurn={turn('odd')}
            />
            <div className="knobs-ends" aria-hidden="true">
              <span>
                <TuneIcon />
                Know the tune
              </span>
              <span>
                <WhatIcon />
                What is this?
              </span>
            </div>
          </div>
        </div>

        {/* biome-ignore lint/a11y/useSemanticElements: a lever of two keys, not a form's fieldset */}
        <div className="knobs-lever" role="group" aria-label="Music or talk">
          <button type="button" aria-pressed={!talk} onClick={() => switchTo(false)}>
            Music
          </button>
          <button type="button" aria-pressed={talk} onClick={() => switchTo(true)}>
            Talk
          </button>
        </div>

        <div className="knobs-speaker">
          {/* Written by name, whoever is nearest: a button moved in the page jumps to its new place and
              steps out again, and CSS does the placing anyway. */}
          {[...found]
            .sort((a, b) => a.station.name.localeCompare(b.station.name))
            .map((one) => {
              const st = one.station;
              const big = one === main;
              return (
                <button
                  key={st.name}
                  type="button"
                  className="knobs-face"
                  style={stationStyle(st.look)}
                  data-spot={standing[found.indexOf(one)]?.spot}
                  data-playing={sounds(st) ? 'true' : undefined}
                  aria-label={`${st.name}, ${st.city}`}
                  aria-pressed={big}
                  onClick={() => setChosen(st.name)}
                >
                  <span className="knobs-head" aria-hidden="true">
                    <StationFace station={st} singing={sounds(st)} still={false} />
                  </span>
                  <span className="knobs-tag" aria-hidden="true">
                    {tag(st.name)}
                  </span>
                </button>
              );
            })}
          {gone.map((who) => (
            <Gone key={who.station.name} who={who} onGone={() => forget(who.station.name)} />
          ))}
          {found.length ? null : (
            <p className="knobs-words">{talk ? 'Nobody is talking.' : 'Nobody is in.'}</p>
          )}
        </div>
      </Panel>

      {/* Read out when somebody else steps out. */}
      <p className="visually-hidden" aria-live="polite">
        {main ? `${main.station.name} steps out` : ''}
      </p>
      {main ? <Card found={main} busy={busy} onPlay={play} /> : null}
    </div>
  );
}
