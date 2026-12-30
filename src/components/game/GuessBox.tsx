'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

function fold(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

let artistCache: Promise<string[]> | null = null;
/** Every artist in the game, for suggestions. The list includes all answers, so it gives none away. */
export function useArtistNames(enabled: boolean) {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    if (!enabled) return;
    artistCache ??= fetch('/api/artists').then(r => r.json()).then(d => d.artists ?? []).catch(() => []);
    artistCache.then(setNames);
  }, [enabled]);
  return names;
}

// The guess input with name suggestions as you type (arrow keys + Enter, or tap).
export default function GuessBox({
  onGuess, disabled, busy, placeholder, suggestions = [], buttonLabel = 'Guess',
}: {
  onGuess: (guess: string) => void | Promise<void>;
  disabled?: boolean;
  busy?: boolean;
  placeholder: string;
  suggestions?: string[];
  buttonLabel?: string;
}) {
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = fold(value.trim());
    if (q.length < 2) return [];
    return suggestions
      .filter(n => fold(n).split(/[\s-]+/).some(w => w.startsWith(q)) || fold(n).startsWith(q))
      .slice(0, 6);
  }, [value, suggestions]);

  const submit = async (text: string) => {
    const t = text.trim();
    if (!t || disabled || busy) return;
    setOpen(false);
    setActive(-1);
    await onGuess(t);
    setValue('');
    inputRef.current?.focus();
  };

  return (
    <form
      className="relative flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit(active >= 0 && matches[active] ? matches[active] : value);
      }}
    >
      <div className="relative flex-1">
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => { setValue(e.target.value); setOpen(true); setActive(-1); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (!open || matches.length === 0) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(matches.length - 1, i + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(-1, i - 1)); }
            if (e.key === 'Escape') setOpen(false);
          }}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && matches.length > 0}
          className="input"
        />
        {open && matches.length > 0 && (
          <ul role="listbox" className="absolute left-0 right-0 top-full mt-1 z-30 card !shadow-[var(--shadow-lift)] overflow-hidden">
            {matches.map((m, i) => (
              <li key={m} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => submit(m)}
                  className={`w-full text-left px-3 py-2 text-[15px] ${i === active ? 'bg-yellow-soft' : 'hover:bg-cream'}`}
                >
                  {m}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="submit" disabled={disabled || busy || !value.trim()} className="btn btn-primary shrink-0">
        {busy ? 'Checking…' : buttonLabel}
      </button>
    </form>
  );
}
