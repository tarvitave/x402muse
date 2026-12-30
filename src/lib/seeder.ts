import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import sharp from 'sharp';
import prisma from './prisma';
import { buildPaintingHints, parseArtistDisplay } from './artFacts';

// Paintings come from the Art Institute of Chicago's public API: its "boosted" (best-known)
// public-domain paintings, so players have a fair chance of knowing the artist.
// The Met's API now returns 410 and the Rijksmuseum needs a key, so they are no longer used.

const AIC_SEARCH = 'https://api.artic.edu/api/v1/artworks/search';
// AIC asks API clients to identify themselves; it refuses generic library user agents.
const USER_AGENT = 'x402muse.com seeder (https://x402muse.com)';
const FIELDS = ['id', 'title', 'artist_title', 'artist_display', 'date_display', 'date_start', 'style_title', 'medium_display', 'image_id'];
const HINT_COST_SOL = 0.00001;

interface AicArtwork {
  id: number;
  title: string;
  artist_title: string | null;
  artist_display: string | null;
  date_display: string | null;
  date_start: number | null;
  style_title: string | null;
  medium_display: string | null;
  image_id: string | null;
}

async function fetchAicPaintings(): Promise<AicArtwork[]> {
  const all: AicArtwork[] = [];
  for (let page = 1; page <= 3; page++) {
    const res = await fetch(AIC_SEARCH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': USER_AGENT, 'AIC-User-Agent': USER_AGENT },
      body: JSON.stringify({
        query: {
          bool: {
            filter: [
              { term: { is_public_domain: true } },
              { term: { is_boosted: true } },
              { term: { 'classification_titles.keyword': 'painting' } },
              { exists: { field: 'image_id' } },
            ],
          },
        },
        fields: FIELDS,
        limit: 100,
        page,
      }),
    });
    if (!res.ok) throw new Error(`AIC search failed: ${res.status}`);
    const body = await res.json();
    all.push(...body.data);
    if (page >= body.pagination.total_pages) break;
  }
  return all.filter(a => a.image_id && a.artist_title && a.artist_display && a.title);
}

async function exists(file: string) {
  return fs.access(file).then(() => true, () => false);
}

/** Saves the painting under public/images and a small copy under public/thumbnails. */
async function saveImages(id: string, imageId: string) {
  const publicDir = path.join(process.cwd(), 'public');
  const imageFile = path.join(publicDir, 'images', `${id}.jpg`);
  const thumbFile = path.join(publicDir, 'thumbnails', `${id}_thumb.jpg`);
  await fs.mkdir(path.dirname(imageFile), { recursive: true });
  await fs.mkdir(path.dirname(thumbFile), { recursive: true });
  if (!(await exists(imageFile))) {
    const res = await fetch(`https://www.artic.edu/iiif/2/${imageId}/full/843,/0/default.jpg`, {
      headers: { 'user-agent': USER_AGENT, 'AIC-User-Agent': USER_AGENT },
    });
    if (!res.ok) throw new Error(`image download failed: ${res.status}`);
    await fs.writeFile(imageFile, Buffer.from(await res.arrayBuffer()));
  }
  if (!(await exists(thumbFile))) {
    await sharp(imageFile).resize({ width: 300 }).jpeg({ quality: 80 }).toFile(thumbFile);
  }
  return { imageUrl: `/images/${id}.jpg`, thumbnailPath: `/thumbnails/${id}_thumb.jpg` };
}

export async function seedPaintings() {
  const artworks = await fetchAicPaintings();
  console.log(`AIC returned ${artworks.length} paintings`);

  const keep: string[] = [];
  const failed: string[] = [];
  const skipped: string[] = [];
  for (const a of artworks) {
    const id = `aic-${a.id}`;
    try {
      const artist = parseArtistDisplay(a.artist_display!, a.artist_title!);
      if (!artist) {
        skipped.push(id);
        continue;
      }
      const images = await saveImages(id, a.image_id!);
      const facts = {
        title: a.title,
        artist: artist.name,
        dateDisplay: a.date_display,
        year: a.date_start,
        nationality: artist.nationality,
        lifespan: artist.lifespan,
        style: a.style_title,
        medium: a.medium_display,
        museumUrl: `https://www.artic.edu/artworks/${a.id}`,
      };
      const hints = buildPaintingHints(facts);
      await prisma.$transaction([
        prisma.painting.upsert({
          where: { id },
          update: { ...facts, ...images, active: true, category: 'painting', source: 'AIC' },
          create: { id, ...facts, ...images, active: true, category: 'painting', source: 'AIC' },
        }),
        prisma.hint.deleteMany({ where: { paintingId: id } }),
        // Random hint ids, so a hint id says nothing about which painting it belongs to.
        ...hints.map((h, position) => prisma.hint.create({
          data: { id: randomUUID(), paintingId: id, label: h.label, content: h.content, costSol: HINT_COST_SOL, isLocked: true, position },
        })),
      ]);
      keep.push(id);
    } catch (e) {
      console.error(`Failed ${id}:`, e);
      failed.push(id);
    }
  }

  // Paintings from older seeds stay in the database (scores refer to them) but leave the game.
  const retired = await prisma.painting.updateMany({
    where: { category: 'painting', id: { notIn: keep } },
    data: { active: false },
  });

  return { count: keep.length, failed: failed.length, skipped: skipped.length, retired: retired.count, breakdown: { AIC: keep.length } };
}

/** Downloads a school crest once and stores it on a white square under public/images. */
async function saveSchoolImage(id: string, url: string) {
  const file = path.join(process.cwd(), 'public', 'images', `${id}.png`);
  await fs.mkdir(path.dirname(file), { recursive: true });
  if (!(await exists(file))) {
    const res = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
    if (!res.ok) throw new Error(`crest download failed: ${res.status}`);
    await sharp(Buffer.from(await res.arrayBuffer()))
      .resize({ width: 420, height: 420, fit: 'contain', background: '#ffffff' })
      .extend({ top: 40, bottom: 40, left: 40, right: 40, background: '#ffffff' })
      .flatten({ background: '#ffffff' })
      .png()
      .toFile(file);
  }
  return `/images/${id}.png`;
}

export async function seedSchools() {
  const { schools } = await import('@/data/schools');
  console.log('Seeding schools...');

  // Clear existing schools (not paintings)
  await prisma.hint.deleteMany({ where: { painting: { category: 'school' } } });
  await prisma.painting.deleteMany({ where: { category: 'school' } });

  let successCount = 0;
  const failed: string[] = [];
  for (const s of schools) {
    try {
      // Crests are stored locally: Wikimedia has changed its image links before.
      const imageUrl = await saveSchoolImage(s.id, s.imageUrl);
      await prisma.painting.create({
        data: {
          id: s.id,
          source: 'STATIC',
          category: 'school',
          active: true,
          title: s.title,
          artist: s.artist ?? s.title,
          imageUrl,
          thumbnailPath: null,
          hints: {
            create: s.hints.map((h, position) => ({
              id: randomUUID(),
              label: h.label,
              content: h.content,
              costSol: h.costSol,
              isLocked: h.isLocked,
              position,
            })),
          },
        },
      });
      successCount++;
    } catch (error) {
      console.error(`Skipped ${s.id}:`, error instanceof Error ? error.message : error);
      failed.push(s.id);
    }
  }
  return { count: successCount, skipped: failed };
}
