// T039: invite button, status chips, and the owner-replacement warning.
import { fireEvent, screen } from '@testing-library/react-native';

import {
  InvitationChip,
  InviteButton,
  ReplacementWarningDialog,
} from '@/features/invitations/components/InviteButton';
import { isOwnerReplacement, needsReplacementWarning } from '@/features/invitations/rules';

import { renderWithProviders } from '../../testUtils';

const mockMutateAsync = jest.fn();
jest.mock('@/features/invitations/api', () => ({
  useSendInvite: () => ({ mutateAsync: mockMutateAsync, isPending: false }),
}));

describe('InviteButton', () => {
  beforeEach(() => mockMutateAsync.mockReset());

  it('is disabled with a hint when the flat has no email', async () => {
    await renderWithProviders(<InviteButton flatId="f1" email={null} status="not_invited" />);
    expect(screen.getByTestId('invite-button')).toBeDisabled();
    expect(screen.getByTestId('invite-hint')).toHaveTextContent(
      "Add the owner's email address to send an invitation.",
      { exact: false },
    );
  });

  it('says "Invite owner" before the first invitation', async () => {
    await renderWithProviders(
      <InviteButton flatId="f1" email="ravi@example.com" status="not_invited" />,
    );
    expect(screen.getByText('Invite owner')).toBeOnTheScreen();
    expect(screen.getByTestId('invite-button')).toBeEnabled();
  });

  it.each(['invited', 'invite_expired'] as const)(
    'says "Resend invite" when %s',
    async (status) => {
      await renderWithProviders(
        <InviteButton flatId="f1" email="ravi@example.com" status={status} />,
      );
      expect(screen.getByText('Resend invite')).toBeOnTheScreen();
    },
  );

  it('is hidden once the owner has joined', async () => {
    await renderWithProviders(
      <InviteButton flatId="f1" email="ravi@example.com" status="joined" />,
    );
    expect(screen.queryByTestId('invite-button')).toBeNull();
  });

  it('confirms the email it was sent to', async () => {
    mockMutateAsync.mockResolvedValue({ status: 'invited', expiresAt: '2027-01-01T00:00:00Z' });
    await renderWithProviders(
      <InviteButton flatId="f1" email="ravi@example.com" status="not_invited" />,
    );
    await fireEvent.press(screen.getByTestId('invite-button'));
    expect(mockMutateAsync).toHaveBeenCalledWith('f1');
    expect(await screen.findByTestId('invite-message')).toHaveTextContent(
      'Invitation sent to ravi@example.com. It lasts 7 days.',
      { exact: false },
    );
  });

  it('shows a plain-language error from the server', async () => {
    mockMutateAsync.mockRejectedValue({ error: 'TOO_SOON' });
    await renderWithProviders(
      <InviteButton flatId="f1" email="ravi@example.com" status="invited" />,
    );
    await fireEvent.press(screen.getByTestId('invite-button'));
    expect(await screen.findByTestId('invite-message')).toHaveTextContent(
      'An invitation was just sent. Please wait a minute before sending it again.',
      { exact: false },
    );
  });
});

describe('InvitationChip', () => {
  it.each([
    ['not_invited', 'Not invited'],
    ['invited', 'Invited'],
    ['joined', 'Joined'],
    ['invite_expired', 'Invite expired'],
  ] as const)('%s shows "%s"', async (status, text) => {
    await renderWithProviders(<InvitationChip status={status} />);
    expect(screen.getByTestId(`invitation-${status}`)).toHaveTextContent(text);
  });
});

describe('owner replacement warning', () => {
  const before = { email: 'ravi@example.com', mobile: '+919876543210' };

  it('is needed only for a joined flat when the email or mobile changes', () => {
    expect(needsReplacementWarning('joined', before, { ...before, email: 'new@example.com' })).toBe(
      true,
    );
    expect(needsReplacementWarning('joined', before, { ...before, mobile: '9123456789' })).toBe(
      true,
    );
    expect(
      needsReplacementWarning('invited', before, { ...before, email: 'new@example.com' }),
    ).toBe(false);
    expect(needsReplacementWarning('not_invited', before, { ...before, mobile: '' })).toBe(false);
  });

  it('is not needed for a name-only edit or the same contact written differently', () => {
    expect(needsReplacementWarning('joined', before, before)).toBe(false);
    expect(
      needsReplacementWarning('joined', before, {
        email: ' Ravi@Example.com ',
        mobile: '098765 43210',
      }),
    ).toBe(false);
  });

  it('treats clearing a value as a replacement, but not adding a missing one', () => {
    expect(isOwnerReplacement(before, { ...before, email: '' })).toBe(true);
    expect(
      isOwnerReplacement(
        { email: 'a@b.co', mobile: null },
        { email: 'a@b.co', mobile: '9876543210' },
      ),
    ).toBe(false);
  });

  it('dialog explains the consequence and confirms', async () => {
    const onConfirm = jest.fn();
    await renderWithProviders(
      <ReplacementWarningDialog
        visible
        ownerName="Ravi"
        onConfirm={onConfirm}
        onDismiss={jest.fn()}
      />,
    );
    expect(screen.getByText(/Ravi loses access to this flat straight away/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('replacement-confirm'));
    expect(onConfirm).toHaveBeenCalled();
  });
});
