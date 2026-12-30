import Link from 'next/link';

export const metadata = {
  title: 'Blog | Muse x402',
  description: 'Articles and behind-the-scenes posts about building Muse x402 — AI-assisted development, Solana payments, and the x402 protocol.',
  alternates: { canonical: 'https://x402muse.com/blog' },
};

const posts = [
  {
    slug: 'how-we-built-muse-x402',
    title: 'How We Built Muse x402 with Claude Code, GitHub & Digital Ocean',
    date: 'March 6, 2026',
    description:
      'A full walkthrough of how Muse x402 was built entirely inside VSCode using Claude Code, committed to GitHub, and automatically deployed to Digital Ocean — plus the monitoring tools keeping it healthy.',
    tags: ['Claude Code', 'GitHub Actions', 'Digital Ocean', 'Next.js'],
  },
];

export default function BlogIndex() {
  return (
    <main className="min-h-screen max-w-3xl mx-auto px-4 py-10">
      <Link href="/" className="text-ink underline decoration-yellow decoration-2 underline-offset-4 hover:bg-yellow-soft text-sm mb-6 inline-block">
        &larr; Back to the game
      </Link>

      <h1 className="text-4xl font-bold text-ink mb-2">Blog</h1>
      <p className="text-muted mb-10">Behind the scenes of building Muse x402.</p>

      <div className="space-y-6">
        {posts.map((post) => (
          <Link
            key={post.slug}
            href={`/blog/${post.slug}`}
            className="block bg-paper card !shadow-none border border-line rounded-[var(--radius-card)] p-6 hover:border-ink transition-colors group"
          >
            <div className="flex flex-wrap gap-2 mb-3">
              {post.tags.map((tag) => (
                <span key={tag} className="text-xs bg-yellow-soft text-gold px-2 py-0.5 rounded-full">
                  {tag}
                </span>
              ))}
            </div>
            <h2 className="text-xl font-bold text-ink group-hover:underline decoration-yellow transition-colors mb-2">
              {post.title}
            </h2>
            <p className="text-muted text-sm leading-relaxed mb-3">{post.description}</p>
            <p className="text-muted text-xs">{post.date}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
