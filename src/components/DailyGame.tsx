'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useWallet } from '@solana/wallet-adapter-react';
import ArtFrame from './game/ArtFrame';
import Dots from './game/Dots';
import GuessBox, { useArtistNames } from './game/GuessBox';
import RevealCard, { RevealInfo } from './game/RevealCard';
import HintCard from './HintCard';
import Leaderboard from './Leaderboard';
import HowToPlay from './HowToPlay';
import { useWalletSession } from '@/lib/useWalletSession';
import { usePlayerStore } from '@/lib/playerStore';

interface DailyItem {
  slot: number;
  imageUrl: string;
  level: number;
  guessesLeft: number;
  sharpen: number;
  solved: boolean;
  done: boolean;
  points: number | null;
  available: number;
  hintsUsed: number;
  hints: { id: string; label: string; costSol: number; isLocked: boolean; content: string }[];
  reveal?: RevealInfo;
}

interface DailyData {
  number: number;
  day: string;
  nextAt: string;
  rules: { size: number; maxGuesses: number; maxPoints: number; sharpLevel: number };
  signedIn: boolean;
  wallet: string | null;
  hasProfile: boolean;
  streak: number;
  items: DailyItem[];
}

function square(i: DailyItem) {
  if (!i.done) return '⬜';
  if (!i.solved) return '⬛';
  return (i.points ?? 0) >= 9 ? '🟩' : '🟨';
}

