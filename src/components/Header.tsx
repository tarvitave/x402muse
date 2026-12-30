'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletReadyState } from '@solana/wallet-adapter-base';
import { MuseWalletName } from '@/lib/wallet/MuseWalletAdapter';
import { useWalletUIStore } from '@/lib/wallet/walletStore';
import UserProfileModal from './UserProfileModal';
import { usePlayerStore } from '@/lib/playerStore';

export function MuseLogo({ size = 34 }: { size?: number }) {
  // Same construction as the KeelSpec mark: ink tile, yellow stroke, white and green dots.
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="1.6" y="1.6" width="36.8" height="36.8" rx="9" fill="#191919" />
      <rect x="9" y="10" width="22" height="20" rx="2.5" fill="none" stroke="#fbcc00" strokeWidth="3.4" />
      <path d="M12.5 26.5 L18 20.5 L21.5 24 L24.5 21 L28 26.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="25" cy="15.5" r="2.4" fill="#00b67a" />
    </svg>
  );
}

const NAV = [
  { href: '/', label: 'Daily five', match: (p: string) => p === '/' },
  { href: '/painters', label: 'Practice: artists', match: (p: string) => p === '/painters' },
  { href: '/school', label: 'Practice: schools', match: (p: string) => p === '/school' },
];

export default function Header() {
  const { wallets, wallet, connected, connecting, publicKey, disconnect, select, connect } = useWallet();
  const openModal = useWalletUIStore((s) => s.openModal);
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const dropdownOpen = usePlayerStore((s) => s.walletMenuOpen);
  const setDropdownOpen = usePlayerStore((s) => s.setWalletMenuOpen);
  const [pendingConnect, setPendingConnect] = useState(false);
  const userName = usePlayerStore((s) => s.playerName);
  const setUserName = usePlayerStore((s) => s.setPlayerName);
  const showProfileModal = usePlayerStore((s) => s.profileOpen);
  const openProfile = usePlayerStore((s) => s.openProfile);
  const closeProfile = usePlayerStore((s) => s.closeProfile);
  const profileSaved = usePlayerStore((s) => s.profileSaved);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  const isMuseWallet = wallet?.adapter?.name === MuseWalletName;

  // Check user profile when wallet connects
  useEffect(() => {
    if (!connected || !publicKey) {
      setUserName(null);
      return;
    }
    const address = publicKey.toBase58();
    fetch(`/api/users/${address}`)
      .then(res => {
        if (res.status === 404) {
          openProfile();
        } else if (res.ok) {
          return res.json().then((u: { name: string }) => setUserName(u.name));
        }
      })
      .catch(() => {});
  }, [connected, publicKey]);

  // Auto-connect once wallet is selected and ready
  useEffect(() => {
    if (pendingConnect && wallet && !connected && !connecting) {
      setPendingConnect(false);
      connect().catch(() => {});
    }
  }, [pendingConnect, wallet, connected, connecting, connect]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-cancel connecting after 30 seconds
  useEffect(() => {
    if (!connecting) return;
    const timeout = setTimeout(() => {
      localStorage.removeItem('walletName');
      disconnect();
      window.location.reload();
    }, 30_000);
    return () => clearTimeout(timeout);
  }, [connecting, disconnect]);

  function handleSelect(walletName: string) {
    setDropdownOpen(false);
    select(walletName as Parameters<typeof select>[0]);
    setPendingConnect(true);
  }

  function handleDisconnect() {
    setDropdownOpen(false);
    setUserName(null);
    localStorage.removeItem('walletName');
    disconnect();
  }

  const availableWallets = wallets.filter(
    (w) =>
      w.readyState === WalletReadyState.Installed ||
      w.readyState === WalletReadyState.Loadable ||
      w.adapter.name === MuseWalletName
  );

  const shortAddress = publicKey
    ? `${publicKey.toBase58().slice(0, 4)}...${publicKey.toBase58().slice(-4)}`
    : '';

  const logo = (
    <Link href="/" className="flex items-center gap-2.5 shrink-0" aria-label="Muse x402 home">
      <MuseLogo />
      <span className="leading-tight">
        <span className="block text-[17px] font-bold tracking-tight">Muse x402</span>
        <span className="block label !text-[10px]">Art trivia · x402 demo</span>
      </span>
    </Link>
  );

  const navLinks = (
    <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Main">
      {NAV.map((n) => {
        const active = n.match(pathname);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? 'page' : undefined}
            className={`whitespace-nowrap px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              active ? 'bg-ink text-paper' : 'text-ink/75 hover:bg-cream hover:text-ink'
            }`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );

  if (!mounted) return (
    <header className="sticky top-0 z-40 bg-paper/90 backdrop-blur border-b border-line"><div className="max-w-6xl mx-auto flex items-center px-4 h-16">
      {logo}
    </div></header>
  );

  return (
    <>
    <header className="sticky top-0 z-40 bg-paper/90 backdrop-blur border-b border-line"><div className="max-w-6xl mx-auto flex flex-wrap md:flex-nowrap items-center gap-x-4 gap-y-2 px-4 py-3">
      {logo}
      <div className="order-3 md:order-none w-full md:w-auto md:flex-1 flex md:justify-center">
        {navLinks}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {connecting && (
          <button
            onClick={() => { localStorage.removeItem('walletName'); disconnect(); window.location.reload(); }}
            className="btn btn-ghost !py-2 !px-3 text-sm"
          >
            Cancel
          </button>
        )}

        {connected && isMuseWallet && (
          <button
            onClick={() => openModal('dashboard')}
            className="btn btn-ghost !py-2 !px-3 text-sm"
          >
            Manage
          </button>
        )}

        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="btn btn-primary !py-2 !px-4 text-sm"
          >
            {connected ? (
              <>
                {wallet?.adapter?.icon && (
                  <img src={wallet.adapter.icon} alt="" className="w-5 h-5 rounded" />
                )}
                {userName ?? shortAddress}
              </>
            ) : connecting ? (
              'Connecting...'
            ) : (
              'Connect wallet'
            )}
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {dropdownOpen && (
            <div className="absolute right-0 mt-2 w-64 card !shadow-[var(--shadow-modal)] z-50 overflow-hidden">
              {connected ? (
                <>
                  <div className="px-4 py-3 border-b border-line bg-cream">
                    <p className="label">Connected with {wallet?.adapter?.name}</p>
                    <p className="text-sm font-mono mt-1">{shortAddress}</p>
                    {userName && <p className="text-sm font-semibold mt-1">{userName}</p>}
                  </div>
                  <button
                    onClick={() => { setDropdownOpen(false); openProfile(); }}
                    className="w-full text-left px-4 py-3 text-sm hover:bg-cream"
                  >
                    Edit Profile
                  </button>
                  <button
                    onClick={handleDisconnect}
                    className="w-full text-left px-4 py-3 text-sm text-red hover:bg-red-soft"
                  >
                    Disconnect
                  </button>
                </>
              ) : (
                <>
                  <div className="px-4 py-2 border-b border-line bg-cream">
                    <p className="label">Choose a wallet</p>
                  </div>
                  {availableWallets.map((w) => (
                    <button
                      key={w.adapter.name}
                      onClick={() => handleSelect(w.adapter.name)}
                      className="w-full text-left px-4 py-3 text-sm hover:bg-cream flex items-center gap-3"
                    >
                      <img src={w.adapter.icon} alt="" className="w-6 h-6 rounded" />
                      <span>{w.adapter.name}</span>
                    </button>
                  ))}
                  {availableWallets.length === 0 && (
                    <p className="px-4 py-3 text-sm text-muted">No wallets found</p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

    </div></header>
      {/* Outside the header: its backdrop blur would otherwise trap the fixed-position pop-up. */}
      {showProfileModal && publicKey && (
        <UserProfileModal
          walletAddress={publicKey.toBase58()}
          onSave={(name) => profileSaved(name)}
          onClose={closeProfile}
        />
      )}
    </>
  );
}
