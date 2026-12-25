// The last two blocks of the screen: what is running, and YouTube Music. Both read only:
// the rows here are links to other screens. The public site has only the first.
import { useId } from 'react';
import { formatWhen, type StatusAnswer, useOnAir } from '../../api';
import { ChevronIcon, KeyLink, Panel } from '../../theme';
import { sentence } from '../../theme/sentence';
import { type Line, savedLine, span, updateLines, youtubeHead } from './words';

function Words({ line }: { line: Line }) {
  return <p className={line.tone === 'plain' ? undefined : `status-${line.tone}`}>{line.text}</p>;
}

function Row({ href, title, aside }: { href: string; title: string; aside?: string }) {
  return (
    <KeyLink className="status-link" depth="low" href={href}>
      <span className="status-link-title">{title}</span>
      {aside ? <span className="status-link-aside">{aside}</span> : null}
      <ChevronIcon size={14} />
    </KeyLink>
  );
}

export function Version({ status }: { status: StatusAnswer }) {
  const heading = useId();
  const { publicSite } = useOnAir();
  const v = status.version;
  const released = [v.date && `Released ${v.date}`, v.commit && `commit ${v.commit}`]
    .filter(Boolean)
    .join(' \u00b7 ');
  return (
    <Panel className="status-panel" aria-labelledby={heading}>
      <div className="status-head">
        <h3 id={heading}>Version</h3>
        {v.name ? <span>{v.name}</span> : null}
      </div>
      <p className="status-title">{v.name ? v.title : 'Version not known'}</p>
      {released ? <p>{released}</p> : null}
      {/* On the public site `started` is one short-lived copy of the server: it says nothing. */}
      {v.started && !publicSite ? (
        <p>
          Running since {formatWhen(v.started)} (for {span(status.now - v.started)})
        </p>
      ) : null}
      {updateLines(status).map((line) => (
        <Words key={line.text} line={line} />
      ))}
    </Panel>
  );
}

export function YouTubeMusic({ status }: { status: StatusAnswer }) {
  const heading = useId();
  const y = status.youtube;
  return (
    <Panel className="status-panel" aria-labelledby={heading}>
      <div className="status-head">
        <h3 id={heading}>YouTube Music</h3>
        <span>{youtubeHead(y)}</span>
      </div>
      <Words line={savedLine(y)} />
      {y.connected && y.playlist_name ? <p>Playlist: {y.playlist_name}</p> : null}
      <Row href="#/saved" title="Saved songs" aside={`${y.saved} saved`} />
      {/* The server's own set-up page, offered only while there is something to sign in to. */}
      {y.connected && !y.auth_expired ? null : (
        <Row
          href="/youtube/setup"
          title={y.auth_expired ? 'Sign in to YouTube Music again' : 'Connect YouTube Music'}
          aside="Google"
        />
      )}
    </Panel>
  );
}
