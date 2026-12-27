import { fireEvent, screen } from '@testing-library/react-native';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { BigButton } from '@/components/BigButton';
import { QuickActionTiles } from '@/components/QuickActionTiles';
import { ScreenContainer } from '@/components/ScreenContainer';
import { StatusChip } from '@/components/StatusChip';
import { SummaryCard } from '@/components/SummaryCard';
import { layout, touch } from '@/theme/tokens';
import { View } from 'react-native';

import { renderWithProviders } from '../testUtils';

describe('SummaryCard', () => {
  it('shows the label, the key amount, a caption and a chip', async () => {
    await renderWithProviders(
      <SummaryCard
        label="November bill"
        amount="₹2,996"
        caption="15,000 L of water used"
        chip={<StatusChip tone="bad" label="Due by 10 Dec" />}
      />,
    );
    expect(screen.getByText('November bill')).toBeOnTheScreen();
    expect(screen.getByTestId('summary-amount')).toHaveTextContent('₹2,996');
    expect(screen.getByText('15,000 L of water used')).toBeOnTheScreen();
    expect(screen.getByText('Due by 10 Dec')).toBeOnTheScreen();
  });
});

describe('QuickActionTiles', () => {
  it('renders each tile with an icon and label and calls onPress', async () => {
    const onPress = jest.fn();
    const tiles = ['Pay', 'Bills', 'Water', 'Expenses'].map((label) => ({
      key: label.toLowerCase(),
      icon: 'water',
      label,
      onPress,
    }));
    await renderWithProviders(<QuickActionTiles tiles={tiles} />);
    for (const label of ['Pay', 'Bills', 'Water', 'Expenses']) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByTestId('tile-bills'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('DetailCard and IconRow', () => {
  it('lists line items with the amount on the right and an optional chip', async () => {
    await renderWithProviders(
      <DetailCard title="November">
        <IconRow icon="water" label="Water · 15 KL" amount="₹1,996" testID="row-water" />
        <IconRow
          icon="home-city"
          label="Maintenance"
          amount="₹1,000"
          chip={<StatusChip tone="ok" label="Paid" />}
        />
      </DetailCard>,
    );
    expect(screen.getByText('November')).toBeOnTheScreen();
    expect(screen.getByText('Water · 15 KL')).toBeOnTheScreen();
    expect(screen.getByText('₹1,996')).toBeOnTheScreen();
    expect(screen.getByText('Paid')).toBeOnTheScreen();
  });

  it('makes a row pressable when onPress is given', async () => {
    const onPress = jest.fn();
    await renderWithProviders(<IconRow icon="water" label="Open" onPress={onPress} testID="row" />);
    await fireEvent.press(screen.getByTestId('row'));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('StatusChip', () => {
  it.each(['ok', 'bad', 'warn', 'info', 'neutral', 'success', 'warning'] as const)(
    'always shows its text label (%s)',
    async (tone) => {
      await renderWithProviders(<StatusChip tone={tone} label={`label-${tone}`} testID="chip" />);
      expect(screen.getByText(`label-${tone}`)).toBeOnTheScreen();
      expect(screen.getByLabelText(`label-${tone}`)).toBeOnTheScreen();
    },
  );
});

describe('buttons', () => {
  it('PrimaryButton and OutlinedButton call onPress', async () => {
    const onPrimary = jest.fn();
    const onOutlined = jest.fn();
    await renderWithProviders(
      <>
        <PrimaryButton onPress={onPrimary}>Save</PrimaryButton>
        <OutlinedButton onPress={onOutlined}>Cancel</OutlinedButton>
      </>,
    );
    await fireEvent.press(screen.getByText('Save'));
    await fireEvent.press(screen.getByText('Cancel'));
    expect(onPrimary).toHaveBeenCalledTimes(1);
    expect(onOutlined).toHaveBeenCalledTimes(1);
  });

  it('BigButton keeps working for contained, outlined and text modes', async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <>
        <BigButton onPress={onPress}>One</BigButton>
        <BigButton mode="outlined" onPress={onPress}>
          Two
        </BigButton>
        <BigButton mode="text" onPress={onPress}>
          Three
        </BigButton>
      </>,
    );
    for (const label of ['One', 'Two', 'Three']) await fireEvent.press(screen.getByText(label));
    expect(onPress).toHaveBeenCalledTimes(3);
  });

  it('declares the minimum tap target in the shared tokens', () => {
    expect(touch.min).toBeGreaterThanOrEqual(48);
  });
});

describe('ScreenContainer', () => {
  it('centres its content in a column no wider than the design width', async () => {
    await renderWithProviders(
      <ScreenContainer>
        <View testID="child" />
      </ScreenContainer>,
    );
    const column = screen.getByTestId('screen-column');
    const style = Object.assign({}, ...[column.props.style].flat());
    expect(style.maxWidth).toBe(layout.maxWidth);
    expect(style.alignSelf).toBe('center');
    expect(style.width).toBe('100%');
    expect(screen.getByTestId('child')).toBeOnTheScreen();
  });
});
