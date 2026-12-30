// Answer matching, run on the server only so answers never reach the browser.

const STOP_WORDS = new Set([
  'the', 'of', 'at', 'in', 'and', 'a', 'an', 'for', 'to', 'by',
  'university', 'college', 'institute', 'school',
]);

// Name particles: "Vincent van Gogh", "Henri de Toulouse-Lautrec", "called El Greco".
const NAME_PARTICLES = new Set([
  'van', 'von', 'der', 'den', 'de', 'da', 'di', 'del', 'della', 'du', 'le', 'la', 'y', 'called', 'the', 'elder', 'younger',
]);

/** Lower case, accents folded (Cézanne → cezanne), punctuation and hyphens to spaces. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSignificantWords(s: string): string[] {
  return normalize(s).split(' ').filter(w => w.length > 1 && !STOP_WORDS.has(w));
}

// Edit distance where swapping two neighbouring letters counts as one typo ("Renior").
function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * Same word, allowing a typo in longer words: "Renior" for "Renoir", "Cassat" for "Cassatt".
 * Short names only forgive an added or missing letter, so "Monet" never counts as "Manet".
 */
function wordMatches(guess: string, answer: string): boolean {
  if (guess === answer) return true;
  const allowed = answer.length >= 9 ? 2 : answer.length >= 6 ? 1 : 0;
  if (allowed > 0) return Math.abs(guess.length - answer.length) <= allowed && editDistance(guess, answer) <= allowed;
  // 4–5 letters: one extra or missing letter ("Gough", "Dega"), never a changed one.
  return answer.length >= 4 && Math.abs(guess.length - answer.length) === 1 && editDistance(guess, answer) === 1;
}

// Artists known by their first name alone.
const FIRST_NAME_ARTISTS = new Set(['rembrandt', 'raphael', 'titian', 'michelangelo', 'giotto', 'correggio', 'canaletto']);

/**
 * Artist names. The surname alone is enough ("Monet", "van Gogh", "El Greco"), and small
 * typos are forgiven, but a fragment ("mon") or a first name alone ("Claude") is not.
 * `alsoKnownAs` covers names like "Domenico Theotokópoulos, called El Greco".
 */
export function isArtistMatch(guess: string, answer: string, alsoKnownAs: string[] = []): boolean {
  return [answer, ...alsoKnownAs].some(name => matchesName(guess, name));
}

function matchesName(guess: string, name: string): boolean {
  const g = normalize(guess);
  const a = normalize(name);
  if (!g || !a) return false;
  if (g === a) return true;

  const answerWords = a.split(' ');
  const guessWords = g.split(' ').filter(w => !NAME_PARTICLES.has(w));
  if (guessWords.length === 0) return false;

  // Every word the player typed must belong to the name.
  if (!guessWords.every(w => answerWords.some(aw => wordMatches(w, aw)))) return false;

  // And it must include the surname: the last word, any word after a particle
  // ("Goya" in "Francisco José de Goya y Lucientes"), or a famous first name ("Rembrandt").
  const keyWords = [answerWords[answerWords.length - 1]];
  const firstParticle = answerWords.findIndex(w => NAME_PARTICLES.has(w));
  if (firstParticle > 0) keyWords.push(...answerWords.slice(firstParticle + 1).filter(w => !NAME_PARTICLES.has(w)));
  if (FIRST_NAME_ARTISTS.has(answerWords[0])) keyWords.push(answerWords[0]);
  return guessWords.some(w => keyWords.some(k => wordMatches(w, k)));
}

/** School names: word overlap, as before ("Harvard" for "Harvard University"). */
export function isCloseMatch(guess: string, answer: string): boolean {
  const g = normalize(guess);
  const a = normalize(answer);
  if (!g || !a) return false;
  if (g === a) return true;
  if (g.length >= 4 && (a.includes(g) || g.includes(a))) return true;

  const guessWords = getSignificantWords(guess);
  const answerWords = getSignificantWords(answer);
  if (guessWords.length > 0) {
    const matches = guessWords.filter(w => answerWords.some(aw => wordMatches(w, aw)));
    if (matches.length / guessWords.length >= 0.8 && matches.length >= 1) return true;
  }
  return false;
}

export const MAX_GUESSES = 5;

// Monday 00:00 UTC of the current week; the leaderboard and payouts use it.
export function currentWeekStart(now = new Date()): Date {
  const day = now.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + diff));
}

// 00:00 UTC today; daily sets, rounds and opened hints use it.
export function currentDayStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}
