// Remaining guesses as dots: filled = still available.
export default function Dots({ total, left, label = 'guesses left' }: { total: number; left: number; label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={`${left} of ${total} ${label}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < left ? 'bg-ink' : 'bg-line-2'}`} />
      ))}
    </span>
  );
}
