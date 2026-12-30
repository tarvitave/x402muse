import prisma from '@/lib/prisma';
import { todaysDailyIds } from '@/lib/daily';

// What the browser may see of a practice painting or school: never the answer or the
// title (titles like "Self-Portrait" give it away), and never the text of a locked hint.
// Today's daily paintings are left out of practice.
export async function listPublicItems(category: 'painting' | 'school') {
  const exclude = category === 'painting' ? [...(await todaysDailyIds())] : [];
  const data = await prisma.painting.findMany({
    where: { active: true, category, id: { notIn: exclude } },
    include: { hints: { orderBy: { position: 'asc' } } },
  });

  return data.map(p => ({
    id: p.id,
    imageUrl: p.imageUrl,
    category: p.category,
    title: '',
    hints: p.hints.map(h => ({
      id: h.id,
      label: h.label,
      costSol: h.costSol,
      isLocked: h.isLocked,
      content: h.isLocked ? '' : h.content,
    })),
  }));
}

/** Artist names for the guess box suggestions: every active painting's artist, A to Z. */
export async function listArtistNames(): Promise<string[]> {
  const rows = await prisma.painting.findMany({
    where: { active: true, category: 'painting' },
    select: { artist: true },
    distinct: ['artist'],
  });
  return rows.map(r => r.artist).sort((a, b) => a.localeCompare(b));
}
