// The rules in three steps, shown on the daily page (and linked as /#how-to-play).
export default function HowToPlay() {
  const steps = [
    { n: '01', title: 'Five paintings a day', body: 'The same five famous paintings for everyone, new at midnight UTC. Name the artist; the surname is enough.' },
    { n: '02', title: 'Every clue costs a point', body: 'Each painting starts at 10 points. A sharper image, a hint or a wrong guess costs 1. You get 5 guesses.' },
    { n: '03', title: 'Top of the week wins', body: "Points add up Monday to Sunday (UTC). The weekly leader wins the prize pool from that week's paid hints." },
  ];
  return (
    <section id="how-to-play" className="card p-5 scroll-mt-24">
      <p className="label">How to play</p>
      <ol className="mt-3 space-y-4">
        {steps.map(s => (
          <li key={s.n} className="flex gap-3">
            <span className="font-mono text-xs mt-1 h-6 w-7 shrink-0 rounded-md bg-yellow text-ink flex items-center justify-center">{s.n}</span>
            <div>
              <p className="font-semibold leading-snug">{s.title}</p>
              <p className="text-sm text-muted mt-0.5">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-muted">
        Want to warm up first? Practice mode has no points and no wallet needed.
      </p>
    </section>
  );
}
