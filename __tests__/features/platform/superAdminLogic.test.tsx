import { fireEvent, screen } from '@testing-library/react-native';

import { ActingBanner } from '@/components/ActingBanner';
import { screenName } from '@/features/platform/acting';
import { describeAction, describeChanges, formatAuditTime } from '@/features/platform/auditFormat';
import { localMobile } from '@/features/platform/components/UserDialogs';
import { addUserSchema, auditFilterSchema, userEditSchema } from '@/features/platform/schemas';

import { renderWithProviders } from '../../testUtils';

describe('ActingBanner', () => {
  it('shows the apartment and exits', async () => {
    const onExit = jest.fn();
    await renderWithProviders(<ActingBanner apartmentName="Green Park" onExit={onExit} />);
    expect(screen.getByText('Acting as platform admin')).toBeOnTheScreen();
    expect(screen.getByText('Green Park')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('acting-exit'));
    expect(onExit).toHaveBeenCalled();
  });

  it('marks a suspended apartment as view only', async () => {
    await renderWithProviders(
      <ActingBanner apartmentName="Hill View" readOnly onExit={jest.fn()} />,
    );
    expect(screen.getByText(/Suspended, view only/)).toBeOnTheScreen();
  });
});

describe('screenName (matches the database rule ^[a-z][a-z0-9_]*$, up to 48)', () => {
  it.each([
    ['/', 'home'],
    ['/blocks/0b9c8f1e-2a3b-4c5d-8e6f-7a8b9c0d1e2f/tanker/new', 'tanker_new'],
    ['/blocks/0b9c8f1e-2a3b-4c5d-8e6f-7a8b9c0d1e2f/payment-details', 'payment_details'],
    ['/2026/report', 'report'],
  ])('%s -> %s', (path, name) => {
    expect(screenName(path)).toBe(name);
    expect(name).toMatch(/^[a-z][a-z0-9_]*$/);
  });
  it('is at most 48 characters', () => {
    expect(screenName(`/${'a'.repeat(80)}`).length).toBeLessThanOrEqual(48);
  });
});

describe('audit formatting', () => {
  it('shows India time', () => {
    expect(formatAuditTime('2026-12-31T18:30:00Z')).toBe('01 Jan 2027, 00:00');
  });
  it('describes actions in plain language', () => {
    expect(describeAction('admin.reassigned')).toBe('Reassigned the admin');
    expect(describeAction('view.tanker_new')).toBe('Viewed tanker new');
    expect(describeAction('tanker_deliveries.insert')).toBe('Added tanker deliveries');
    expect(describeAction('odd')).toBe('odd');
  });
  it('lists old and new values', () => {
    expect(describeChanges({ status: 'active' }, { status: 'suspended', plan: 'paid' })).toEqual([
      'status: active → suspended',
      'plan: paid',
    ]);
    expect(describeChanges({ role: 'owner' }, null)).toEqual(['role: owner → removed']);
    expect(describeChanges(null, null)).toEqual([]);
  });
});

describe('super admin schemas (same rules as migration 0050)', () => {
  it('validates name and Rule B mobile', () => {
    const ok = { name: ' Ravi ', mobile: '', email: 'a@b.co' };
    expect(userEditSchema.safeParse(ok).success).toBe(true);
    expect(userEditSchema.safeParse({ ...ok, name: '  ' }).success).toBe(false);
    expect(userEditSchema.safeParse({ ...ok, name: 'n'.repeat(101) }).success).toBe(false);
    expect(userEditSchema.safeParse({ ...ok, mobile: '9876543210' }).success).toBe(true);
    expect(userEditSchema.safeParse({ ...ok, mobile: '5876543210' }).success).toBe(false);
    expect(userEditSchema.safeParse({ ...ok, mobile: '987654321' }).success).toBe(false);
    expect(userEditSchema.safeParse({ ...ok, email: 'bad' }).success).toBe(false);
  });
  it('needs a flat for owners and a block for block admins', () => {
    const base = { email: 'a@b.co', blockId: '', flatId: '' };
    expect(addUserSchema.safeParse({ ...base, role: 'owner' }).success).toBe(false);
    expect(addUserSchema.safeParse({ ...base, role: 'owner', flatId: 'f' }).success).toBe(true);
    expect(addUserSchema.safeParse({ ...base, role: 'block_admin' }).success).toBe(false);
    expect(addUserSchema.safeParse({ ...base, role: 'apartment_admin' }).success).toBe(true);
    expect(addUserSchema.safeParse({ ...base, role: 'secretary' }).success).toBe(false);
  });
  it('refuses an end date before the start date', () => {
    expect(
      auditFilterSchema.safeParse({ apartmentId: '', from: '2026-12-02', to: '2026-12-01' })
        .success,
    ).toBe(false);
    expect(
      auditFilterSchema.safeParse({ apartmentId: '', from: '2026-12-01', to: '' }).success,
    ).toBe(true);
  });
  it('shows a stored +91 mobile as 10 digits', () => {
    expect(localMobile('+919876543210')).toBe('9876543210');
    expect(localMobile(null)).toBe('');
  });
});
