import { fireEvent, screen } from '@testing-library/react-native';

import { EndTenancyDialog } from '@/features/tenants/EndTenancyDialog';

import { renderWithProviders } from '../../testUtils';

const base = { visible: true, tenantName: 'Ravi', onConfirm: jest.fn(), onDismiss: jest.fn() };

describe('EndTenancyDialog', () => {
  it('names the tenant and the unpaid amount before ending', async () => {
    await renderWithProviders(<EndTenancyDialog {...base} unpaidPaise={310000} />);
    expect(screen.getByText(/Ravi loses access to this flat straight away/)).toBeOnTheScreen();
    expect(screen.getByTestId('end-tenancy-unpaid')).toHaveTextContent(
      /₹3,100(\.00)? is still unpaid\. It stays in Ravi's name/,
    );
    expect(base.onConfirm).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('end-tenancy-confirm'));
    expect(base.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('says nothing about money when all is paid', async () => {
    await renderWithProviders(<EndTenancyDialog {...base} unpaidPaise={0} />);
    expect(screen.queryByTestId('end-tenancy-unpaid')).toBeNull();
  });
});
