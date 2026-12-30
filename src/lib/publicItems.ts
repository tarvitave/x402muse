import prisma from '@/lib/prisma';

// What the browser may see of a painting or school challenge: never the answer, and
// never the text of a locked hint (that is paid for, or at least counted, via /api/hints).
export async function listPublicItems(category: 'painting' | 'school') {
  const data = await prisma.painting.findMany({
    where: { active: true, category },
    include: { hints: true },
  });

  return data.map(p => ({
    id: p.id,
    imageUrl: p.imageUrl,
    thumbnailPath: p.thumbnailPath,
    category: p.category,
    blurLevel: 'blur(20px)',
    // In school mode the title is the answer; in painting mode the artist is.
    title: category === 'school' ? '' : p.title,
    hints: p.hints.map(h => ({
      id: h.id,
      label: h.label,
      costSol: h.costSol,
      isLocked: h.isLocked,
      content: h.isLocked ? '' : h.content,
    })),
  }));
}
