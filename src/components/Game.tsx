'use client';

import { useState, useEffect } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { Painting, GameMode } from '@/lib/types';
import HintCard from './HintCard';
import { useWalletSession } from '@/lib/useWalletSession';

const MAX_GUESSES = 5;

interface Reveal { title: string; artist: string; answer: string }

const MODE_CONFIG = {
  painting: {
    endpoint: '/api/paintings',
    placeholder: 'Guess the artist...',
    loadingText: 'Loading masterpiece...',
    successLabel: (r: Reveal) => `${r.title} by ${r.artist}`,
  },
  school: {
    endpoint: '/api/schools',
    placeholder: 'Guess the school...',
    loadingText: 'Loading challenge...',
    successLabel: (r: Reveal) => r.title,
  },
};

export function GameContent({ mode, onScoreSubmitted }: { mode: GameMode; onScoreSubmitted?: () => void }) {
  const { publicKey } = useWallet();
  const [allItems, setAllItems] = useState<Painting[]>([]);
  const [currentItem, setCurrentItem] = useState<Painting | null>(null);
  const [guess, setGuess] = useState('');
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [unlockedHints, setUnlockedHints] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [guessesLeft, setGuessesLeft] = useState(MAX_GUESSES);
  const [blurLevel, setBlurLevel] = useState(20);
  const [hintsUsedCount, setHintsUsedCount] = useState(0);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const { ensureSession } = useWalletSession();

  const config = MODE_CONFIG[mode];

  useEffect(() => {
    // Reset state on mode change
    setIsLoading(true);
    setCurrentItem(null);
    setGuess('');
    setIsCorrect(null);
    setUnlockedHints({});
    setGuessesLeft(MAX_GUESSES);
    setBlurLevel(20);
    setHintsUsedCount(0);
    setReveal(null);
    setNotice(null);

    setLoadError(false);
    fetch(config.endpoint + '?t=' + new Date().getTime())
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error('No data');
      })
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setAllItems(data);
          const randomIndex = Math.floor(Math.random() * data.length);
          setCurrentItem(data[randomIndex]);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false));
  }, [mode, config.endpoint]);

  // Restore this player's round from the server (guesses left, solved, opened hints).
  const currentId = currentItem?.id;
  useEffect(() => {
    if (!currentId || !publicKey) return;
    let cancelled = false;
    fetch(`/api/rounds?paintingId=${encodeURIComponent(currentId)}&mode=${mode}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(state => {
        if (cancelled || !state || !state.signedIn) return;
        setGuessesLeft(state.guessesLeft);
        setUnlockedHints(state.unlockedHints || {});
        setHintsUsedCount(Object.keys(state.unlockedHints || {}).length);
        if (state.reveal) setReveal(state.reveal);
        if (state.solved) {
          setIsCorrect(true);
          setNotice('You already solved this one this week.');
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [currentId, publicKey, mode]);

  if (!isLoading && loadError) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <div className="text-gray-500">Nothing to play here yet. Please check back soon.</div>
      </div>
    );
  }

  if (isLoading || !currentItem) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <div className="text-gray-500 animate-pulse">{config.loadingText}</div>
      </div>
    );
  }

  const handleGuess = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = guess.trim();
    if (!text || submitting) return;
    setSubmitting(true);
    setNotice(null);
    try {
      // A connected wallet signs in once (a free signature) so the server can score it.
      if (publicKey) {
        try {
          await ensureSession();
        } catch {
          setNotice('Sign-in was cancelled, so this guess will not score points.');
        }
      }
      const res = await fetch('/api/rounds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paintingId: currentItem.id, mode, guess: text }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 403 && data.needsProfile) {
        setNotice('Create your player profile (top right) to score points.');
        return;
      }
      if (!res.ok) {
        setNotice(data.error || 'Something went wrong. Please try again.');
        return;
      }

      if (data.reveal) setReveal(data.reveal);
      if (data.message) setNotice(data.message);

      if (data.correct || data.solved) {
        setIsCorrect(true);
        if (data.scored) {
          setNotice(`+${data.points} points`);
          onScoreSubmitted?.();
        } else if (!data.signedIn) {
          setNotice('Connect your wallet to score points.');
        }
      } else {
        setIsCorrect(false);
        if (typeof data.guessesLeft === 'number') {
          setGuessesLeft(data.guessesLeft);
        } else {
          setGuessesLeft((prev) => Math.max(0, prev - 1));
        }
      }
    } catch {
      setNotice('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReduceBlur = () => {
    setBlurLevel((prev) => Math.max(0, prev - 5));
    setGuessesLeft((prev) => Math.max(0, prev - 1));
  };

  const handleHintUnlock = (id: string, content: string) => {
    setUnlockedHints((prev) => ({ ...prev, [id]: content }));
    setHintsUsedCount((prev) => prev + 1);
    onScoreSubmitted?.();
  };

  const handleNext = () => {
    if (allItems.length <= 1) return;
    let next: Painting;
    do {
      next = allItems[Math.floor(Math.random() * allItems.length)];
    } while (next.id === currentItem?.id && allItems.length > 1);
    setCurrentItem(next);
    setGuess('');
    setIsCorrect(null);
    setUnlockedHints({});
    setGuessesLeft(MAX_GUESSES);
    setBlurLevel(20);
    setHintsUsedCount(0);
    setReveal(null);
    setNotice(null);
  };

  return (
    <div className="flex flex-col md:flex-row gap-8 p-8">
      <div className="flex-1">
        <div className="relative w-full h-96">
          <img
            src={currentItem.imageUrl}
            alt={currentItem.title}
            className="absolute inset-0 w-full h-full object-contain transition-all duration-500"
            style={{
                filter: isCorrect ? 'none' : `blur(${blurLevel}px)`
            }}
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.fallback) {
                img.dataset.fallback = '1';
                img.src = `https://placehold.co/600x400/1f2937/6b7280?text=${encodeURIComponent('?')}`;
              }
            }}
          />
        </div>
        {!isCorrect && (
          <div className="mt-3 flex items-center justify-between">
            <div className="flex gap-2">
              <button
                onClick={handleReduceBlur}
                disabled={blurLevel <= 0 || guessesLeft <= 0}
                className="bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-4 rounded disabled:bg-gray-500 disabled:cursor-not-allowed"
              >
                Less Blur
              </button>
              <button
                onClick={handleNext}
                className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded"
              >
                Skip
              </button>
            </div>
            <span className="text-gray-400 text-sm">
              {guessesLeft} free {guessesLeft === 1 ? 'guess' : 'guesses'} left
            </span>
          </div>
        )}
        {isCorrect && (
          <div className="mt-4 text-center">
            <h2 className="text-3xl font-bold text-green-400">Correct!</h2>
            {reveal && <p className="text-xl">{config.successLabel(reveal)}</p>}
            <button
              onClick={handleNext}
              className="mt-4 bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-6 rounded"
            >
              Next
            </button>
          </div>
        )}
        <form onSubmit={handleGuess} className="mt-4">
          <input
            type="text"
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            placeholder={config.placeholder}
            disabled={guessesLeft <= 0 && !isCorrect}
            className="w-full p-2 bg-gray-800 text-white border border-gray-600 rounded placeholder-gray-400 focus:outline-none focus:border-yellow-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={(guessesLeft <= 0 && !isCorrect) || submitting || isCorrect === true}
            className="mt-2 w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded disabled:bg-gray-500 disabled:cursor-not-allowed"
          >
            Submit Guess
          </button>
        </form>
        {isCorrect === false && guessesLeft > 0 && <p className="mt-2 text-red-500">Incorrect guess. Try again!</p>}
        {notice && <p className="mt-2 text-yellow-400">{notice}</p>}
        {guessesLeft <= 0 && !isCorrect && (
          <div className="mt-2">
            {reveal ? (
              <p className="text-red-500">No guesses left! The answer is: <span className="font-bold text-yellow-400">{reveal.answer}</span></p>
            ) : (
              <p className="text-red-500">No guesses left! Connect your wallet to see answers and score points.</p>
            )}
            <button
              onClick={handleNext}
              className="mt-3 bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-6 rounded"
            >
              Next
            </button>
          </div>
        )}
      </div>
      <div className="w-full md:w-1/3">
        <h3 className="text-2xl font-bold mb-4">Hints</h3>
        <div className="space-y-4">
          {currentItem.hints.map((hint) => (
            <HintCard
              key={hint.id}
              hint={{
                ...hint,
                isLocked: !unlockedHints[hint.id],
                content: unlockedHints[hint.id] || '********'
              }}
              onUnlock={handleHintUnlock}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
