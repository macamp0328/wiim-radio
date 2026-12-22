/**
 * The letters that stand in for a station's logo: while it loads, when it fails, and where a logo
 * would be too small to read (the chips on the map). One rule, so that a station has the same
 * letters on its key, in the strip and on the map.
 *
 *   KUTX 98.9     UTX   a US call sign, without the K or W they all start with
 *   The Current   TC    initials
 *   104.5 Dave FM DFM   initials, a short word in capitals kept whole
 *   Radio         RAD   one word: its first three letters
 */
export function stationMark(name: string): string {
  const words = name
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter((w) => w && !/^\d/.test(w));
  const call = words.find((w) => /^[KW][A-Z]{3}$/.test(w));
  if (call) return call.slice(1);
  if (words.length <= 1) return (words[0] ?? name.trim()).slice(0, 3).toUpperCase() || '?';
  return words
    .map((w) => (/^[A-Z]{2,3}$/.test(w) ? w : w.charAt(0)))
    .join('')
    .slice(0, 3)
    .toUpperCase();
}
