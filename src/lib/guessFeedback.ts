import prisma from './prisma';
import { isArtistMatch } from './answerMatch';
import { centuryOf, ordinal, primaryNationality } from './artFacts';

export interface GuessFeedback {
  /** The artist the guess was recognised as, if it is one we know. */
  guessedArtist: string | null;
  sameNationality: boolean | null;
  sameCentury: boolean | null;
  message: string;
}

/**
 * After a wrong guess, says whether the guessed artist is from the same country or century
 * as the right one, e.g. "Right country, wrong artist." It only compares facts about the
 * artist the player named, so it never names the answer.
 */
export async function wrongGuessFeedback(
  guess: string,
  target: { artist: string; nationality: string | null; year: number | null },
): Promise<GuessFeedback> {
  const others = await prisma.painting.findMany({
    where: { category: 'painting', artist: { not: target.artist } },
    select: { artist: true, nationality: true, year: true },
  });
  const known = others.find(o => isArtistMatch(guess, o.artist));
  if (!known) {
    return { guessedArtist: null, sameNationality: null, sameCentury: null, message: 'Not this one. Try again.' };
  }

  const tn = primaryNationality(target.nationality);
  const gn = primaryNationality(known.nationality);
  const tc = centuryOf(target.year);
  const gc = centuryOf(known.year);
  const sameNationality = tn && gn ? tn === gn : null;
  const sameCentury = tc && gc ? tc === gc : null;

  let message: string;
  if (sameNationality && sameCentury) message = `Close: same country and century as ${known.artist}, but a different artist.`;
  else if (sameNationality) message = `Warm: the artist is from the same country as ${known.artist}, but a different century.`;
  else if (sameCentury && gc) message = `Warm: the artist worked in the same century as ${known.artist} (the ${ordinal(gc)}), but is from another country.`;
  else if (sameNationality === false && sameCentury === false) message = `Not ${known.artist}: different country and century.`;
  else message = `Not ${known.artist}. Try again.`;

  return { guessedArtist: known.artist, sameNationality, sameCentury, message };
}
