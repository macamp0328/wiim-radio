// Screen K, YouTube Music set-up (#80). The shell draws it inside its own frame (heading and
// "Back to More"), so this is only the body.
import { useOnAir } from '../../api';
import { Connection } from './Connection';
import { Credentials, type Sending } from './Credentials';
import { Steps } from './Steps';
import { type PageAddress, signInFrom } from './signin';
import './youtube.css';

export interface YouTubeProps {
  /** Where the page was opened. Default: the address bar. The bench and the tests choose one. */
  address?: PageAddress;
  /** Sends the person to Google. Default: this window goes there. */
  go?: (url: string) => void;
  /** Where the form starts, for the bench. */
  start?: Sending;
}

const toGoogle = (url: string) => window.location.assign(url);

export default function YouTube({ address, go = toGoogle, start }: YouTubeProps) {
  const { ready, connection, stations, inHouse, youtube } = useOnAir();

  if (!ready) return <p className="yt-line">Loading...</p>;
  if (connection === 'down' && stations.length === 0) {
    return <p className="yt-line">Dashboard server not reachable</p>;
  }
  // A hosted server has no streamers and, for now, no sign-in of its own (#33).
  if (!inHouse) return <p className="yt-line">YouTube Music sign-in on this site comes later.</p>;
  if (!youtube) return <p className="yt-line">Loading...</p>;

  const signIn = signInFrom(address ?? window.location);

  return (
    <div className="yt">
      {signIn.canStart ? null : (
        <div className="yt-mac" role="note">
          <h3 className="yt-card-title">Open on your Mac</h3>
          <p>
            To finish Google sign-in, open this on the Mac running On Air, since Google redirects
            back to localhost:
          </p>
          <code className="yt-readout">{signIn.macAddress}</code>
        </div>
      )}
      <Connection youtube={youtube} />
      <Steps redirectUri={signIn.redirectUri} />
      <Credentials youtube={youtube} go={go} start={start} />
    </div>
  );
}
