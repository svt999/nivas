import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { RegisterRow } from '@/features/register/api';
import { RegisterScreen } from '@/features/register/RegisterScreen';
import type { ScopeOption } from '@/features/scope/api';

import { renderWithProviders } from '../../testUtils';
import { ownerRows, rentedRow, row } from './fixtures';

jest.mock('@/components/TopBarContext', () => ({ useTopBar: jest.fn() }));

const mockRegister = jest.fn();
jest.mock('@/features/register/api', () => ({
  useRegister: (_b: string, p: { from: string; to: string }, enabled: boolean) =>
    mockRegister(p, enabled),
}));
const mockDownload = jest.fn();
jest.mock('@/features/register/files', () => ({
  ...jest.requireActual('@/features/register/files'),
  downloadRegister: (...a: unknown[]) => mockDownload(...a),
}));

const scope = {
  blockId: 'b1',
  blockName: 'A Block',
  apartmentId: 'a1',
  apartmentName: 'Green Park',
} as ScopeOption;

const ok = (data: RegisterRow[]) => ({ isPending: false, isError: false, data });

beforeEach(() => {
  mockRegister.mockReset().mockReturnValue(ok(ownerRows));
  mockDownload.mockReset().mockResolvedValue(undefined);
});

const render = () =>
  renderWithProviders(<RegisterScreen scope={scope} initialMonth="2026-11-01" />);

describe('RegisterScreen', () => {
  it('owner view: every flat, totals row, status only on own flat', async () => {
    await render();
    expect(mockRegister).toHaveBeenLastCalledWith({ from: '2026-11-01', to: '2026-11-01' }, true);
    expect(screen.getByTestId('register-row-A-1')).toHaveTextContent(/Ravi Kumar.*Unpaid/);
    expect(screen.getByTestId('register-row-A-2')).toHaveTextContent(/—/);
    expect(screen.getByTestId('register-row-A-2')).not.toHaveTextContent(/Unpaid|Paid/);
    expect(screen.getByTestId('register-totals')).toHaveTextContent(/₹3,000/);
  });

  it('admin view: status on every row', async () => {
    mockRegister.mockReturnValue(
      ok(ownerRows.map((r) => ({ ...r, status: 'paid', due_paise: 0 }))),
    );
    await render();
    expect(screen.getAllByText('Paid')).toHaveLength(2);
  });

  it('tags a rented flat and shows the tenant, not the owner', async () => {
    mockRegister.mockReturnValue(ok([rentedRow, row({})]));
    await render();
    expect(screen.getByText('Resident')).toBeOnTheScreen();
    expect(screen.getByTestId('register-row-A-3')).toHaveTextContent(/Meena Rao.*Rented/);
    expect(screen.getByTestId('register-row-A-3')).not.toHaveTextContent(/Ravi Kumar/);
    expect(screen.getByTestId('register-row-A-1')).not.toHaveTextContent(/Rented/);
  });

  it('empty month: message and no download', async () => {
    mockRegister.mockReturnValue(ok([]));
    await render();
    expect(screen.getByText('No bills for November 2026 yet')).toBeOnTheScreen();
    expect(screen.getByTestId('download')).toBeDisabled();
  });

  it('downloads each format with block, period and rows', async () => {
    await render();
    await fireEvent.press(screen.getByTestId('download'));
    await fireEvent.press(screen.getByTestId('download-xlsx'));
    await waitFor(() => expect(mockDownload).toHaveBeenCalledTimes(1));
    const [rows, meta, format] = mockDownload.mock.calls[0]!;
    expect(rows).toBe(ownerRows);
    expect(meta).toMatchObject({
      apartmentName: 'Green Park',
      blockName: 'A Block',
      period: { from: '2026-11-01', to: '2026-11-01' },
    });
    expect(format).toBe('xlsx');
  });

  it('range mode uses the financial year and marks a replaced meter', async () => {
    mockRegister.mockReturnValue(ok([row({ meter_replaced: true, months_billed: 8 })]));
    await render();
    await fireEvent.press(screen.getByText('Range'));
    expect(mockRegister).toHaveBeenLastCalledWith({ from: '2026-04-01', to: '2026-11-01' }, true);
    expect(screen.getByText('* Meter replaced in this period')).toBeOnTheScreen();
  });

  it('refuses an end month before the start', async () => {
    await render();
    await fireEvent.press(screen.getByText('Range'));
    // Move "To" back past "From" (Apr 2026): 8 presses from Nov 2026.
    const previous = screen.getAllByLabelText(/previous month/i);
    for (let i = 0; i < 8; i += 1) await fireEvent.press(previous[1]!);
    expect(
      screen.getByText('The end month must be on or after the start month.'),
    ).toBeOnTheScreen();
    expect(mockRegister).toHaveBeenLastCalledWith(expect.anything(), false);
  });
});
