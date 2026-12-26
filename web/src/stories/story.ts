/** An "about this station" story (#321), as the page tells it. */
export interface Story {
  /** The station's name, exactly as the lineup has it (onair/stations.py). */
  name: string;
  city: string;
  /** Whose time the hours in `people` are. */
  clock: string;
  parts: readonly { head: string; words: string }[];
  /** Who to listen for. None where no source names anybody. */
  people: readonly string[];
  links: readonly { words: string; href: string }[];
}
