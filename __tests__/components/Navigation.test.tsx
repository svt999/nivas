import { act, fireEvent, screen } from '@testing-library/react-native';
import { Keyboard } from 'react-native';

import { AppTopBar } from '@/components/AppTopBar';
import { BottomNav } from '@/components/BottomNav';
import { describeScope } from '@/components/ScopeSwitcher';
import { buildScopeOptions } from '@/features/scope/api';
import { activeTab, tabsFor, tilesFor } from '@/components/navigation';

import { renderWithProviders } from '../testUtils';

describe('navigation sets', () => {
  it('gives owners exactly Home, Bills, Block, Profile', () => {
    expect(tabsFor('owner').map((t) => t.label)).toEqual(['Home', 'Bills', 'Block', 'Profile']);
  });

  it('gives admins exactly Home, Flats, Reports, Settings', () => {
    expect(tabsFor('admin').map((t) => t.label)).toEqual(['Home', 'Flats', 'Reports', 'Settings']);
  });

  it('gives each role four tiles', () => {
    expect(tilesFor('owner').map((t) => t.label)).toEqual(['Pay', 'Bills', 'Water', 'Expenses']);
    expect(tilesFor('admin').map((t) => t.label)).toEqual([
      'Readings',
      'Tankers',
      'Expense',
      'Verify',
    ]);
  });

  it('opens the pay and verify screens from their tiles', () => {
    const pay = tilesFor('owner').find((t) => t.key === 'pay');
    const verify = tilesFor('admin').find((t) => t.key === 'verify');
    expect(pay?.comingSoon).toBeFalsy();
    expect(pay?.href('b1')).toBe('/blocks/b1/pay');
    expect(verify?.href('b1')).toBe('/blocks/b1/payments');
  });

  it('opens the expenses screen from both expense tiles', () => {
    expect(
      tilesFor('owner')
        .find((t) => t.key === 'expenses')
        ?.href('b1'),
    ).toBe('/blocks/b1/expenses');
    expect(
      tilesFor('admin')
        .find((t) => t.key === 'expense')
        ?.href('b1'),
    ).toBe('/blocks/b1/expenses');
  });

  it.each([
    ['owner', '/', 'home'],
    ['owner', '/blocks/b1/billing/bills', 'bills'],
    ['owner', '/blocks/b1/block', 'block'],
    ['owner', '/blocks/b1/tankers', 'block'],
    ['owner', '/blocks/b1/expenses', 'block'],
    ['owner', '/blocks/b1/amc/m1', 'block'],
    ['owner', '/profile', 'profile'],
    ['owner', '/blocks/b1/pay/report', 'home'],
    ['admin', '/blocks/b1/payments', 'home'],
    ['admin', '/blocks/b1/payment-details', 'settings'],
    ['admin', '/', 'home'],
    ['admin', '/blocks/b1/billing', 'home'],
    ['admin', '/blocks/b1/tankers/new', 'home'],
    ['admin', '/blocks/b1/expenses/new', 'home'],
    ['admin', '/blocks/b1/amc', 'home'],
    ['admin', '/blocks/b1/flats', 'flats'],
    ['admin', '/blocks/b1/flats/f1', 'flats'],
    ['admin', '/reports', 'reports'],
    ['admin', '/settings', 'settings'],
    ['admin', '/apartment/settings', 'settings'],
    ['admin', '/blocks/b1/settings', 'settings'],
  ] as const)('highlights the right tab: %s %s -> %s', (role, path, key) => {
    expect(activeTab(role, path)?.key).toBe(key);
  });

  it('highlights nothing for an unknown path', () => {
    expect(activeTab('owner', '/somewhere-else')).toBeNull();
  });
});

