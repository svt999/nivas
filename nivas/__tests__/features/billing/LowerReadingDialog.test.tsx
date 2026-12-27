import { fireEvent, screen } from '@testing-library/react-native';

import { LowerReadingDialog } from '@/features/billing/components/LowerReadingDialog';
import { WarningDialog } from '@/features/billing/components/WarningDialog';

import { renderWithProviders } from '../../testUtils';

describe('LowerReadingDialog', () => {
  const base = { visible: true, previous: 92500, current: 7500, digits: 5 };

  it('shows the litres a rollover would give and calls onRolledOver', async () => {
    const onRolledOver = jest.fn();
    await renderWithProviders(
      <LowerReadingDialog
        {...base}
        onRolledOver={onRolledOver}
        onReplaced={jest.fn()}
        onDismiss={jest.fn()}
      />,
    );
    expect(screen.getByText(/this flat used 15,000 litres/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('choose-rollover'));
    expect(onRolledOver).toHaveBeenCalledTimes(1);
  });

  it('needs a new starting reading and a note for a replacement', async () => {
    const onReplaced = jest.fn();
    await renderWithProviders(
      <LowerReadingDialog
        {...base}
        onRolledOver={jest.fn()}
        onReplaced={onReplaced}
        onDismiss={jest.fn()}
      />,
    );
    await fireEvent.press(screen.getByTestId('choose-replaced'));
    await fireEvent.press(screen.getByTestId('replaced-save'));
    expect(await screen.findByTestId('lower-error')).toBeOnTheScreen();
    expect(onReplaced).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('New meter starting reading'), '00100');
    await fireEvent.changeText(screen.getByLabelText('Replacement note'), 'New meter fitted');
    await fireEvent.press(screen.getByTestId('replaced-save'));
    expect(onReplaced).toHaveBeenCalledWith({ newStart: '00100', note: 'New meter fitted' });
  });

  it('can be cancelled without choosing', async () => {
    const onDismiss = jest.fn();
    await renderWithProviders(
      <LowerReadingDialog
        {...base}
        onRolledOver={jest.fn()}
        onReplaced={jest.fn()}
        onDismiss={onDismiss}
      />,
    );
    await fireEvent.press(screen.getByTestId('lower-cancel'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('WarningDialog', () => {
  it('explains a high reading and offers Confirm and Change', async () => {
    const onConfirm = jest.fn();
    const onChange = jest.fn();
    await renderWithProviders(
      <WarningDialog
        visible
        warning="high"
        litres={4300}
        onConfirm={onConfirm}
        onChange={onChange}
      />,
    );
    expect(screen.getByText(/more than double the usual: 4,300 litres/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('warning-confirm'));
    await fireEvent.press(screen.getByTestId('warning-change'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('explains a near-zero reading', async () => {
    await renderWithProviders(
      <WarningDialog visible warning="low" litres={0} onConfirm={jest.fn()} onChange={jest.fn()} />,
    );
    expect(screen.getByText(/close to zero: 0 litres/)).toBeOnTheScreen();
  });
});
