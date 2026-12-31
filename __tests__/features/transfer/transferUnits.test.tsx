import { fireEvent, screen } from '@testing-library/react-native';

import { TransferBanner } from '@/components/TransferBanner';
import { ViewSwitch } from '@/components/ViewSwitch';
import { NoticeList } from '@/features/notices/components/NoticeList';
import { applyView, canSwitchView, viewChoices, type ScopeOption } from '@/features/scope/api';
import { formatTimeLeft } from '@/features/transfer/timeLeft';

import { renderWithProviders } from '../../testUtils';

const NOW = new Date('2026-12-28T10:00:00Z');
const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();
const H = 3_600_000;
const D = 24 * H;

describe('formatTimeLeft', () => {
  it.each([
    [3 * D + 4 * H + 20 * 60_000, 'Expires in 3 days 4 hours'],
    [D, 'Expires in 1 day'],
    [D + H, 'Expires in 1 day 1 hour'],
    [5 * H + 59 * 60_000, 'Expires in 5 hours'],
    [H, 'Expires in 1 hour'],
    [59 * 60_000, 'Expires in less than 1 hour'],
    [0, 'Expired'],
    [-H, 'Expired'],
  ])('%d ms -> %s', (ms, text) => {
    expect(formatTimeLeft(at(ms), NOW)).toBe(text);
  });
  it('never shows more time than is left (rounds down)', () => {
    expect(formatTimeLeft(at(2 * D - 1), NOW)).toBe('Expires in 1 day 23 hours');
  });
});

const adminOwner: ScopeOption = {
  blockId: 'b1',
  blockName: 'A',
  apartmentId: 'a1',
  apartmentName: 'Green Park',
  apartmentPlan: 'free',
  role: 'block_admin',
  isApartmentAdmin: false,
  isAdmin: true,
  secretary: null,
  ownedFlatIds: ['f1', 'f2'],
  ownedFlatNumbers: ['A-1', 'A-2'],
  rentedFlatIds: [],
  rentedFlatNumbers: [],
};

describe('owner/admin view', () => {
  it('is offered only to admins who own a flat in the block', () => {
    expect(canSwitchView(adminOwner)).toBe(true);
    expect(canSwitchView({ ...adminOwner, ownedFlatIds: [], ownedFlatNumbers: [] })).toBe(false);
    expect(canSwitchView({ ...adminOwner, isAdmin: false, role: 'owner' })).toBe(false);
    expect(canSwitchView(null)).toBe(false);
  });
  it('lists Admin and each flat, or "My flat" for one', () => {
    expect(viewChoices(adminOwner).map((c) => c.label)).toEqual(['Admin', 'A-1', 'A-2']);
    expect(
      viewChoices({ ...adminOwner, ownedFlatIds: ['f1'], ownedFlatNumbers: ['A-1'] }).map(
        (c) => c.label,
      ),
    ).toEqual(['Admin', 'My flat']);
  });
  it('shows the chosen flat as an owner and leaves admin view unchanged', () => {
    expect(applyView(adminOwner, 'admin')).toBe(adminOwner);
    const owner = applyView(adminOwner, 'f2');
    expect(owner.isAdmin).toBe(false);
    expect(owner.role).toBe('owner');
    expect(owner.ownedFlatIds).toEqual(['f2']);
    expect(owner.ownedFlatNumbers).toEqual(['A-2']);
    expect(applyView(adminOwner, 'not-mine')).toBe(adminOwner);
  });

  it('ViewSwitch reports the choice', async () => {
    const onChange = jest.fn();
    await renderWithProviders(
      <ViewSwitch choices={viewChoices(adminOwner)} value="admin" onChange={onChange} />,
    );
    expect(screen.getByText('Admin')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('A-2'));
    expect(onChange).toHaveBeenCalledWith('f2');
  });
});

describe('TransferBanner', () => {
  it('shows the member who it is from, the time left, and confirms Accept', async () => {
    const onAction = jest.fn();
    await renderWithProviders(
      <TransferBanner
        direction="to"
        otherName="Asha Rao"
        scopeName="block A"
        expiresAt={at(3 * D + 4 * H)}
        now={NOW}
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Asha Rao wants to make you admin of block A')).toBeOnTheScreen();
    expect(screen.getByTestId('transfer-time-left')).toHaveTextContent('Expires in 3 days 4 hours');
    expect(screen.getByTestId('transfer-decline')).toBeOnTheScreen();
    expect(screen.queryByTestId('transfer-cancel')).toBeNull();
    await fireEvent.press(screen.getByTestId('transfer-accept'));
    expect(onAction).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('transfer-confirm'));
    expect(onAction).toHaveBeenCalledWith('accept');
  });

  it('shows the admin who it is to, with Cancel only', async () => {
    const onAction = jest.fn();
    await renderWithProviders(
      <TransferBanner
        direction="from"
        otherName="Ravi K"
        scopeName="block A"
        expiresAt={at(30 * 60_000)}
        now={NOW}
        error="This request is no longer waiting for an answer."
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Waiting for Ravi K to accept admin of block A')).toBeOnTheScreen();
    expect(screen.getByText('Expires in less than 1 hour')).toBeOnTheScreen();
    expect(screen.queryByTestId('transfer-accept')).toBeNull();
    expect(screen.getByTestId('transfer-error')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('transfer-cancel'));
    await fireEvent.press(screen.getByTestId('transfer-confirm'));
    expect(onAction).toHaveBeenCalledWith('cancel');
  });
});

describe('NoticeList', () => {
  it('shows notices and dismisses one', async () => {
    const onDismiss = jest.fn();
    await renderWithProviders(
      <NoticeList
        notices={[
          {
            id: 'n1',
            apartment_id: 'a1',
            block_id: 'b1',
            kind: 'new_admin',
            title: 'New admin',
            body: 'Ravi K is now the admin of block A.',
            created_at: '2026-12-28T05:00:00Z',
          },
        ]}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText('Ravi K is now the admin of block A.')).toBeOnTheScreen();
    expect(screen.getByText('28 Dec 2026')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('notice-dismiss-n1'));
    expect(onDismiss).toHaveBeenCalledWith('n1');
  });
});
