import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { SheetRow } from '@/features/billing/api';
import { ReadingRow } from '@/features/billing/components/ReadingRow';

import { renderWithProviders } from '../../testUtils';

const row: SheetRow = {
  flat_id: 'f1',
  flat_number: 'A-1',
  owner_name: 'Ravi',
  digits: 5,
  previous_reading: 92500,
  reading_id: null,
  current_reading: null,
  handling: null,
  new_start_reading: null,
  note: null,
  litres_used: null,
  warning_confirmed: null,
  photo_path: null,
  bill_status: 'none',
};

const type = async (text: string) =>
  fireEvent.changeText(screen.getByLabelText('Current reading A-1'), text);

describe('ReadingRow', () => {
  it('shows the previous reading filled in, padded to the meter digits', async () => {
    await renderWithProviders(
      <ReadingRow row={{ ...row, previous_reading: 1234 }} onSave={jest.fn()} />,
    );
    expect(screen.getByTestId('previous-A-1')).toHaveTextContent('Previous reading: 01234');
    expect(screen.getByText('Not entered')).toBeOnTheScreen();
  });

  it('previews litres used as the admin types', async () => {
    await renderWithProviders(
      <ReadingRow row={{ ...row, previous_reading: 1234 }} onSave={jest.fn()} />,
    );
    await type('2234');
    expect(screen.getByTestId('litres-A-1')).toHaveTextContent('Used: 1,000 litres');
  });

  it('rejects a reading with too many digits or letters without saving', async () => {
    const onSave = jest.fn();
    await renderWithProviders(<ReadingRow row={row} onSave={onSave} />);
    await type('12a');
    await fireEvent.press(screen.getByTestId('save-A-1'));
    expect(
      await screen.findByText('Enter the reading in whole litres (digits only).'),
    ).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves a normal reading', async () => {
    const onSave = jest.fn().mockResolvedValue({ saved: true, litres_used: 1000, warning: null });
    await renderWithProviders(
      <ReadingRow row={{ ...row, previous_reading: 1234 }} onSave={onSave} />,
    );
    await type('2234');
    await fireEvent.press(screen.getByTestId('save-A-1'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      flatId: 'f1',
      current: '2234',
      handling: 'none',
      confirm: false,
    });
  });

  it('asks rolled over or replaced for a lower reading, then saves a rollover', async () => {
    const onSave = jest.fn().mockResolvedValue({ saved: true, litres_used: 15000, warning: null });
    await renderWithProviders(<ReadingRow row={row} onSave={onSave} />);
    await type('07500');
    await fireEvent.press(screen.getByTestId('save-A-1'));
    expect(await screen.findByTestId('choose-rollover')).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/this flat used 15,000 litres/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('choose-rollover'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toMatchObject({ current: '07500', handling: 'rollover' });
  });

  it('shows the warning dialog and saves again with confirmation', async () => {
    const onSave = jest
      .fn()
      .mockResolvedValueOnce({ saved: false, litres_used: 4300, warning: 'high' })
      .mockResolvedValueOnce({ saved: true, litres_used: 4300, warning: 'high' });
    await renderWithProviders(
      <ReadingRow row={{ ...row, previous_reading: 1700 }} onSave={onSave} />,
    );
    await type('6000');
    await fireEvent.press(screen.getByTestId('save-A-1'));
    expect(await screen.findByText(/more than double the usual: 4,300 litres/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('warning-confirm'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onSave.mock.calls[1][0]).toMatchObject({ confirm: true });
  });

  it('shows the server error', async () => {
    const onSave = jest.fn().mockRejectedValue({ message: 'MONTH_CLOSED' });
    await renderWithProviders(
      <ReadingRow row={{ ...row, previous_reading: 100 }} onSave={onSave} />,
    );
    await type('200');
    await fireEvent.press(screen.getByTestId('save-A-1'));
    expect(await screen.findByText("This month is closed and can't be changed.")).toBeOnTheScreen();
  });
});
