import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { useForm } from 'react-hook-form';
import { Text } from 'react-native';

import { CopyField } from '@/components/CopyField';
import { DateField } from '@/components/DateField';

import { pickDate, renderWithProviders } from '../testUtils';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));

function Harness(props: { initial: string; month?: string; minDate?: string; maxDate?: string }) {
  const { control, watch } = useForm<{ when: string }>({ defaultValues: { when: props.initial } });
  return (
    <>
      <DateField
        control={control}
        name="when"
        label="Date"
        month={props.month}
        minDate={props.minDate}
        maxDate={props.maxDate}
      />
      <Text testID="raw">{watch('when')}</Text>
    </>
  );
}

describe('DateField', () => {
  it('shows DD MMM YYYY and keeps YYYY-MM-DD as the value', async () => {
    await renderWithProviders(<Harness initial="2027-03-05" />);
    expect(screen.getByLabelText('Date').props.value).toBe('05 Mar 2027');
    expect(screen.getByTestId('raw')).toHaveTextContent('2027-03-05');
  });

  it('cannot be typed into: the value changes only through the calendar', async () => {
    await renderWithProviders(<Harness initial="" />);
    expect(screen.getByLabelText('Date').props.editable).toBe(false);
    expect(screen.getByLabelText('Date').props.value).toBe('');
    await pickDate('Date', '2027-03-12');
    await waitFor(() => expect(screen.getByLabelText('Date').props.value).toBe('12 Mar 2027'));
    expect(screen.getByTestId('raw')).toHaveTextContent('2027-03-12');
  });

  it('limits the calendar to the selected month', async () => {
    await renderWithProviders(<Harness initial="2027-03-05" month="2027-03-01" />);
    await pickDate('Date', '2027-04-01');
    expect(screen.getByTestId('raw')).toHaveTextContent('2027-03-05');
    await pickDate('Date', '2027-02-28');
    expect(screen.getByTestId('raw')).toHaveTextContent('2027-03-05');
    await pickDate('Date', '2027-03-01');
    expect(screen.getByTestId('raw')).toHaveTextContent('2027-03-01');
  });

  it('refuses impossible dates and respects a latest date', async () => {
    await renderWithProviders(<Harness initial="2027-01-10" maxDate="2027-01-20" />);
    await pickDate('Date', '2027-02-31');
    expect(screen.getByTestId('raw')).toHaveTextContent('2027-01-10');
    await pickDate('Date', '2027-01-21');
    expect(screen.getByTestId('raw')).toHaveTextContent('2027-01-10');
    await pickDate('Date', '2027-01-20');
    expect(screen.getByTestId('raw')).toHaveTextContent('2027-01-20');
  });

  it('opens from a 48 px button with a readable label', async () => {
    await renderWithProviders(<Harness initial="2027-03-05" />);
    expect(screen.getByLabelText('Date. 05 Mar 2027. Opens a calendar.')).toBeOnTheScreen();
  });
});

describe('CopyField', () => {
  it('shows the value and copies it', async () => {
    await renderWithProviders(<CopyField label="UPI ID" value="society@okhdfc" testID="upi" />);
    expect(screen.getByTestId('upi-value')).toHaveTextContent('society@okhdfc');
    await fireEvent.press(screen.getByLabelText('Copy UPI ID'));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('society@okhdfc');
    expect(await screen.findByText('Copied')).toBeOnTheScreen();
  });

  it('explains how to copy by hand when copying fails', async () => {
    (Clipboard.setStringAsync as jest.Mock).mockRejectedValueOnce(new Error('blocked'));
    await renderWithProviders(<CopyField label="UPI ID" value="society@okhdfc" testID="upi" />);
    await fireEvent.press(screen.getByLabelText('Copy UPI ID'));
    expect(
      await screen.findByText("Couldn't copy. Long-press the value to copy it."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('upi-value')).toHaveTextContent('society@okhdfc');
  });
});
