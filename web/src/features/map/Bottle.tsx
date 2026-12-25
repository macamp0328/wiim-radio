// A message in a bottle, adrift off the map (#321). Nothing says it is there: a curious hand finds
// it, and inside are two station stories. It plays nothing and changes nothing that is playing.
// The Mac's page only, while Miles looks it over.
import { useEffect, useRef, useState } from 'react';
import { CHOOSE } from '../../stories/lines';
import type { Story } from '../../stories/story';
import wfmu from '../../stories/wfmu';
import wwoz from '../../stories/wwoz';
import './bottle.css';

/** The two the bottle holds. The rest of the stories are on the Last 10 paper (features/last10). */
const STORIES: readonly Story[] = [wfmu, wwoz];

/**
 * Left open and untouched this long, the note goes back in its bottle: while it is up the page
 * cannot refresh itself and the screensaver stays off. Sooner than the screensaver's 5 minutes.
 */
export const PUT_AWAY_MS = 4 * 60_000;
const TOUCHES = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchmove'] as const;

export function Bottle({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      className="map-bottle"
      aria-label="A bottle in the water"
      onClick={onOpen}
    >
      <svg viewBox="0 0 48 34" width="48" height="34" aria-hidden="true">
        <g transform="rotate(-14 24 19)">
          <path
            className="map-bottle-glass"
            d="M9 11H28Q32 11 34 15H40V23H34Q32 27 28 27H9Q5 27 5 23V15Q5 11 9 11Z"
          />
          <rect className="map-bottle-cork" x="40" y="15.5" width="5" height="7" rx="1.5" />
          <rect className="map-bottle-note" x="10" y="15" width="17" height="8" rx="4" />
          <path className="map-bottle-line" d="M22 15.5Q19 19 22 22.5" />
        </g>
        <path className="map-bottle-line" d="M2 29q5 -4 10 0t10 0t10 0t10 0" />
      </svg>
    </button>
  );
}

export function Message({ onClose, first = 0 }: { onClose: () => void; first?: number }) {
  const [at, setAt] = useState(first);
  const paper = useRef<HTMLDivElement>(null);
  const story = STORIES[at] as Story;
  const next = (at + 1) % STORIES.length;

  // Focus comes to the paper, and each story is read from its top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `at` is what turns the paper
  useEffect(() => {
    paper.current?.focus({ preventScroll: true });
    if (paper.current) paper.current.scrollTop = 0;
  }, [at]);

  useEffect(() => {
    let timer = window.setTimeout(onClose, PUT_AWAY_MS);
    const touched = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(onClose, PUT_AWAY_MS);
    };
    // On the way down: the note's own scrolling does not bubble.
    for (const kind of TOUCHES) window.addEventListener(kind, touched, true);
    return () => {
      window.clearTimeout(timer);
      for (const kind of TOUCHES) window.removeEventListener(kind, touched, true);
    };
  }, [onClose]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    // A dialog, so that the shell's Escape leaves this screen open; not modal, so Stop stays in reach.
    <div className="map-message" role="dialog" aria-label={`About ${story.name}`}>
      <div className="map-message-paper" ref={paper} tabIndex={-1}>
        <h3>{story.name}</h3>
        <p className="map-message-city">{story.city}</p>
        <p className="map-message-choose">{CHOOSE[story.name]}</p>
        {story.parts.map((part) => (
          <section key={part.head}>
            <h4>{part.head}</h4>
            <p>{part.words}</p>
          </section>
        ))}
        <section>
          <h4>Some people to meet</h4>
          <p>All times are {story.clock} time.</p>
          <ul>
            {story.people.map((person) => (
              <li key={person}>{person}</li>
            ))}
          </ul>
        </section>
        <p className="map-message-links">
          {story.links.map((link) => (
            <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
              {link.words}
            </a>
          ))}
        </p>
      </div>
      <div className="map-message-keys">
        <button type="button" className="map-message-key" onClick={() => setAt(next)}>
          {`Turn it over: ${STORIES[next]?.name}`}
        </button>
        <button type="button" className="map-message-key" onClick={onClose}>
          Put it back
        </button>
      </div>
    </div>
  );
}
