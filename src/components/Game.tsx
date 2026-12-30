'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Painting, GameMode } from '@/lib/types';
import HintCard from './HintCard';
import ArtFrame from './game/ArtFrame';
import Dots from './game/Dots';
import GuessBox, { useArtistNames } from './game/GuessBox';
import RevealCard, { RevealInfo } from './game/RevealCard';

// Practice play: no points and no wallet needed (hints still use x402 payments).
// Scoring only happens in the daily five.

const MAX_GUESSES = 5;
const BLUR_STEPS = [20, 12, 6, 0];

const MODE_CONFIG = {
  painting: {
    endpoint: '/api/paintings',
    title: <>Practice: name the <span className="highlight">painter.</span></>,
    intro: 'Unlimited paintings, no points, no wallet needed. Today\u2019s daily five are left out.',
    placeholder: 'Who painted it? The surname is enough',
    noun: 'Painting',
  },
  school: {
    endpoint: '/api/schools',
    title: <>Practice: name the <span className="highlight">school.</span></>,
    intro: 'Guess the university from its blurred crest. No points, no wallet needed.',
    placeholder: 'Which university is it?',
    noun: 'Crest',
  },
};

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function GameContent({ mode }: { mode: GameMode }) {
  const config = MODE_CONFIG[mode];
  const [queue, setQueue] = useState<Painting[]>([]);
  const [index, setIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [guessesLeft, setGuessesLeft] = useState(MAX_GUESSES);
  const [blurStep, setBlurStep] = useState(0);
  const [reveal, setReveal] = useState<RevealInfo | null>(null);
  const [solved, setSolved] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [played, setPlayed] = useState({ solved: 0, total: 0 });
  const artists = useArtistNames(mode === 'painting');

  useEffect(() => {
    setIsLoading(true);
    setLoadError(false);
    fetch(config.endpoint, { cache: 'no-store' })
      .then(res => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) setQueue(shuffle(data));
        else setLoadError(true);
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false));
  }, [config.endpoint]);

  const current = queue[index];

  const resetRound = () => {
    setGuessesLeft(MAX_GUESSES);
    setBlurStep(0);
    setReveal(null);
    setSolved(false);
    setMessage(null);
  };

  const next = () => {
    if (queue.length === 0) return;
    if (reveal) setPlayed(p => ({ solved: p.solved + (solved ? 1 : 0), total: p.total + 1 }));
    setIndex(i => (i + 1) % queue.length);
    resetRound();
  };

  const post = async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/rounds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paintingId: current.id, mode, ...payload }),
    });
    if (!res.ok) throw new Error();
    return res.json();
  };

  const giveUp = async () => {
    setBusy(true);
    try {
      const data = await post({ giveUp: true });
      setReveal(data.reveal);
      setSolved(false);
    } catch {
      setMessage('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const guess = async (text: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const data = await post({ guess: text });
      if (data.correct) {
        setSolved(true);
        setReveal(data.reveal);
        return;
      }
      const left = guessesLeft - 1;
      setGuessesLeft(left);
      if (left <= 0) {
        const r = await post({ giveUp: true });
        setReveal(r.reveal);
        setMessage('Out of guesses.');
      } else {
        setMessage(data.feedback || 'Not this one. Try again.');
      }
    } catch {
      setMessage('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4">
      <section className="pt-8 pb-6 sm:pt-12">
        <p className="label">Practice · no points</p>
        <h1 className="mt-2 text-4xl sm:text-5xl font-bold tracking-tight leading-[1.05]">{config.title}</h1>
        <p className="mt-3 text-lg text-ink/75 max-w-2xl">
          {config.intro}{' '}
          <Link href="/" className="underline decoration-yellow decoration-2 underline-offset-4">Play the daily five</Link> to score.
        </p>
      </section>

      {loadError && <div className="card p-6 text-muted">Nothing to play here yet. Please check back soon.</div>}
      {isLoading && <div className="card p-6 text-muted animate-pulse">Loading…</div>}

      {current && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4 min-w-0">
            <ArtFrame
              src={current.imageUrl}
              blurPx={reveal ? 0 : BLUR_STEPS[blurStep]}
              caption={`${config.noun} ${index + 1} of ${queue.length}`}
              aside={played.total > 0 ? <span className="label">{played.solved}/{played.total} solved</span> : undefined}
            />

            {reveal ? (
              <RevealCard reveal={reveal} solved={solved} mode={mode}>
                <button onClick={next} className="btn btn-primary">Next {config.noun.toLowerCase()} →</button>
              </RevealCard>
            ) : (
              <section className="card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Dots total={MAX_GUESSES} left={guessesLeft} />
                    <span className="text-sm text-muted">{guessesLeft} {guessesLeft === 1 ? 'guess' : 'guesses'} left</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setBlurStep(s => Math.min(BLUR_STEPS.length - 1, s + 1))}
                      disabled={blurStep >= BLUR_STEPS.length - 1}
                      className="btn btn-ghost !py-1.5 text-sm"
                    >
                      Sharpen
                    </button>
                    <button onClick={giveUp} disabled={busy} className="btn btn-ghost !py-1.5 text-sm">Show answer</button>
                    <button onClick={next} className="btn btn-ghost !py-1.5 text-sm">Skip</button>
                  </div>
                </div>
                <GuessBox
                  onGuess={guess}
                  busy={busy}
                  placeholder={config.placeholder}
                  suggestions={mode === 'painting' ? artists : []}
                />
              </section>
            )}

            {message && (
              <p role="status" className="rounded-[var(--radius-ctl)] px-4 py-3 text-sm border bg-yellow-soft border-yellow">{message}</p>
            )}
          </div>

          <aside className="space-y-4">
            <section className="card p-4">
              <h2 className="font-bold mb-3">Hints</h2>
              <div className="space-y-3">
                {current.hints.map((hint, idx) => (
                  <HintCard key={`${current.id}-${hint.id}`} index={idx} hint={hint} onUnlock={() => {}} />
                ))}
              </div>
              <p className="mt-3 text-xs text-muted">Hints are opened with a wallet, using an x402 micropayment.</p>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
