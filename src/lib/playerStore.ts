import { create } from 'zustand';

// Player UI state shared by the header and the game: the wallet menu, the profile
// pop-up, and the player's name once known.
interface PlayerUIState {
  walletMenuOpen: boolean;
  profileOpen: boolean;
  playerName: string | null;
  /** Bumped when the profile is saved, so screens can reload. */
  profileVersion: number;
  setWalletMenuOpen: (open: boolean) => void;
  openProfile: () => void;
  closeProfile: () => void;
  setPlayerName: (name: string | null) => void;
  profileSaved: (name: string) => void;
}

export const usePlayerStore = create<PlayerUIState>((set) => ({
  walletMenuOpen: false,
  profileOpen: false,
  playerName: null,
  profileVersion: 0,
  setWalletMenuOpen: (open) => set({ walletMenuOpen: open }),
  openProfile: () => set({ profileOpen: true }),
  closeProfile: () => set({ profileOpen: false }),
  setPlayerName: (name) => set({ playerName: name }),
  profileSaved: (name) => set((s) => ({ playerName: name, profileOpen: false, profileVersion: s.profileVersion + 1 })),
}));
