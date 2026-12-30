'use client';

import { useEffect, useState } from 'react';

interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  gamesPlayed: number;
}

interface LeaderboardData {
  weekStart: string;
  leaderboard: LeaderboardEntry[];
  prizePoolSol?: number;
}

interface Winner {
  weekStart: string;
  userName: string;
  amountSol: number;
  txSignature: string | null;
}

function LeaderboardTable({ entries, loading, emptyText, highlight }: {
  entries: LeaderboardEntry[];
  loading: boolean;
  emptyText: string;
  highlight?: string;
}) {
  if (loading) return <p className="text-muted animate-pulse text-sm py-2">Loading…</p>;
  if (entries.length === 0) return <p className="text-muted text-sm py-2">{emptyText}</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-line">
          <th className="label text-left pb-2 w-8 font-normal">#</th>
          <th className="label text-left pb-2 font-normal">Player</th>
          <th className="label text-right pb-2 font-normal">Pts</th>
          <th className="label text-right pb-2 font-normal">Solved</th>
        </tr>
      </thead>
      <tbody>
        {entries.map(entry => (
          <tr key={entry.userId} className={`border-b border-line/70 last:border-0 ${entry.userId === highlight ? 'bg-yellow-soft' : ''}`}>
            <td className="py-2 font-mono text-muted">{entry.rank}</td>
            <td className="py-2 font-medium truncate max-w-[130px]">{entry.name}</td>
            <td className="py-2 text-right font-bold">{entry.totalPoints}</td>
            <td className="py-2 text-right text-muted">{entry.gamesPlayed}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Leaderboard({ refreshKey, highlight }: { refreshKey?: number; highlight?: string }) {
  const [weeklyData, setWeeklyData] = useState<LeaderboardData | null>(null);
  const [alltimeData, setAlltimeData] = useState<LeaderboardData | null>(null);
  const [winners, setWinners] = useState<Winner[]>([]);
  const [loadingWeekly, setLoadingWeekly] = useState(true);
  const [loadingAlltime, setLoadingAlltime] = useState(true);
  const [tab, setTab] = useState<'week' | 'all'>('week');

  useEffect(() => {
    setLoadingWeekly(true);
    setLoadingAlltime(true);
    fetch('/api/leaderboard')
      .then(r => r.json())
      .then(setWeeklyData)
      .catch(() => {})
      .finally(() => setLoadingWeekly(false));
    fetch('/api/leaderboard?period=alltime')
      .then(r => r.json())
      .then(setAlltimeData)
      .catch(() => {})
      .finally(() => setLoadingAlltime(false));
    fetch('/api/winners')
      .then(r => r.json())
      .then(d => setWinners(d.winners ?? []))
      .catch(() => {});
  }, [refreshKey]);

  const weekEnds = weeklyData
    ? new Date(new Date(weeklyData.weekStart).getTime() + 7 * 24 * 60 * 60 * 1000)
        .toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    : null;
  const prize = weeklyData?.prizePoolSol ?? 0;

  return (
    <div className="space-y-4">
      <section className="card p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold">Leaderboard</h3>
          <div className="flex rounded-full border border-line p-0.5 text-xs" role="tablist">
            {(['week', 'all'] as const).map(t => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`px-2.5 py-1 rounded-full font-medium ${tab === t ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}
              >
                {t === 'week' ? 'This week' : 'All time'}
              </button>
            ))}
          </div>
        </div>
        {tab === 'week' && weekEnds && (
          <p className="label mt-2">Week ends {weekEnds}{prize > 0 ? ` · Prize ${prize.toFixed(5)} SOL` : ''}</p>
        )}
        <div className="mt-3">
          {tab === 'week' ? (
            <LeaderboardTable entries={weeklyData?.leaderboard ?? []} loading={loadingWeekly} emptyText="No scores yet this week. Be the first." highlight={highlight} />
          ) : (
            <LeaderboardTable entries={alltimeData?.leaderboard ?? []} loading={loadingAlltime} emptyText="No scores yet." highlight={highlight} />
          )}
        </div>
      </section>

      {winners.length > 0 && (
        <section className="card p-4">
          <h3 className="font-bold mb-3">Previous winners</h3>
          <table className="w-full text-sm">
            <tbody>
              {winners.map((w) => (
                <tr key={w.weekStart} className="border-b border-line/70 last:border-0">
                  <td className="py-2 label">
                    {new Date(w.weekStart).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </td>
                  <td className="py-2 font-medium">{w.userName}</td>
                  <td className="py-2 text-right font-mono text-xs">{w.amountSol.toFixed(4)} SOL</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
