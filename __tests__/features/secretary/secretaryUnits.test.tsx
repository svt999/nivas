import { fireEvent, screen } from '@testing-library/react-native';

import { SecretaryBanner } from '@/components/SecretaryBanner';
import { NoticeList } from '@/features/notices/components/NoticeList';
import {
  applyView,
  buildScopeOptions,
  canDo,
  canSwitchView,
  viewChoices,
  type MembershipRow,
  type MySecretaryRow,
} from '@/features/scope/api';
import { secretarySchema } from '@/features/secretary/schemas';
import { permissionSummary, secretaryTiles } from '@/features/secretary/tiles';
import { lastEditor, uniqueIds } from '@/features/secretary/useEnteredBy';

import { renderWithProviders } from '../../testUtils';

const none = { readings: false, tankers: false, expenses: false, payments: false, bills: false };
const apartments = { name: 'Green Park', plan: 'free' as const };

const memberships: MembershipRow[] = [
  {
    id: 'o1',
    role: 'owner',
    apartment_id: 'a1',
    block_id: 'b1',
    flat_id: 'f1',
    apartments,
    blocks: { name: 'A' },
    flats: { flat_number: 'A-1' },
  },
  {
    id: 's1',
    role: 'secretary',
    apartment_id: 'a1',
    block_id: 'b1',
    flat_id: null,
    apartments,
    blocks: { name: 'A' },
  },
];
const secretaries: MySecretaryRow[] = [
  {
    block_id: 'b1',
    apartment_id: 'a1',
    permissions: { ...none, readings: true, tankers: true },
    ends_on: '2027-03-31',
  },
];

describe('secretaryTiles', () => {
  it('returns only the allowed tiles, in order', () => {
    expect(secretaryTiles({ ...none, readings: true, tankers: true }).map((t) => t.label)).toEqual([
      'Readings',
      'Tankers',
    ]);
    expect(secretaryTiles({ ...none, payments: true, bills: true }).map((t) => t.label)).toEqual([
      'Verify',
      'Bills',
    ]);
  });

  it('shows one tile when readings and bills open the same screen', () => {
    expect(secretaryTiles({ ...none, readings: true, bills: true }).map((t) => t.key)).toEqual([
      'readings',
    ]);
  });

  it('summarises permissions in words', () => {
    expect(permissionSummary({ ...none, readings: true, payments: true })).toBe(
      'Enter meter readings, Verify payments',
    );
  });
});

describe('scope options for a secretary', () => {
  const [option] = buildScopeOptions(memberships, [], secretaries);

  it('never makes the secretary an admin', () => {
    expect(option?.isAdmin).toBe(false);
    expect(option?.role).toBe('owner');
    expect(option?.secretary).toEqual({
      permissions: { ...none, readings: true, tankers: true },
      endsOn: '2027-03-31',
    });
  });

  it('offers "Secretary" and "My flat"', () => {
    expect(canSwitchView(option ?? null)).toBe(true);
    expect(viewChoices(option!)).toEqual([
      { value: 'admin', label: 'Secretary' },
      { value: 'f1', label: 'My flat' },
    ]);
  });

  it('applies the secretary view by default and the owner view for the flat', () => {
    expect(applyView(option!, 'admin').secretaryView).toBe(true);
    const flat = applyView(option!, 'f1');
    expect(flat.secretaryView).toBe(false);
    expect(flat.secretary).toBeNull();
  });

  it('allows only the permitted tasks', () => {
    expect(canDo(option ?? null, 'tankers')).toBe(true);
    expect(canDo(option ?? null, 'expenses')).toBe(false);
    expect(canDo(null, 'readings')).toBe(false);
  });

  it('ignores secretary rows for admins', () => {
    const admin = buildScopeOptions(
      [...memberships, { ...memberships[1]!, id: 'ba', role: 'block_admin' }],
      [],
      secretaries,
    )[0];
    expect(admin?.isAdmin).toBe(true);
    expect(admin?.secretary).toBeNull();
    expect(canDo(admin ?? null, 'bills')).toBe(true);
  });
});

describe('secretarySchema', () => {
  const today = '2026-12-30';
  const base = {
    userId: 'u1',
    readings: true,
    tankers: false,
    expenses: false,
    payments: false,
    bills: false,
    endsOn: '',
  };

  it('accepts no end date, today or later', () => {
    expect(secretarySchema(today, true).safeParse(base).success).toBe(true);
    expect(secretarySchema(today, true).safeParse({ ...base, endsOn: today }).success).toBe(true);
  });

  it('refuses a past end date and no permission', () => {
    const past = secretarySchema(today, true).safeParse({ ...base, endsOn: '2026-12-29' });
    expect(past.success).toBe(false);
    expect(past.error?.issues[0]?.message).toBe('Pick today or a later date.');
    const empty = secretarySchema(today, true).safeParse({ ...base, readings: false });
    expect(empty.error?.issues[0]?.message).toBe('Choose at least one permission.');
  });

  it('needs a member only when appointing', () => {
    expect(secretarySchema(today, true).safeParse({ ...base, userId: '' }).success).toBe(false);
    expect(secretarySchema(today, false).safeParse({ ...base, userId: '' }).success).toBe(true);
  });
});

describe('Entered by helpers', () => {
  it('prefers the last editor', () => {
    expect(lastEditor({ created_by: 'a', updated_by: 'b' })).toBe('b');
    expect(lastEditor({ created_by: 'a', updated_by: null })).toBe('a');
    expect(lastEditor({ entered_by: 'c' })).toBe('c');
    expect(lastEditor({})).toBeNull();
  });

  it('keeps ids unique and sorted', () => {
    expect(uniqueIds(['b', null, 'a', 'b', undefined])).toEqual(['a', 'b']);
  });
});

describe('SecretaryBanner', () => {
  it('shows the end date', async () => {
    await renderWithProviders(<SecretaryBanner endsOn="2027-03-31" />);
    expect(screen.getByTestId('secretary-banner')).toHaveTextContent(
      /Secretary access until 31 Mar 2027/,
    );
  });

  it('shows nothing without an end date', async () => {
    await renderWithProviders(<SecretaryBanner endsOn={null} />);
    expect(screen.queryByTestId('secretary-banner')).toBeNull();
  });
});

describe('NoticeList: Dismiss all', () => {
  const notice = (i: number) => ({
    id: `n${i}`,
    apartment_id: 'a1',
    block_id: 'b1',
    kind: 'secretary_change',
    title: `Change ${i}`,
    body: 'Ravi K added a tanker entry.',
    created_at: '2026-12-30T05:00:00Z',
  });

  it('appears above 3 notices and dismisses them all', async () => {
    const onDismissAll = jest.fn();
    await renderWithProviders(
      <NoticeList
        notices={[1, 2, 3, 4].map(notice)}
        onDismiss={jest.fn()}
        onDismissAll={onDismissAll}
      />,
    );
    await fireEvent.press(screen.getByTestId('notice-dismiss-all'));
    expect(onDismissAll).toHaveBeenCalled();
  });

  it('is hidden with 3 or fewer', async () => {
    await renderWithProviders(
      <NoticeList notices={[1, 2, 3].map(notice)} onDismiss={jest.fn()} onDismissAll={jest.fn()} />,
    );
    expect(screen.queryByTestId('notice-dismiss-all')).toBeNull();
  });
});
