import { type ReactNode, useState } from 'react';
import { Key, Panel } from '../../theme';

/** The way through Google's pages, as little boxes with arrows between them. */
function Trail({ parts }: { parts: string[] }) {
  return (
    <p className="yt-trail">
      {parts.map((part, i) => (
        <span key={part} className="yt-trail-part">
          <span className="yt-box">{part}</span>
          {i < parts.length - 1 ? <span aria-hidden="true">&gt;</span> : null}
        </span>
      ))}
    </p>
  );
}

interface Step {
  title: string;
  body: ReactNode;
}

// Today's wording and steps (`_render_youtube_setup` in house/dashboard.py), laid out as drawn.
function steps(redirectUri: string): Step[] {
  return [
    {
      title: 'Switch on the YouTube Data API',
      body: (
        <>
          <p>
            Open{' '}
            <a
              className="yt-link"
              href="https://console.cloud.google.com/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Cloud Console
            </a>
            , create or select a project, and enable YouTube Data API v3.
          </p>
          <Trail
            parts={['Google Cloud Console', 'Your project', 'YouTube Data API v3', 'Enable']}
          />
        </>
      ),
    },
    {
      title: 'Set it to In production',
      body: (
        <>
          <Trail
            parts={[
              'Google Auth Platform',
              'OAuth consent screen',
              'External',
              'Publishing status: In production',
            ]}
          />
          <p>So refresh tokens do not expire after 7 days.</p>
        </>
      ),
    },
    {
      title: 'Create an OAuth client ID',
      body: (
        <>
          <Trail parts={['Clients / Credentials', 'OAuth client ID', 'Web application']} />
          <p>With this Authorized redirect URI:</p>
          <code className="yt-readout">{redirectUri}</code>
        </>
      ),
    },
    {
      title: 'Paste the two values below',
      body: <p>The Client ID and the Client Secret.</p>,
    },
  ];
}

/** The one-time set-up in Google, each step tickable. The ticks are only for the person's place. */
export function Steps({ redirectUri }: { redirectUri: string }) {
  const [ticked, setTicked] = useState<readonly number[]>([]);
  const all = steps(redirectUri);
  const toggle = (n: number) =>
    setTicked((was) => (was.includes(n) ? was.filter((t) => t !== n) : [...was, n]));
  const summary =
    ticked.length === all.length
      ? 'All done'
      : ticked.length
        ? `${ticked.length} of ${all.length} done`
        : 'Tick as you go';

  return (
    <Panel className="yt-card">
      <div className="yt-card-head">
        <h3 className="yt-card-title">One-time Google setup (free)</h3>
        <span className="yt-card-aside">{summary}</span>
      </div>
      <ol className="yt-steps">
        {all.map((step, i) => {
          const n = i + 1;
          const done = ticked.includes(n);
          return (
            <li key={step.title} className="yt-step">
              <Key
                className="yt-tick"
                depth="flat"
                latched={done}
                aria-label={`Step ${n} done`}
                onClick={() => toggle(n)}
              >
                {done ? '✓' : n}
              </Key>
              <div className="yt-step-body">
                <h4 className="yt-step-title">{step.title}</h4>
                {step.body}
              </div>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
