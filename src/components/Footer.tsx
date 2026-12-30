import Link from 'next/link';
import { MuseLogo } from './Header';

const linkClass = 'text-sm text-ink/75 hover:text-ink hover:underline decoration-yellow decoration-2 underline-offset-4';

function External({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
      {children}
    </a>
  );
}

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-cream">
      <div className="max-w-6xl mx-auto px-4 py-10 grid gap-8 sm:grid-cols-2 md:grid-cols-4">
        <div>
          <div className="flex items-center gap-2.5">
            <MuseLogo size={28} />
            <span className="font-bold tracking-tight">Muse x402</span>
          </div>
          <p className="mt-3 text-sm text-muted max-w-xs">
            An art trivia game, and a working demo of x402 micropayments on Solana.
          </p>
        </div>

        <div>
          <h4 className="label mb-3">Play</h4>
          <ul className="space-y-2">
            <li><Link href="/" className={linkClass}>Daily five</Link></li>
            <li><Link href="/painters" className={linkClass}>Practice: artists</Link></li>
            <li><Link href="/school" className={linkClass}>Practice: schools</Link></li>
            <li><Link href="/#how-to-play" className={linkClass}>How to play</Link></li>
            <li><Link href="/blog" className={linkClass}>Blog</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="label mb-3">About</h4>
          <ul className="space-y-2">
            <li><Link href="/privacy" className={linkClass}>Privacy policy</Link></li>
            <li><Link href="/terms" className={linkClass}>Terms of use</Link></li>
            <li><External href="https://tarvit.com/#contact">Contact us</External></li>
          </ul>
        </div>

        <div>
          <h4 className="label mb-3">Built by</h4>
          <ul className="space-y-2">
            <li><External href="https://keelspec.com/">keelspec.com</External></li>
            <li><External href="https://tarvit.com/">tarvit.com</External></li>
            <li><External href="https://x402info.com/">x402info.com</External></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap justify-between gap-2 text-xs text-muted">
          <span>&copy; {new Date().getFullYear()} Muse x402. All rights reserved.</span>
          <span>
            A <a href="https://tarvit.com/" target="_blank" rel="noopener noreferrer" className="underline decoration-yellow decoration-2 underline-offset-4">Tarvit</a> project.
            Paintings courtesy of the Art Institute of Chicago (public domain).
          </span>
        </div>
      </div>
    </footer>
  );
}
