import { useId } from 'react';
import { type Device, leaderOf, needsLook, type StatusAnswer, useOnAir } from '../../api';
import { Key, Led, Panel } from '../../theme';
import { sentence } from '../../theme/sentence';
import { canBeBroughtUpToDate, type Said, useBringUpToDate } from './useBringUpToDate';
import { behindWords, firmwareWords, streamerLine, volumeWords } from './words';

/** Which key the bench holds armed or writing. The page itself never sets it. */
export interface HeldKey {
  armed?: string;
  writing?: string;
}

interface FixProps {
  device: Device;
  armed: boolean;
  writing: boolean;
  /** A write is under way, here or on another streamer. */
  locked: boolean;
  onTap: () => void;
  onLeave: () => void;
}

const ONLY = 'The one thing on this screen that changes anything. It asks twice.';
const FIRST = 'Its presets as they are now are saved on the Mac first.';

/** What is behind, and the key that puts it right (no key when nothing may be written). */
function Behind({ device, armed, writing, locked, onTap, onLeave }: FixProps) {
  const presets = device.presets;
  if (!presets?.behind) return null;
  const again = `Tap again to write ${presets.of} presets to ${device.name}`;
  const busy = `Writing presets to ${device.name}...`;
  return (
    <div className="status-box">
      <p className="status-box-title">{behindWords(presets.behind, presets.of)}</p>
      {presets.lines.map((line) => (
        <p key={line}>{sentence(line)}</p>
      ))}
      {canBeBroughtUpToDate(device) ? (
        <>
          <Key
            className="status-apply"
            tone={armed ? 'ink' : 'cream'}
            data-apply={device.ip}
            disabled={locked}
            onClick={onTap}
            onBlur={armed ? onLeave : undefined}
            // A held Enter or space would tap twice by itself.
            onKeyDown={(e) => {
              if (e.repeat) e.preventDefault();
            }}
          >
            <span className="status-either" data-or={again} data-then={busy}>
              <span>{writing ? busy : armed ? again : 'Bring up to date'}</span>
            </span>
          </Key>
          <p className="status-either" aria-live="polite" data-or={ONLY} data-then={FIRST}>
            <span>{armed ? FIRST : ONLY}</span>
          </p>
        </>
      ) : null}
    </div>
  );
}

function Outcome({ said }: { said: Said }) {
  return (
    <p className="status-box" data-tone={said.ok ? 'ok' : 'hold'}>
      <span>
        {sentence(said.text)}
        {said.backup ? (
          <>
            {' '}
            <span className="status-asis">{said.backup}</span>.
          </>
        ) : null}
      </span>
    </p>
  );
}

export function Streamers({ status, held }: { status: StatusAnswer; held?: HeldKey }) {
  const { actions } = useOnAir();
  const fix = useBringUpToDate(status.streamers, actions.applyPresets);
  const heading = useId();
  const streamers = status.streamers;
  const leader = leaderOf(streamers);
  const on = streamers.filter((s) => s.ok).length;
  const busy = held?.writing ?? fix.busyIp;
  return (
    <Panel className="status-panel" aria-labelledby={heading}>
      <div className="status-head">
        <h3 id={heading}>Streamers</h3>
        {streamers.length ? (
          <span>
            {on} of {streamers.length} on
          </span>
        ) : null}
      </div>
      <ul className="status-list">
        {streamers.map((s) => {
          const firmware = s.ok ? firmwareWords(s, status.now) : { kind: 'none' as const };
          const volume = s.ok ? volumeWords(s) : '';
          const said = fix.said[s.ip];
          return (
            <li key={s.ip || s.name} className="status-streamer">
              <div className="status-who">
                <Led tone={!s.ok ? 'off' : needsLook(s) ? 'amber' : 'green'} />
                <h4 className="status-name">{s.name}</h4>
                {s.ok ? <span className="status-ip">{s.ip}</span> : null}
              </div>
              <p>{streamerLine(s, leader, status.feeds)}</p>
              {volume || firmware.kind === 'same' ? (
                <p>
                  {[volume, firmware.kind === 'same' ? firmware.text : '']
                    .filter(Boolean)
                    .join(' \u00b7 ')}
                </p>
              ) : null}
              {firmware.kind === 'changed' ? <p className="status-hold">{firmware.text}</p> : null}
              {firmware.kind === 'refused' ? (
                <div className="status-box" data-tone="bad">
                  <p>{firmware.text}</p>
                  {firmware.problems.map((problem) => (
                    <p key={problem}>{sentence(problem)}</p>
                  ))}
                </div>
              ) : null}
              {/* Nothing is known of the presets of one that is off. */}
              {s.ok ? (
                <Behind
                  device={s}
                  armed={(held?.armed ?? fix.armedIp) === s.ip}
                  writing={busy === s.ip}
                  locked={busy !== null && busy !== undefined}
                  onTap={() => void fix.tap(s)}
                  onLeave={fix.disarm}
                />
              ) : null}
              {/* There before there is anything to say, so that what arrives is read out. */}
              <div className="status-said" aria-live="polite">
                {said ? <Outcome said={said} /> : null}
              </div>
            </li>
          );
        })}
      </ul>
      {streamers.length ? null : <p>No streamers are remembered yet.</p>}
      {status.switching ? <p>Switching the house to {status.switching.name} now.</p> : null}
    </Panel>
  );
}
