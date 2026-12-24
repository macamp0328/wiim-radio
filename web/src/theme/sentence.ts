/**
 * A sentence starts with a capital, a server's too ("slot 3: ..."). The display letters are no
 * longer set in capitals (#242), which had hidden the ones that did not.
 */
export const sentence = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);