describe('BottomNav', () => {
  it('shows the owner tabs, highlights the current one and navigates on tap', async () => {
    const onNavigate = jest.fn();
    await renderWithProviders(
      <BottomNav
        role="owner"
        blockId="b1"
        pathname="/blocks/b1/billing/bills"
        onNavigate={onNavigate}
      />,
    );
    for (const label of ['Home', 'Bills', 'Block', 'Profile']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    expect(screen.getByTestId('tab-bills').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('tab-home').props.accessibilityState.selected).toBe(false);

    await fireEvent.press(screen.getByTestId('tab-block'));
    expect(onNavigate).toHaveBeenCalledWith('/blocks/b1/block');
  });

  it('shows the admin tabs', async () => {
    await renderWithProviders(
      <BottomNav role="admin" blockId="b1" pathname="/" onNavigate={jest.fn()} />,
    );
    for (const label of ['Home', 'Flats', 'Reports', 'Settings']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
  });

  it('hides while the keyboard is open', async () => {
    const handlers: Record<string, () => void> = {};
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((
      event: string,
      callback: () => void,
    ) => {
      handlers[event] = callback;
      return { remove: jest.fn() };
    }) as never);
    await renderWithProviders(
      <BottomNav role="owner" blockId="b1" pathname="/" onNavigate={jest.fn()} />,
    );
    expect(screen.getByTestId('bottom-nav')).toBeOnTheScreen();
    await act(async () => {
      handlers.keyboardDidShow?.();
    });
    expect(screen.queryByTestId('bottom-nav')).toBeNull();
    await act(async () => {
      handlers.keyboardDidHide?.();
    });
    expect(screen.getByTestId('bottom-nav')).toBeOnTheScreen();
    spy.mockRestore();
  });
});

describe('AppTopBar', () => {
  it('shows apartment, block, flat and month with the title', async () => {
    await renderWithProviders(
      <AppTopBar
        apartment="Green Meadows"
        block="Block A"
        flat="A-101"
        month="November 2026"
        title="Your bill"
      />,
    );
    expect(screen.getByTestId('top-bar-context')).toHaveTextContent(
      'Green Meadows · Block A · A-101 · November 2026',
    );
    expect(screen.getByTestId('top-bar-title')).toHaveTextContent('Your bill');
  });

  it('prefers the greeting over the title', async () => {
    await renderWithProviders(<AppTopBar title="Home" greeting="Namaste, Sai" />);
    expect(screen.getByTestId('top-bar-title')).toHaveTextContent('Namaste, Sai');
  });

  it('shows back and switch buttons only when given', async () => {
    const onBack = jest.fn();
    const onSwitch = jest.fn();
    await renderWithProviders(<AppTopBar title="X" onBack={onBack} onSwitchScope={onSwitch} />);
    await fireEvent.press(screen.getByLabelText('Back'));
    await fireEvent.press(screen.getByLabelText('Switch block or flat'));
    expect(onBack).toHaveBeenCalled();
    expect(onSwitch).toHaveBeenCalled();
  });

  it('has no back or switch button by default', async () => {
    await renderWithProviders(<AppTopBar title="X" />);
    expect(screen.queryByLabelText('Back')).toBeNull();
    expect(screen.queryByLabelText('Switch block or flat')).toBeNull();
  });
});

describe('a tenant (feature 017)', () => {
  const membership = (role: 'tenant' | 'owner', flat: string) => ({
    id: `m-${flat}`,
    role,
    apartment_id: 'a1',
    block_id: 'b1',
    flat_id: flat,
    apartments: { name: 'Green Park', plan: 'free' as const },
    blocks: { name: 'A' },
    flats: { flat_number: flat },
  });

  it('gets the owner tabs and tiles, and is described as a tenant', () => {
    const [option] = buildScopeOptions([membership('tenant', 'A-101')], []);
    expect(option?.isAdmin).toBe(false);
    expect(describeScope(option!)).toBe('Tenant of A-101');
    const role = option!.isAdmin ? 'admin' : 'owner';
    expect(tabsFor(role).map((t) => t.label)).toEqual(['Home', 'Bills', 'Block', 'Profile']);
    expect(tilesFor(role).map((t) => t.label)).toEqual(['Pay', 'Bills', 'Water', 'Expenses']);
  });

  it('is described with both roles when they also own a flat in the block', () => {
    const [option] = buildScopeOptions(
      [membership('owner', 'A-102'), membership('tenant', 'A-101')],
      [],
    );
    expect(describeScope(option!)).toBe('Owner of A-102 · tenant of A-101');
  });
});
