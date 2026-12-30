import { screen } from '@testing-library/react-native';

import { ScreenContainer } from '@/components/ScreenContainer';
import { layout } from '@/theme/tokens';

import { renderWithProviders } from '../testUtils';

describe('ScreenContainer', () => {
  it('centres one column no wider than the phone width', async () => {
    await renderWithProviders(<ScreenContainer>{null}</ScreenContainer>);
    expect(screen.getByTestId('screen-column')).toHaveStyle({
      maxWidth: layout.maxWidth,
      alignSelf: 'center',
      width: '100%',
    });
    expect(layout.maxWidth).toBeLessThanOrEqual(400);
    expect(layout.maxWidth).toBeGreaterThanOrEqual(360);
  });
});
