/** Remembers the last few things made, by a word for each: a layout takes a phone a moment. */
export function kept<T>(most = 8): (word: string, make: () => T) => T {
  const all = new Map<string, T>();
  return (word, make) => {
    const old = all.get(word);
    if (old !== undefined) return old;
    const made = make();
    all.set(word, made);
    if (all.size > most) all.delete(all.keys().next().value as string);
    return made;
  };
}
