// Turns museum records into the facts the game uses: hints, "close" feedback and the reveal card.

const PARTICLES = new Set(['van', 'von', 'der', 'den', 'de', 'da', 'di', 'del', 'della', 'du', 'le', 'la', 'y']);

export interface ArtistParts {
  /** The name people know: "El Greco", "Vincent van Gogh". */
  name: string;
  nationality: string | null;
  lifespan: string | null;
}

/**
 * AIC's artist_display comes in two shapes:
 *   "Vincent van Gogh (Dutch, 1853–1890)"  or  "El Greco (Doménikos Theotokópoulos; Greek, active in Spain, 1541–1614)"
 *   "Vasily Kandinsky\nRussian, 1866–1944"
 * Returns null when the record names a culture or place rather than an artist
 * ("Spanish", "India\nDesigned by Basawan…"), since those can't be guessed fairly.
 */
export function parseArtistDisplay(display: string | null, artistTitle: string | null): ArtistParts | null {
  if (!display || !artistTitle) return null;
  const lines = display.split('\n').map(l => l.trim()).filter(Boolean);
  const first = lines[0] ?? '';
  const paren = first.match(/^(.*?)\s*\((.*)\)\s*$/);
  let name: string;
  let detail: string;
  if (paren) {
    name = paren[1].trim();
    detail = paren[2].split(';').pop()!.trim(); // drop "Doménikos Theotokópoulos;"
  } else {
    name = first;
    detail = lines[1] ?? '';
  }
  const fold = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const title = fold(artistTitle);
  const nameMatchesTitle = title.includes(fold(name)) || fold(name).includes(title) ||
    fold(name).split(' ').some(w => w.length > 3 && title.includes(w));
  if (!name || !nameMatchesTitle) return null;

  // "Born Moscow (formerly Russian Empire, now Russia); 1866; died Neuilly-sur-Seine, France, 1944"
  if (/^born\b/i.test(detail)) {
    const years = detail.match(/\d{4}/g) ?? [];
    return years.length ? { name, nationality: null, lifespan: years.slice(0, 2).join('–') } : null;
  }
  const parts = detail.split(',').map(p => p.trim()).filter(Boolean);
  const lifespanIdx = parts.findIndex(p => /\d{3,4}/.test(p));
  if (lifespanIdx < 0) return null; // no dates: a culture, workshop or unknown hand
  const lifespan = parts.slice(lifespanIdx).join(', ').replace(/(\d)-(\d)/g, '$1–$2');
  const nationality = parts.slice(0, lifespanIdx).join(', ') || null;
  return { name, nationality, lifespan };
}

/** "Dutch" from "Dutch" or "Greek, active in Spain": used to compare two artists. */
export function primaryNationality(nationality: string | null | undefined): string | null {
  if (!nationality) return null;
  return nationality.split(',')[0].trim().toLowerCase() || null;
}

export function centuryOf(year: number | null | undefined): number | null {
  if (!year) return null;
  return Math.floor((year - 1) / 100) + 1;
}

export function decadeLabel(year: number): string {
  return `The ${Math.floor(year / 10) * 10}s`;
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** "V. G." for Vincent van Gogh, "E. G." for El Greco. */
export function initials(name: string): string {
  return name
    .split(/[\s-]+/)
    .filter(w => w && !PARTICLES.has(w.toLowerCase()))
    .map(w => w[0].toUpperCase() + '.')
    .join(' ');
}

export interface HintSpec {
  label: string;
  content: string;
}

/** Four hints, weakest first. */
export function buildPaintingHints(p: {
  artist: string;
  year: number | null;
  dateDisplay: string | null;
  style: string | null;
  medium: string | null;
  nationality: string | null;
  lifespan: string | null;
}): HintSpec[] {
  const hints: HintSpec[] = [];
  if (p.year) hints.push({ label: 'When was it painted?', content: decadeLabel(p.year) });
  else if (p.dateDisplay) hints.push({ label: 'When was it painted?', content: p.dateDisplay });
  if (p.style) hints.push({ label: 'Style or movement', content: p.style });
  else if (p.medium) hints.push({ label: 'What is it made with?', content: p.medium });
  if (p.nationality || p.lifespan) {
    hints.push({ label: 'About the artist', content: [p.nationality, p.lifespan].filter(Boolean).join(', ') });
  }
  hints.push({ label: "The artist's initials", content: initials(p.artist) });
  return hints;
}
