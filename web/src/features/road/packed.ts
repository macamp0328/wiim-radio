// The roads' file: big (366 kB on the way), so it is asked for only when the road trip opens. Apart from what
// makes a map of it (roads.ts, land.ts), which comes with the screen and not with the first page.
let text: Promise<string> | null = null;

/** Asked for once. If it failed to come, it is asked for again the next time. */
export function askRoads(): Promise<string> {
  text ??= import('./land.txt?raw').then(
    (file) => file.default,
    (why) => {
      text = null;
      throw why;
    },
  );
  return text;
}
