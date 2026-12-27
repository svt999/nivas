export type Role = 'owner' | 'admin';

export type Tab = {
  key: string;
  label: string;
  icon: string;
  href: (blockId: string) => string;
  matches: (pathname: string) => boolean;
};

export type TileDef = {
  key: string;
  label: string;
  icon: string;
  href: (blockId: string) => string;
  comingSoon?: boolean;
};

const comingSoon = (title: string) => `/coming-soon?title=${encodeURIComponent(title)}`;
const inBlock = (pathname: string, part: string) =>
  new RegExp(`^/blocks/[^/]+/${part}(/|$)`).test(pathname);

const home: Tab = {
  key: 'home',
  label: 'Home',
  icon: 'home',
  href: () => '/',
  matches: (p) => p === '/' || p === '',
};

const OWNER_TABS: Tab[] = [
  home,
  {
    key: 'bills',
    label: 'Bills',
    icon: 'receipt',
    href: (id) => `/blocks/${id}/billing/bills`,
    matches: (p) => inBlock(p, 'billing'),
  },
  {
    key: 'block',
    label: 'Block',
    icon: 'office-building',
    href: (id) => `/blocks/${id}/block`,
    matches: (p) => inBlock(p, 'block') || inBlock(p, 'tankers'),
  },
  {
    key: 'profile',
    label: 'Profile',
    icon: 'account',
    href: () => '/profile',
    matches: (p) => p === '/profile',
  },
];

const ADMIN_TABS: Tab[] = [
  {
    ...home,
    matches: (p) => home.matches(p) || /^\/blocks\/[^/]+\/(billing|tankers)(\/|$)/.test(p),
  },
  {
    key: 'flats',
    label: 'Flats',
    icon: 'office-building',
    href: (id) => `/blocks/${id}/flats`,
    matches: (p) => inBlock(p, 'flats'),
  },
  {
    key: 'reports',
    label: 'Reports',
    icon: 'chart-line',
    href: () => '/reports',
    matches: (p) => p === '/reports',
  },
  {
    key: 'settings',
    label: 'Settings',
    icon: 'cog',
    href: () => '/settings',
    matches: (p) => p === '/settings' || p === '/apartment/settings' || inBlock(p, 'settings'),
  },
];

const OWNER_TILES: TileDef[] = [
  {
    key: 'pay',
    label: 'Pay',
    icon: 'credit-card',
    href: () => comingSoon('Pay'),
    comingSoon: true,
  },
  { key: 'bills', label: 'Bills', icon: 'receipt', href: (id) => `/blocks/${id}/billing/bills` },
  { key: 'water', label: 'Water', icon: 'water', href: (id) => `/blocks/${id}/tankers` },
  {
    key: 'expenses',
    label: 'Expenses',
    icon: 'chart-bar',
    href: () => comingSoon('Expenses'),
    comingSoon: true,
  },
];

const ADMIN_TILES: TileDef[] = [
  { key: 'readings', label: 'Readings', icon: 'counter', href: (id) => `/blocks/${id}/billing` },
  { key: 'tankers', label: 'Tankers', icon: 'truck', href: (id) => `/blocks/${id}/tankers` },
  {
    key: 'expense',
    label: 'Expense',
    icon: 'cash-minus',
    href: () => comingSoon('Expense'),
    comingSoon: true,
  },
  {
    key: 'verify',
    label: 'Verify',
    icon: 'check-decagram',
    href: () => comingSoon('Verify payments'),
    comingSoon: true,
  },
];

export function tabsFor(role: Role): Tab[] {
  return role === 'admin' ? ADMIN_TABS : OWNER_TABS;
}

export function tilesFor(role: Role): TileDef[] {
  return role === 'admin' ? ADMIN_TILES : OWNER_TILES;
}

/** The tab to highlight for the current path, or null when none applies. */
export function activeTab(role: Role, pathname: string): Tab | null {
  return tabsFor(role).find((t) => t.matches(pathname)) ?? null;
}
