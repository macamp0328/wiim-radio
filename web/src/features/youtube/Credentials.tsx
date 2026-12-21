// The fields and the key that sends them. The Client ID and Client Secret are WRITE-ONLY:
//   - the inputs are uncontrolled, so what is typed never enters React state (or the store);
//   - they are emptied the moment they are sent, before the answer is back;
//   - they have no `name`, so the form could not put them in an address even without the script;
//   - nothing here logs, pre-fills or remembers them.
// Keep it that way: index.test.tsx checks it.
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { safeHref, useOnAir, type YouTubeStatus } from '../../api';
import { Key, Panel } from '../../theme';

export type Sending =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'redirecting' }
  /** `failed`: nothing was saved, or sign-in could not start. */
  | { kind: 'answer'; message: string; failed: boolean };

export const SAVED_NO_SIGN_IN = 'Saved. Add a Client ID and Client Secret to sign in with Google.';
export const NOT_HTTPS = 'The sign-in address was not a secure (https) one, so it was not opened.';

/** Only an https address may take the person to sign in. */
export function httpsOnly(url: unknown): string | null {
  const safe = safeHref(url);
  return safe && /^https:\/\//i.test(safe) ? safe : null;
}

export interface CredentialsProps {
  youtube: YouTubeStatus;
  /** Sends the person to Google. */
  go: (url: string) => void;
  /** Where the form starts, so the bench can show "saving" and "save failed". */
  start?: Sending;
}

export function Credentials({ youtube, go, start }: CredentialsProps) {
  const { actions } = useOnAir();
  const [sending, setSending] = useState<Sending>(start ?? { kind: 'idle' });
  const clientId = useRef<HTMLInputElement>(null);
  const clientSecret = useRef<HTMLInputElement>(null);
  const playlist = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const here = useRef(true);
  const id = useId();

  useEffect(() => {
    here.current = true;
    // Back from Google can restore the page as it was left: let the key be pressed again.
    const restored = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      busy.current = false;
      setSending({ kind: 'idle' });
    };
    window.addEventListener('pageshow', restored);
    return () => {
      here.current = false;
      window.removeEventListener('pageshow', restored);
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const idField = clientId.current;
    const secretField = clientSecret.current;
    if (busy.current || !idField || !secretField) return;
    busy.current = true;
    const answer = actions.saveYouTubeConfig({
      client_id: idField.value.trim(),
      client_secret: secretField.value.trim(),
      playlist_name: playlist.current?.value.trim() ?? '',
    });
    // Sent: gone from the page, whatever comes back.
    idField.value = '';
    secretField.value = '';
    setSending({ kind: 'saving' });

    const result = await answer;
    const say = (message: string, failed: boolean) => {
      busy.current = false;
      setSending({ kind: 'answer', message, failed });
    };
    if (!result.ok) return say(result.error.message, true);
    if (!result.data.ok) return say('Could not save credentials.', true);
    if (!result.data.authorize_url) return say(SAVED_NO_SIGN_IN, false);
    const url = httpsOnly(result.data.authorize_url);
    if (!url) return say(NOT_HTTPS, true);
    // Someone who has left the screen is not to be carried off to Google.
    if (!here.current) return;
    setSending({ kind: 'redirecting' });
    go(url);
  }

  const waiting = sending.kind === 'saving' || sending.kind === 'redirecting';
  const reconnect = youtube.connected || youtube.auth_expired;
  const status =
    sending.kind === 'saving'
      ? 'Saving...'
      : sending.kind === 'redirecting'
        ? 'Redirecting to Google...'
        : sending.kind === 'answer'
          ? sending.message
          : youtube.connected
            ? 'Google sends you back here once you have signed in.'
            : 'Nothing is sent until you press the key.';

  return (
    <Panel className="yt-card">
      <div className="yt-card-head">
        <h3 className="yt-card-title">Credentials</h3>
        <span className="yt-card-aside">Kept on the Mac only</span>
      </div>
      <form className="yt-form" method="post" onSubmit={submit}>
        <label className="yt-field" htmlFor={`${id}-client`}>
          <span>Client ID</span>
          <input
            id={`${id}-client`}
            ref={clientId}
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={
              youtube.has_client
                ? 'Leave blank to keep saved Client ID'
                : '1234567890-xxxx.apps.googleusercontent.com'
            }
          />
        </label>
        <label className="yt-field" htmlFor={`${id}-secret`}>
          <span>Client Secret</span>
          <input
            id={`${id}-secret`}
            ref={clientSecret}
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={
              youtube.has_client ? 'Leave blank to keep saved Client Secret' : 'GOCSPX-...'
            }
          />
        </label>
        <label className="yt-field" htmlFor={`${id}-playlist`}>
          <span>Playlist name</span>
          <input
            // A new name from the server (not typing) redraws the field.
            key={youtube.playlist_name}
            id={`${id}-playlist`}
            ref={playlist}
            type="text"
            autoComplete="off"
            defaultValue={youtube.playlist_name}
            placeholder="On Air"
          />
        </label>
        <Key type="submit" tone="teal" className="yt-go" disabled={waiting}>
          {reconnect ? 'Reconnect with Google' : 'Save & Sign in with Google'}
        </Key>
      </form>
      <p
        className="yt-answer"
        aria-live="polite"
        data-failed={sending.kind === 'answer' && sending.failed ? 'true' : undefined}
      >
        {status}
      </p>
    </Panel>
  );
}
