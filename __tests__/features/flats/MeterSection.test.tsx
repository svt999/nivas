// T064: meter section (US5).
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { MeterSection } from '@/features/flats/components/MeterSection';

import { renderWithProviders } from '../../testUtils';

describe('MeterSection', () => {
  it('shows the reading padded to the meter digits and lets admins edit it while unlocked', async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderWithProviders(
      <MeterSection digits={5} startingReading={1234} locked={false} onSave={onSave} />,
    );
    expect(screen.getByLabelText('Starting reading (litres)').props.value).toBe('01234');
    expect(screen.getByText('Up to 99999 for a 5-digit meter.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Meter digits'), '6');
    await fireEvent.changeText(screen.getByLabelText('Starting reading (litres)'), '123456');
    expect(screen.getByText('Up to 999999 for a 6-digit meter.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('save-meter'));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ meterDigits: '6', startingReading: '123456' }),
    );
    expect(await screen.findByTestId('meter-message')).toHaveTextContent('Meter saved.', {
      exact: false,
    });
  });

  it('refuses a reading too large for the digits', async () => {
    const onSave = jest.fn();
    await renderWithProviders(
      <MeterSection digits={5} startingReading={0} locked={false} onSave={onSave} />,
    );
    await fireEvent.changeText(screen.getByLabelText('Starting reading (litres)'), '123456');
    await fireEvent.press(screen.getByTestId('save-meter'));
    expect(await screen.findByText('A 5-digit meter reads at most 99999.')).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('is read-only with the replacement explanation once locked', async () => {
    await renderWithProviders(
      <MeterSection digits={5} startingReading={42} locked onSave={jest.fn()} />,
    );
    expect(screen.getByTestId('meter-summary')).toHaveTextContent(
      '5-digit meter, starting reading 00042 litres',
    );
    expect(screen.getByText(/Record a meter replacement instead\./)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Meter digits')).toBeNull();
    expect(screen.queryByTestId('save-meter')).toBeNull();
  });

  it('shows the server refusal when the meter was locked meanwhile', async () => {
    const onSave = jest.fn().mockRejectedValue({ code: 'P0001', message: 'METER_LOCKED' });
    await renderWithProviders(
      <MeterSection digits={5} startingReading={0} locked={false} onSave={onSave} />,
    );
    await fireEvent.changeText(screen.getByLabelText('Starting reading (litres)'), '5');
    await fireEvent.press(screen.getByTestId('save-meter'));
    expect(await screen.findByTestId('meter-message')).toHaveTextContent(
      'This meter already has readings. Record a meter replacement instead.',
      { exact: false },
    );
  });
});