function useCountdown(to: string | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!to) return '';
  const ms = Math.max(0, new Date(to).getTime() - now);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h}h ${m}m`;
}

export default function DailyGame() {
  const { publicKey } = useWallet();
  const { ensureSession } = useWalletSession();
  const setWalletMenuOpen = usePlayerStore((s) => s.setWalletMenuOpen);
  const openProfile = usePlayerStore((s) => s.openProfile);
  const profileVersion = usePlayerStore((s) => s.profileVersion);

  const [data, setData] = useState<DailyData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [slot, setSlot] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'info' | 'warn' | 'good' } | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const artists = useArtistNames(true);

  const load = useCallback(async (pickSlot = false) => {
    try {
      const res = await fetch('/api/daily', { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const d: DailyData = await res.json();
      setData(d);
      setLoadError(false);
      if (pickSlot) {
        const firstOpen = d.items.findIndex(i => !i.done);
        setSlot(firstOpen >= 0 ? firstOpen : 0);
      }
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => { load(true); }, [load, profileVersion]);

  const walletAddress = publicKey?.toBase58() ?? null;
  const sessionMatches = !!data?.signedIn && (!walletAddress || data.wallet === walletAddress);
  const ready = sessionMatches && !!data?.hasProfile;
  // Reload when the wallet changes (connect, switch or disconnect).
  useEffect(() => { if (data) load(); }, [walletAddress]); // eslint-disable-line react-hooks/exhaustive-deps

  const item = data?.items[slot];
  const finished = !!data && data.items.length > 0 && data.items.every(i => i.done);
  const totalPoints = data?.items.reduce((s, i) => s + (i.points ?? 0), 0) ?? 0;
  const countdown = useCountdown(data?.nextAt);

  const shareText = useMemo(() => {
    if (!data) return '';
    return `Muse x402 · Daily five #${data.number}\n${data.items.map(square).join('')}  ${totalPoints} pts\nhttps://x402muse.com`;
  }, [data, totalPoints]);

  const signIn = async () => {
    setSigningIn(true);
    setMessage(null);
    try {
      await ensureSession();
      await load(true);
    } catch {
      setMessage({ text: 'Sign-in was cancelled. It is a free signature, not a payment.', tone: 'warn' });
    } finally {
      setSigningIn(false);
    }
  };

  const replaceItem = (next: DailyItem) => {
    setData(d => d && { ...d, items: d.items.map(i => (i.slot === next.slot ? next : i)) });
  };

  const handleProblem = (status: number, body: { error?: string; needsSignIn?: boolean; needsProfile?: boolean }) => {
    if (body.needsSignIn) { setMessage({ text: 'Sign in with your wallet to play.', tone: 'warn' }); load(); return; }
    if (body.needsProfile) { openProfile(); return; }
    setMessage({ text: body.error || `Something went wrong (${status}). Please try again.`, tone: 'warn' });
  };

  const guess = async (text: string) => {
    if (!item) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/daily/guess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slot: item.slot, guess: text }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return handleProblem(res.status, body);
      replaceItem(body.item);
      if (body.correct && body.scored) {
        setMessage({ text: `Correct! +${body.item.points} points.`, tone: 'good' });
        setRefreshKey(k => k + 1);
      } else if (body.item.done && !body.item.solved) {
        setMessage({ text: 'Out of guesses for this one.', tone: 'warn' });
      } else if (body.feedback) {
        setMessage({ text: body.feedback, tone: 'info' });
      } else if (body.message) {
        setMessage({ text: body.message, tone: 'info' });
      }
    } catch {
      setMessage({ text: 'Network error. Please try again.', tone: 'warn' });
    } finally {
      setBusy(false);
    }
  };

  const sharpen = async () => {
    if (!item) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/daily/sharpen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slot: item.slot }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return handleProblem(res.status, body);
      replaceItem(body.item);
    } finally {
      setBusy(false);
    }
  };

  const goNext = () => {
    if (!data) return;
    const order = [...data.items.slice(slot + 1), ...data.items.slice(0, slot)];
    const next = order.find(i => !i.done);
    if (next) { setSlot(next.slot); setMessage(null); }
  };

  const share = async () => {
    try {
      if (navigator.share && /Mobi/i.test(navigator.userAgent)) await navigator.share({ text: shareText });
      else { await navigator.clipboard.writeText(shareText); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch { /* cancelled */ }
  };

  const dateLabel = data
    ? new Date(data.day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
    : '';

  return (
    <main className="max-w-6xl mx-auto px-4">
      <section className="pt-8 pb-6 sm:pt-12">
        <p className="label">Daily five{data ? ` · #${data.number} · ${dateLabel}` : ''}</p>
        <h1 className="mt-2 text-4xl sm:text-5xl font-bold tracking-tight leading-[1.05]">
          Name the <span className="highlight">painter.</span>
        </h1>
        <p className="mt-3 text-lg text-ink/75 max-w-2xl">
          Five famous paintings, the same for everyone today. They start blurred; every clue costs a point.
        </p>
      </section>

      {loadError && (
        <div className="card p-6 text-muted">Today&apos;s paintings could not be loaded. Please refresh in a moment.</div>
      )}

      {!data && !loadError && <div className="card p-6 text-muted animate-pulse">Hanging today&apos;s paintings…</div>}

      {data && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4 min-w-0">
            {/* The five paintings */}
            <nav className="grid grid-cols-5 gap-2" aria-label="Today's paintings">
              {data.items.map(i => (
                <button
                  key={i.slot}
                  onClick={() => { setSlot(i.slot); setMessage(null); }}
                  aria-current={i.slot === slot}
                  className={`rounded-[var(--radius-ctl)] border px-2 py-2 text-left transition-colors ${
                    i.slot === slot ? 'border-ink bg-paper shadow-[var(--shadow-card)]' : 'border-line bg-cream hover:bg-paper'
                  }`}
                >
                  <span className="label !text-[10px] block">No. {i.slot + 1}</span>
                  <span className={`block text-sm font-semibold ${i.done ? (i.solved ? 'text-[#00734d]' : 'text-muted') : ''}`}>
                    {i.done ? (i.solved ? `+${i.points}` : 'Missed') : i.slot === slot ? 'Playing' : 'To play'}
                  </span>
                </button>
              ))}
            </nav>

            {finished && (
              <section className="card p-5 border-ink">
                <p className="label">Today&apos;s result</p>
                <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-4xl font-bold tracking-tight">{totalPoints} <span className="text-lg font-medium text-muted">/ {data.rules.size * data.rules.maxPoints} pts</span></p>
                    <p className="mt-1 text-2xl tracking-[.2em]" aria-label="Result squares">{data.items.map(square).join('')}</p>
                    <p className="mt-1 text-sm text-muted">
                      {data.streak > 1 ? `${data.streak}-day streak. ` : ''}Next five in {countdown}.
                    </p>
                  </div>
                  <button onClick={share} className="btn btn-dark">{copied ? 'Copied!' : 'Share result'}</button>
                </div>
              </section>
            )}

            {item && (
              <>
                <ArtFrame
                  src={item.imageUrl}
                  caption={`Painting ${item.slot + 1} of ${data.items.length}`}
                  aside={!item.done && ready ? <span className="font-mono text-xs bg-yellow text-ink rounded-full px-2.5 py-1">Worth {item.available} pts</span> : undefined}
                />

                {item.done && item.reveal ? (
                  <RevealCard reveal={item.reveal} solved={item.solved} points={item.points}>
                    {!finished && (
                      <button onClick={goNext} className="btn btn-primary">Next painting →</button>
                    )}
                  </RevealCard>
                ) : !ready ? (
                  <section className="card p-5">
                    <p className="label">Play today&apos;s five</p>
                    <p className="mt-1 text-sm text-muted">
                      Scores are tied to a Solana wallet. The built-in Muse wallet works too, and none of these steps cost anything.
                    </p>
                    <ol className="mt-4 space-y-3">
                      <Step n={1} done={!!walletAddress || sessionMatches} title="Connect a wallet">
                        {!walletAddress && !sessionMatches && (
                          <button onClick={() => setWalletMenuOpen(true)} className="btn btn-primary !py-1.5 text-sm">Connect wallet</button>
                        )}
                      </Step>
                      <Step n={2} done={sessionMatches} title="Sign in with a free signature">
                        {!!walletAddress && !sessionMatches && (
                          <button onClick={signIn} disabled={signingIn} className="btn btn-primary !py-1.5 text-sm">
                            {signingIn ? 'Waiting for wallet…' : 'Sign in'}
                          </button>
                        )}
                      </Step>
                      <Step n={3} done={!!data.hasProfile} title="Pick a player name">
                        {sessionMatches && !data.hasProfile && (
                          <button onClick={openProfile} className="btn btn-primary !py-1.5 text-sm">Pick a name</button>
                        )}
                      </Step>
                    </ol>
                    <p className="mt-4 text-sm">
                      Or <Link href="/painters" className="underline decoration-yellow decoration-2 underline-offset-4">practice without a wallet</Link>.
                    </p>
                  </section>
                ) : (
                  <section className="card p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Dots total={data.rules.maxGuesses} left={item.guessesLeft} />
                        <span className="text-sm text-muted">{item.guessesLeft} {item.guessesLeft === 1 ? 'guess' : 'guesses'} left</span>
                      </div>
                      <button
                        onClick={sharpen}
                        disabled={busy || item.sharpen >= data.rules.sharpLevel}
                        className="btn btn-ghost !py-1.5 text-sm"
                      >
                        {item.sharpen >= data.rules.sharpLevel ? 'Fully sharp' : 'Sharpen'}
                        <span className="font-mono text-xs text-muted">
                          {item.sharpen >= data.rules.sharpLevel ? '' : `${item.sharpen}/${data.rules.sharpLevel} · −1 pt`}
                        </span>
                      </button>
                    </div>
                    <GuessBox
                      onGuess={guess}
                      busy={busy}
                      placeholder="Who painted it? The surname is enough"
                      suggestions={artists}
                    />
                  </section>
                )}

                {message && (
                  <p
                    role="status"
                    className={`rounded-[var(--radius-ctl)] px-4 py-3 text-sm border ${
                      message.tone === 'good' ? 'bg-green-soft border-green' : message.tone === 'warn' ? 'bg-red-soft border-red/40' : 'bg-yellow-soft border-yellow'
                    }`}
                  >
                    {message.text}
                  </p>
                )}
              </>
            )}
            <HowToPlay />
          </div>

          <aside className="space-y-4">
            {item && (
              <section className="card p-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-bold">Hints</h2>
                  <span className="label">−1 pt each</span>
                </div>
                <div className="space-y-3">
                  {item.hints.map((h, idx) => (
                    <HintCard
                      key={h.id}
                      index={idx}
                      hint={h}
                      pointCost="−1 pt"
                      disabled={!ready || item.done}
                      onUnlock={() => load()}
                    />
                  ))}
                </div>
                {!ready && <p className="mt-3 text-xs text-muted">Sign in to open hints.</p>}
              </section>
            )}
            <Leaderboard refreshKey={refreshKey} highlight={data.wallet ?? undefined} />
          </aside>
        </div>
      )}
    </main>
  );
}

function Step({ n, done, title, children }: { n: number; done: boolean; title: string; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span className={`h-7 w-7 shrink-0 rounded-full flex items-center justify-center font-mono text-xs ${done ? 'bg-green text-paper' : 'bg-cream border border-line-2'}`}>
        {done ? '✓' : n}
      </span>
      <span className={`flex-1 text-[15px] ${done ? 'text-muted line-through decoration-line-2' : 'font-medium'}`}>{title}</span>
      {children}
    </li>
  );
}
