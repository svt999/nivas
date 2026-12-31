// T070: block admin handover action and the extra warning on owner replacement (US6).
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ComponentProps } from 'react';

import { BlockAdminAction } from '@/features/flats/components/BlockAdminAction';
import { ReplacementWarningDialog } from '@/features/invitations/components/InviteButton';

import { renderWithProviders } from '../../testUtils';

jest.mock('@/features/invitations/api', () => ({
  useSendInvite: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));

type Props = ComponentProps<typeof BlockAdminAction>;
const base: Props = {
  canManage: true,
  joined: true,
  isBlockAdmin: false,
  ownerName: 'Sita',
  blockName: 'A',
  currentAdminName: 'Ravi',
  onConfirm: jest.fn(),
};

describe('BlockAdminAction', () => {
  it('is offered to admins on a joined flat whose owner is not already admin', async () => {
    await renderWithProviders(<BlockAdminAction {...base} />);
    expect(screen.getByTestId('make-block-admin')).toBeOnTheScreen();
  });

  it.each([
    ['owners', { canManage: false }],
    ['flats whose owner has not joined', { joined: false }],
    ["the current admin's flat", { isBlockAdmin: true }],
  ])('is hidden for %s', async (_label, over) => {
    await renderWithProviders(<BlockAdminAction {...base} {...over} />);
    expect(screen.queryByTestId('make-block-admin')).toBeNull();
  });

  it('names both people before handing over, then confirms', async () => {
    const onConfirm = jest.fn().mockResolvedValue(undefined);
    await renderWithProviders(<BlockAdminAction {...base} onConfirm={onConfirm} />);
    await fireEvent.press(screen.getByTestId('make-block-admin'));
    expect(screen.getByTestId('block-admin-confirm-text')).toHaveTextContent(
      'Ravi will stop being the block admin of block A and keeps only owner access. Sita becomes the block admin.',
    );
    await fireEvent.press(screen.getByTestId('confirm-block-admin'));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId('block-admin-message')).toHaveTextContent(
      'Sita is now the block admin of block A.',
      { exact: false },
    );
  });

  it('works when the block has no admin right now', async () => {
    await renderWithProviders(<BlockAdminAction {...base} currentAdminName={null} />);
    await fireEvent.press(screen.getByTestId('make-block-admin'));
    expect(screen.getByTestId('block-admin-confirm-text')).toHaveTextContent(
      'Sita becomes the block admin of block A.',
    );
  });

  it('shows the server refusal in plain language', async () => {
    const onConfirm = jest.fn().mockRejectedValue({ code: 'P0001', message: 'NOT_A_JOINED_OWNER' });
    await renderWithProviders(<BlockAdminAction {...base} onConfirm={onConfirm} />);
    await fireEvent.press(screen.getByTestId('make-block-admin'));
    await fireEvent.press(screen.getByTestId('confirm-block-admin'));
    expect(await screen.findByTestId('block-admin-message')).toHaveTextContent(
      'Only an owner of this block who has joined the app can become block admin.',
      { exact: false },
    );
  });
});

describe('owner replacement warning for the block admin', () => {
  it('adds the admin-role warning when the owner is the block admin', async () => {
    await renderWithProviders(
      <ReplacementWarningDialog
        visible
        ownerName="Ravi"
        ownerIsBlockAdmin
        onConfirm={jest.fn()}
        onDismiss={jest.fn()}
      />,
    );
    expect(screen.getByTestId('replacement-admin-warning')).toHaveTextContent(
      /Ravi is the block admin and will lose the admin role too/,
    );
  });

  it('leaves it out for ordinary owners', async () => {
    await renderWithProviders(
      <ReplacementWarningDialog
        visible
        ownerName="Sita"
        onConfirm={jest.fn()}
        onDismiss={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('replacement-admin-warning')).toBeNull();
  });
});
