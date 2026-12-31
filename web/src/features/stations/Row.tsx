// One station on the wall: its key, which plays it, and its name, which lets the paper with its story
// out from under the two of them. The paper comes out here and not as a sheet over the screen, so that
// the place on the wall is kept and the key of the station being read about stays beside its story: the
// row's head stands still at the top while the paper goes by under it.
import { useEffect, useId, useRef, useState } from 'react';
import { type StationRow, sounds } from '../../api';
import { loadStory, type Story } from '../../stories';
import { ChevronIcon, Key, Led, PlayIcon, useReducedMotion } from '../../theme';
import { playSound, readySound } from '../../theme/sounds';
import { lineOf } from './wall';
import { FAILED, FOLD, LOOKING, PEOPLE } from './words';
import { zoomOf } from './zoom';

/** Once the paper is out, this much of the screen should show it, or the row comes up to the top. */
const SHOWS = 0.45;

export interface RowProps {
  station: StationRow;
  /** How deep in the page's headings its name is. */
  level: 3 | 4;
  /** It cannot be played now: its key is faded, and says why. */
  faded: boolean;
  onPlay: (station: StationRow) => void;
  /** For the bench: the story is out from the start. */
  out?: boolean;
}

export function Row({ station: st, level, faded, onPlay, out = false }: RowProps) {
  const line = lineOf(st.name);
  const [open, setOpen] = useState(out);
  // Undefined: not asked for yet, or on its way. Null: it could not be had.
  const [story, setStory] = useState<Story | null>();
  const reduced = useReducedMotion();
  const paperId = useId();
  const row = useRef<HTMLLIElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLButtonElement>(null);
  /** Where the screen stood when the paper was asked for. */
  const stood = useRef(0);
  const Name = `h${level}` as const;
  const Part = `h${level + 1}` as 'h4' | 'h5';

  // Asked for as the finger comes down, so that it is there when the finger lifts.
  const fetchStory = () => {
    if (!story) loadStory(st.name).then(setStory, () => setStory(null));
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the bench opens it like this, once
  useEffect(() => {
    if (out) fetchStory();
  }, []);

  const screen = () => row.current?.closest<HTMLElement>('.screen-body') ?? null;

  const unfold = () => {
    stood.current = screen()?.scrollTop ?? 0;
    // Asked for again on its way in, it turns round from where it is.
    paper.current?.style.removeProperty('transition');
    paper.current?.style.removeProperty('margin-top');
    fetchStory();
    setOpen(true);
  };

  // Folded in the middle of the story, the words stay under the eye while the paper goes: the screen is
  // taken back to the row, and the paper up by as much, so that only its foot is seen to move.
  const fold = () => {
    const body = screen();
    if (body && row.current && head.current && paper.current) {
      const { top } = body.getBoundingClientRect();
      const past = (top - row.current.getBoundingClientRect().top) / zoomOf(body);
      if (past > 0) {
        const to = body.scrollTop - past;
        paper.current.style.transition = 'none';
        paper.current.style.marginTop = `${-past}px`;
        body.scrollTop = to;
      }
    }
    row.current?.removeAttribute('data-out');
    setOpen(false);
    name.current?.focus({ preventScroll: true });
  };

  /** The paper is all the way out, or all the way in. */
  const settled = () => {
    if (!open) {
      paper.current?.style.removeProperty('margin-top');
      return;
    }
    // Moved on the wall by a sort, it is out already and does not come out again (stations.css).
    row.current?.setAttribute('data-out', 'true');
    const body = screen();
    if (!body || !row.current || !head.current) return;
    if (body.scrollTop !== stood.current) return; // the reader has moved on by hand
    const view = body.getBoundingClientRect();
    const from = head.current.getBoundingClientRect().bottom;
    const to = Math.min(row.current.getBoundingClientRect().bottom, view.top + view.height * SHOWS);
    if (view.bottom - from >= to - view.top) return;
    row.current.scrollIntoView({ block: 'start', behavior: reduced ? 'instant' : 'smooth' });
  };

  const playing = sounds(st);
  const word = st.tuning ? 'Tuning' : playing ? 'Playing' : 'Play';
  const here = story !== undefined;

  return (
    <li className="stations-row" ref={row} data-open={open && here}>
      <div className="stations-head" ref={head}>
        <Key
          station={st.look}
          depth="deep"
          stack
          className="stations-key"
          latched={st.playing || st.tuning}
          aria-disabled={faded || undefined}
          aria-label={`${word} ${st.name}`}
          onPointerDown={readySound}
          onClick={() => {
            playSound('key');
            onPlay(st);
          }}
        >
          {/* The arrow is the lamp's place: it gives way to it while the station plays. */}
          <span className="stations-lamp" aria-hidden="true">
            {playing || st.tuning ? (
              <Led tone={st.tuning ? 'amber' : 'red'} />
            ) : (
              <PlayIcon size={18} />
            )}
          </span>
          <span>{word}</span>
        </Key>
        <div className="stations-words">
          <Name className="stations-name">
            {line === null ? (
              <>
                {st.name} <span className="stations-city">{st.city}</span>
              </>
            ) : (
              <button
                type="button"
                ref={name}
                aria-expanded={open}
                aria-controls={here ? paperId : undefined}
                aria-busy={(open && !here) || undefined}
                onPointerDown={fetchStory}
                onClick={open ? fold : unfold}
              >
                {st.name} <ChevronIcon size={14} />
                <span className="stations-city">
                  {st.city}
                  {open && !here ? <span className="stations-wait">{LOOKING}</span> : null}
                </span>
              </button>
            )}
          </Name>
          {line === null ? null : <p className="stations-line">{line}</p>}
        </div>
      </div>
      {here ? (
        <div
          className="stations-fold"
          id={paperId}
          inert={!open}
          onTransitionEnd={(e) => {
            if (e.target === e.currentTarget && e.propertyName === 'grid-template-rows') settled();
          }}
        >
          <div className="stations-clip">
            <div className="paper stations-paper" ref={paper}>
              {story ? (
                <>
                  {story.parts.map((part) => (
                    <section key={part.head}>
                      <Part>{part.head}</Part>
                      <p>{part.words}</p>
                    </section>
                  ))}
                  {story.people.length ? (
                    <section>
                      <Part>{PEOPLE}</Part>
                      <p>All times are {story.clock} time.</p>
                      <ul>
                        {story.people.map((person) => (
                          <li key={person}>{person}</li>
                        ))}
                      </ul>
                    </section>
                  ) : null}
                </>
              ) : (
                <p role="alert">{FAILED}</p>
              )}
              <div className="stations-foot">
                {story?.links.map((link) => (
                  <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                    {link.words}
                  </a>
                ))}
                <button type="button" onClick={fold}>
                  {FOLD}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </li>
  );
}
