// Fuzzy answer matching, run on the server only so answers never reach the browser.

const STOP_WORDS = new Set([
  'the', 'of', 'at', 'in', 'and', 'a', 'an', 'for', 'to', 'by',
  'university', 'college', 'institute', 'school',
]);

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
}

function getSignificantWords(s: string): string[] {
  return normalize(s).split(/\s+/).filter(w => w.length > 1 && !STOP_WORDS.has(w));
}

export function isCloseMatch(guess: string, answer: string): boolean {
  const g = normalize(guess);
  const a = normalize(answer);
  if (!g || !a) return false;

  // Exact match
  if (g === a) return true;

  // Substring: guess contained in answer or answer contained in guess
  if (g.length >= 3 && (a.includes(g) || g.includes(a))) return true;

  // Word overlap: if most significant guess words appear in the answer
  const guessWords = getSignificantWords(guess);
  const answerWords = getSignificantWords(answer);
  if (guessWords.length > 0) {
    const matches = guessWords.filter(w =>
      answerWords.some(aw => aw.includes(w) || w.includes(aw))
    );
    const ratio = matches.length / guessWords.length;
    // Accept if >=80% of guess words match and at least 1 significant word matched
    if (ratio >= 0.8 && matches.length >= 1) return true;
  }

  return false;
}

export const MAX_GUESSES = 5;

// Monday 00:00 UTC of the current week; scores, rounds and payouts all use it.
export function currentWeekStart(now = new Date()): Date {
  const day = now.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + diff));
}
