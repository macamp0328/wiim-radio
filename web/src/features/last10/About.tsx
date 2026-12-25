// The story side of the Last 10 paper (#321): the line to choose by above the songs, which turns the
// paper over, and what is written on the other side. Neither plays, stops or changes anything.
import { useEffect, useState } from 'react';
import { loadStory, type Story } from '../../stories';

/** "WFMU 91.1" is "WFMU" where the words are about the station and not its place on the dial. */
export const shortName = (station: string): string => station.replace(/ \d+(\.\d+)?$/, '');

/** The story, asked for as soon as a paper has one, so that it is there when the paper turns. */
export function useStory(station: string | null): { story: Story | null; failed: boolean } {
  const [got, setGot] = useState<{ station: string; story: Story | null }>();
  useEffect(() => {
    if (station === null) return;
    let wanted = true;
    loadStory(station).then(
      (story) => wanted && setGot({ station, story }),
      () => wanted && setGot({ station, story: null }),
    );
    return () => {
      wanted = false;
    };
  }, [station]);
  const here = got && got.station === station ? got : undefined;
  return { story: here?.story ?? null, failed: here?.story === null };
}

/** The line to choose by, underlined by hand. All of it is the thing to touch. */
export function ChooseLine({
  station,
  line,
  onTurn,
}: {
  station: string;
  line: string;
  onTurn: () => void;
}) {
  return (
    <button type="button" className="last10-choose" onClick={onTurn}>
      {line} <span className="last10-more">More about {shortName(station)}</span>
    </button>
  );
}

export function About({
  line,
  story,
  failed,
  onBack,
}: {
  line: string;
  story: Story | null;
  failed: boolean;
  onBack: () => void;
}) {
  return (
    <div className="last10-about">
      <p className="last10-about-line">{line}</p>
      {story ? (
        <>
          {story.parts.map((part) => (
            <section key={part.head}>
              <h3>{part.head}</h3>
              <p>{part.words}</p>
            </section>
          ))}
          {story.people.length ? (
            <section>
              <h3>Some people to meet</h3>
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
        <p aria-live="polite">{failed ? 'Could not open the story.' : 'Looking...'}</p>
      )}
      <div className="last10-about-foot">
        {story?.links.map((link) => (
          <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
            {link.words}
          </a>
        ))}
        <button type="button" onClick={onBack}>
          Back to the songs
        </button>
      </div>
    </div>
  );
}
