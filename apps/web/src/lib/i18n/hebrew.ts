/**
 * A Hebrew prefix letter (ב, ל, מ, ו, ש) joined to a word: straight onto Hebrew ("בליסבון"),
 * with a maqaf before anything else ("ב-Lisbon", "ו-Ben", "ב-2027"). A mark that isolates the
 * word's direction (U+2068) isn't its first letter.
 */
export const prefixed = (letter: string, word = '') =>
  /^\u2068?[\u0590-\u05FF]/.test(word) ? `${letter}${word}` : `${letter}-${word}`;
