import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { useAuth } from '@/features/auth/AuthProvider';

import { describeLostAccess, useMyScopeOptions, type ScopeOption } from './api';

const STORAGE_KEY = 'nivas.selectedBlockId';

type ScopeState = {
  options: ScopeOption[];
  current: ScopeOption | null;
  loading: boolean;
  error: unknown;
  setBlock: (blockId: string) => void;
  refresh: () => Promise<unknown>;
  /** Plain-language message after the user lost a role, until dismissed. */
  notice: string | null;
  clearNotice: () => void;
};

const ScopeContext = createContext<ScopeState | null>(null);

/** Holds the selected apartment/block (persisted) for every screen inside the signed-in area. */
export function ScopeProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const query = useMyScopeOptions(userId);
  const [selected, setSelected] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => setSelected(value))
      .finally(() => setRestored(true));
  }, []);

  const setBlock = useCallback((blockId: string) => {
    setSelected(blockId);
    void AsyncStorage.setItem(STORAGE_KEY, blockId);
  }, []);

  const options = useMemo(() => query.data ?? [], [query.data]);

  // When memberships are refreshed and a role was lost (handover, owner replacement), screens
  // switch by themselves because they read `isAdmin`; this notice tells the user why (T076).
  const [previous, setPrevious] = useState(options);
  const [notice, setNotice] = useState<string | null>(null);
  if (previous !== options) {
    setPrevious(options);
    const lost = query.data ? describeLostAccess(previous, options) : null;
    if (lost) setNotice(lost);
  }
  const clearNotice = useCallback(() => setNotice(null), []);
  const current = useMemo(
    () => options.find((o) => o.blockId === selected) ?? options[0] ?? null,
    [options, selected],
  );

  const value = useMemo<ScopeState>(
    () => ({
      options,
      current,
      loading: !restored || query.isPending,
      error: query.error,
      setBlock,
      refresh: query.refetch,
      notice,
      clearNotice,
    }),
    [
      options,
      current,
      restored,
      query.isPending,
      query.error,
      setBlock,
      query.refetch,
      notice,
      clearNotice,
    ],
  );

  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

export function useScope(): ScopeState {
  const ctx = useContext(ScopeContext);
  if (!ctx) throw new Error('useScope must be used inside <ScopeProvider>');
  return ctx;
}

/** The user's access to a specific block (from the URL), or null if they have none. */
export function useBlockAccess(blockId: string | undefined): ScopeOption | null {
  const { options } = useScope();
  return options.find((o) => o.blockId === blockId) ?? null;
}
