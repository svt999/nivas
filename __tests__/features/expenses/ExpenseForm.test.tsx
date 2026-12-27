import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ExpenseForm } from '@/features/expenses/components/ExpenseForm';

import { renderWithProviders } from '../../testUtils';

const mockPick = jest.fn();
jest.mock('@/features/expenses/receipts', () => ({
  pickReceipt: (source: string) => mockPick(source),
}));

const defaults = { category: '', amount: '', date: '2026-12-05', note: '' };
const photo = { uri: 'file:///receipt.jpg', width: 3000, height: 4000 };

beforeEach(() => mockPick.mockReset());

describe('ExpenseForm', () => {
  it('shows the six category chips', async () => {
    await renderWithProviders(
      <ExpenseForm month="2026-12-01" defaults={defaults} onSubmit={jest.fn()} />,
    );
    for (const label of [
      'Common electricity',
      'Watchman salary',
      'Mops',
      'Phenyl',
      'Repairs',
      'Other',
    ]) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
  });

  it('does not submit without a category and amount', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(
      <ExpenseForm month="2026-12-01" defaults={defaults} onSubmit={onSubmit} />,
    );
    await fireEvent.press(screen.getByTestId('save'));
    expect(await screen.findByText('Choose a category.')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('blocks Other without a note', async () => {
    const onSubmit = jest.fn();
    await renderWithProviders(
      <ExpenseForm month="2026-12-01" defaults={defaults} onSubmit={onSubmit} />,
    );
    await fireEvent.press(screen.getByTestId('category-other'));
    await fireEvent.changeText(screen.getByLabelText('Amount'), '500');
    await fireEvent.press(screen.getByTestId('save'));
    expect(await screen.findByText("Add a short note for 'Other'.")).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits the values and the picked photo', async () => {
    mockPick.mockResolvedValue(photo);
    const onSubmit = jest.fn();
    await renderWithProviders(
      <ExpenseForm month="2026-12-01" defaults={defaults} onSubmit={onSubmit} />,
    );
    await fireEvent.press(screen.getByTestId('category-watchman_salary'));
    await fireEvent.changeText(screen.getByLabelText('Amount'), '12000');
    await fireEvent.changeText(screen.getByLabelText('Note'), ' December salary ');
    await fireEvent.press(screen.getByTestId('choose-photo'));
    await waitFor(() => expect(screen.getByTestId('receipt-preview')).toBeOnTheScreen());
    expect(mockPick).toHaveBeenCalledWith('library');

    await fireEvent.press(screen.getByTestId('save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      values: {
        category: 'watchman_salary',
        amount: '12000',
        date: '2026-12-05',
        note: 'December salary',
      },
      photo,
      keptPath: null,
    });
  });

  it('offers Save without photo after an upload failure and submits without it', async () => {
    mockPick.mockResolvedValue(photo);
    const onSubmit = jest.fn();
    await renderWithProviders(
      <ExpenseForm
        month="2026-12-01"
        defaults={{ ...defaults, category: 'mops', amount: '250' }}
        onSubmit={onSubmit}
        uploadFailed
        serverError="The receipt photo couldn't be uploaded. Try again, or save without the photo."
      />,
    );
    expect(screen.queryByTestId('save-without-photo')).toBeNull();
    await fireEvent.press(screen.getByTestId('take-photo'));
    await waitFor(() => expect(screen.getByTestId('save-without-photo')).toBeOnTheScreen());

    await fireEvent.press(screen.getByTestId('save-without-photo'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ photo: null, keptPath: null });
  });

  it('keeps the existing receipt unless it is removed', async () => {
    const onSubmit = jest.fn();
    const existing = { path: 'apt/blk/r1.jpg', url: 'https://example.test/r1.jpg' };
    await renderWithProviders(
      <ExpenseForm
        month="2026-12-01"
        defaults={{ ...defaults, category: 'mops', amount: '250' }}
        existingReceipt={existing}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByTestId('receipt-preview')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ photo: null, keptPath: 'apt/blk/r1.jpg' });

    await fireEvent.press(screen.getByTestId('remove-photo'));
    expect(screen.queryByTestId('receipt-preview')).toBeNull();
    await fireEvent.press(screen.getByTestId('save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1][0]).toMatchObject({ keptPath: null });
  });
});
