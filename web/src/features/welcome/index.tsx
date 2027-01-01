// The welcome (#571): a letter that rises out of the strip once, for somebody who has never been here. On
// the public site only, over the deck and nowhere else. This says whether and when; Letter.tsx is the paper.
import { useEffect, useState } from 'react';
import { LOCAL_SLOT, useOnAir } from '../../api';
import { useHashRoute } from '../../shell/useHashRoute';
import { useMediaQuery, useReducedMotion } from '../../theme';
import { ON_ITS_SIDE } from '../figures';
import { noteVisit } from '../figures/memory';
import { useFigures } from '../figures/setting';
import { Letter } from './Letter';
import { neverMet, noteSeen, useAsked } from './seen';

export { WelcomeRow } from './WelcomeRow';

/** The deck has it to itself for this long first (`--dur-letter-after`). */
export const AFTER_MS = 700;

export default function Welcome({ wide = false }: { wide?: boolean }) {
  const { ready, locked, publicSite, stations } = useOnAir();
  const onDeck = useHashRoute().name === 'deck';
  const side = useMediaQuery(ON_ITS_SIDE);
  const still = useReducedMotion();
  const creature = useFigures();
  const asked = useAsked();

  // Asked before anything of this visit is written down.
  const [phase, setPhase] = useState<'due' | 'here' | 'gone'>(() => (neverMet() ? 'due' : 'gone'));
  /** The "What is this?" of More that has been answered. */
  const [answered, setAnswered] = useState(asked);
  const [wanted, setWanted] = useState(false);
  if (asked !== answered) {
    setAnswered(asked);
    setWanted(true);
    if (phase !== 'here') setPhase('due');
  }

  const there = publicSite && ready && !locked && stations.length > 0;
  const live = stations.some((s) => s.playing || s.tuning);

  useEffect(() => {
    if (phase !== 'due' || !there || !onDeck) return;
    // Somebody who has pressed a station already knows what this is.
    if (live && !wanted) {
      setPhase('gone');
      return;
    }
    const timer = setTimeout(
      () => {
        // Its creature is the visit of a little figure, so the next one is as far off as after any.
        noteVisit();
        setPhase('here');
      },
      still ? 0 : AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [phase, there, onDeck, live, wanted, still]);

  // A press on a station leaves the letter where it is, but it has been read, or will be.
  useEffect(() => {
    if (phase === 'here' && live) noteSeen();
  }, [phase, live]);

  if (phase !== 'here' || !there) return null;
  return (
    <Letter
      count={stations.filter((s) => s.slot !== LOCAL_SLOT).length}
      layout={side ? 'side' : wide ? 'wide' : 'upright'}
      live={live}
      covered={!onDeck}
      tucked={wide && !onDeck}
      creature={creature}
      still={still}
      onClose={() => noteSeen()}
      onGone={() => setPhase('gone')}
    />
  );
}
