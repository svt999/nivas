import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type TopBarInfo = {
  title?: string;
  greeting?: string;
  /** Already formatted, e.g. "November 2026". */
  month?: string;
};

type Ctx = { info: TopBarInfo; setInfo: (info: TopBarInfo) => void };

const TopBarContext = createContext<Ctx | null>(null);

export function TopBarProvider({ children }: { children: ReactNode }) {
  const [info, setInfo] = useState<TopBarInfo>({});
  const value = useMemo(() => ({ info, setInfo }), [info]);
  return <TopBarContext.Provider value={value}>{children}</TopBarContext.Provider>;
}

/** What the top bar currently shows (used by the shell). */
export function useTopBarInfo(): TopBarInfo {
  return useContext(TopBarContext)?.info ?? {};
}

/** A screen calls this to set the top bar title, greeting and month while it is shown. */
export function useTopBar({ title, greeting, month }: TopBarInfo): void {
  const setInfo = useContext(TopBarContext)?.setInfo;
  useEffect(() => {
    setInfo?.({ title, greeting, month });
    return () => setInfo?.({});
  }, [setInfo, title, greeting, month]);
}
