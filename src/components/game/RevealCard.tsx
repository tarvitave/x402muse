export interface RevealInfo {
  title: string;
  artist: string;
  answer: string;
  dateDisplay?: string | null;
  medium?: string | null;
  style?: string | null;
  nationality?: string | null;
  lifespan?: string | null;
  museumUrl?: string | null;
}

// What the painting was, once a round is over: the part players enjoy and learn from.
export default function RevealCard({
  reveal, solved, points, mode = 'painting', children,
}: {
  reveal: RevealInfo;
  solved: boolean;
  points?: number | null;
  mode?: 'painting' | 'school';
  children?: React.ReactNode;
}) {
  const about = [reveal.nationality, reveal.lifespan].filter(Boolean).join(', ');
  return (
    <div className={`rounded-[var(--radius-card)] border p-5 ${solved ? 'border-green bg-green-soft' : 'border-line bg-cream'}`}>
      <div className="flex items-center justify-between gap-3">
        <span className={`label ${solved ? '!text-[#00734d]' : ''}`}>{solved ? 'Solved' : 'The answer'}</span>
        {typeof points === 'number' && (
          <span className="font-mono text-sm font-medium">{points > 0 ? `+${points}` : '0'} pts</span>
        )}
      </div>
      {mode === 'school' ? (
        <h3 className="mt-1 text-2xl font-bold tracking-tight">{reveal.answer}</h3>
      ) : (
        <>
          <h3 className="mt-1 text-2xl font-bold tracking-tight">{reveal.artist}</h3>
          {about && <p className="text-sm text-muted">{about}</p>}
          <p className="mt-3 text-[15px]">
            <span className="italic">{reveal.title}</span>
            {reveal.dateDisplay ? `, ${reveal.dateDisplay}` : ''}
          </p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            {reveal.style && (<><dt className="label !text-[10px] pt-0.5">Style</dt><dd>{reveal.style}</dd></>)}
            {reveal.medium && (<><dt className="label !text-[10px] pt-0.5">Medium</dt><dd>{reveal.medium}</dd></>)}
          </dl>
          {reveal.museumUrl && (
            <a
              href={reveal.museumUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-block text-sm font-medium underline decoration-yellow decoration-2 underline-offset-4 hover:bg-yellow-soft"
            >
              See it at the Art Institute of Chicago →
            </a>
          )}
        </>
      )}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
