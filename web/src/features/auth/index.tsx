// The lock of the hosted site (#93), and the words for a server that has given nothing to draw (#232).
// The lock: the deck asleep. The keys under this panel are the real ones, in
// their places; the panel lies over the tray and takes no room, so nothing moves when it lifts away.
import { type FormEvent, useEffect, useRef } from 'react';
import { SITE_NAME, UNREACHABLE, UNREACHABLE_HOUSE, useOnAir, whereLine } from '../../api';
import { CastName, Key, Led, Panel, useReducedMotion } from '../../theme';
import { playSound, readySound } from '../../theme/sounds';
import './auth.css';
import { createStirrer, type Stirrer } from './stir';
import { FIELD_ID, type Lock, type LockSays } from './useLock';

const WORDS: Record<LockSays, string> = {
  nothing: '',
  wrong: 'Wrong password',
  later: 'Try again later',
  offline: 'No connection. Try again',
};

export default function Auth({ lock }: { lock: Lock }) {
  if (lock.lost) return <Lost />;
  if (lock.phase !== 'locked' && lock.phase !== 'waking') return null;
  return <LockPanel lock={lock} />;
}

/** Where the password would be asked, when there is nothing yet to ask it over. */
function Lost() {
  const { publicSite } = useOnAir();
  return (
    <Panel tone="strip" className="lock lock-lost">
      <Led tone="off" size={13} />
      <p role="alert">{publicSite ? UNREACHABLE : UNREACHABLE_HOUSE}</p>
    </Panel>
  );
}

function LockPanel({ lock }: { lock: Lock }) {
  const { phase, busy, says, submit } = lock;
  const { playing, phoneLive, place, cast, actions } = useOnAir();
  const field = useRef<HTMLInputElement>(null);
  const leaving = phase === 'waking';
  const reduced = useReducedMotion();
  const stirrer = useRef<Stirrer>(null);

  useEffect(() => field.current?.focus({ preventScroll: true }), []);

  useEffect(() => {
    const shell = field.current?.closest<HTMLElement>('.shell');
    if (!shell) return; // on its bench page there is no deck to stir
    const made = createStirrer(shell, { reduced });
    stirrer.current = made;
    return () => {
      made.stop();
      stirrer.current = null;
    };
  }, [reduced]);

  useEffect(() => {
    if (says !== 'nothing') stirrer.current?.sleep();
  }, [says]);

  // Ready to be typed over.
  useEffect(() => {
    if (says === 'wrong') field.current?.select();
  }, [says]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const password = field.current?.value ?? '';
    if (busy || leaving) return;
    if (password) void submit(password);
    else field.current?.focus();
  };

  return (
    <Panel tone="strip" className="lock" aria-label="Password" inert={leaving}>
      {cast.phase !== 'off' && cast.phase !== 'opening' && !leaving ? (
        // And More, where the TV is let go of, is behind the lock.
        <div className="lock-on">
          <span className="lock-station">
            <CastName line={whereLine(cast)} />
          </span>
          <Key depth="low" onClick={actions.castTap}>
            Let go
          </Key>
        </div>
      ) : null}
      {playing && (phoneLive || place === 'tv') && !leaving ? (
        // The session ran out while this phone, or its TV, was playing. The sound goes on, so Stop has to be here.
        <div className="lock-on">
          <span className="lock-station">{playing.name} is playing</span>
          <Key
            tone="red"
            depth="low"
            onPointerDown={readySound}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.repeat) e.preventDefault();
            }}
            onClick={() => {
              playSound('stop');
              void actions.stop();
            }}
          >
            Stop
          </Key>
        </div>
      ) : null}
      <form className="lock-form" onSubmit={onSubmit}>
        <label className="lock-label" htmlFor={FIELD_ID}>
          Password
        </label>
        {/* A password manager files a password under a name. There is only one here. */}
        <input
          className="visually-hidden"
          type="text"
          name="username"
          autoComplete="username"
          defaultValue={SITE_NAME}
          tabIndex={-1}
          aria-hidden="true"
          readOnly
        />
        <div className="lock-line">
          <input
            ref={field}
            id={FIELD_ID}
            className="lock-field"
            type="password"
            name="password"
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={200}
            onInput={({ currentTarget, nativeEvent }) => {
              const how = (nativeEvent as InputEvent).inputType ?? '';
              stirrer.current?.typed(currentTarget.value.length, how.startsWith('delete'));
            }}
            readOnly={busy}
            aria-invalid={says === 'wrong' || undefined}
            aria-describedby="lock-says"
          />
          <Key
            type="submit"
            className="lock-go"
            aria-busy={busy || undefined}
            data-pressed={busy ? 'true' : undefined}
          >
            Open
          </Key>
        </div>
        <p id="lock-says" className="lock-says" role="alert">
          {WORDS[says]}
        </p>
      </form>
    </Panel>
  );
}
