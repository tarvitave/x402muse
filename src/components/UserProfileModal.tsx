'use client';

import { useState } from 'react';
import { useWalletSession } from '@/lib/useWalletSession';

interface Props {
  walletAddress: string;
  onSave: (name: string) => void;
  onClose: () => void;
}

export default function UserProfileModal({ walletAddress, onSave, onClose }: Props) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { ensureSession } = useWalletSession();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Name is required'); return; }
    setSaving(true);
    try {
      // Prove wallet ownership (one free signature) before saving the profile.
      await ensureSession();
      const res = await fetch(`/api/users/${walletAddress}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim() || undefined }),
      });
      if (!res.ok) throw new Error('Save failed');
      onSave(name.trim());
    } catch {
      setError('Failed to save profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-ink/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="card !shadow-[var(--shadow-modal)] p-6 w-full max-w-sm">
        <p className="label mb-1">Player profile</p>
        <h2 className="text-xl font-bold mb-1">Pick a name for the leaderboard</h2>
        <p className="text-muted text-sm mb-4">You need a name to score points. Your email is optional and only used for game news.</p>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-sm font-medium mb-1">Name <span className="text-red">*</span></label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              className="input"
              placeholder="Your display name"
              maxLength={50}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Email <span className="text-muted font-normal">(optional)</span></label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="input"
              placeholder="your@email.com"
            />
          </div>
          {error && <p className="text-red text-sm">{error}</p>}
          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary flex-1"
            >
              {saving ? 'Saving…' : 'Save profile'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost"
            >
              Not now
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
