// T078: change history text (FR-029).
import { screen } from '@testing-library/react-native';

import { HistoryList } from '@/features/audit/AuditHistory';
import { describeAuditEntry, type AuditEntry } from '@/features/audit/format';

import { renderWithProviders } from '../../testUtils';

const entry = (over: Partial<AuditEntry>): AuditEntry => ({
  id: 1,
  table_name: 'flats',
  action: 'update',
  created_at: '2026-12-24T08:35:00Z',
  actor_email: 'Asha Rao',
  old_values: null,
  new_values: null,
  ...over,
});

describe('describeAuditEntry', () => {
  it('describes creation and deletion', () => {
    expect(describeAuditEntry(entry({ action: 'insert' }))).toEqual({
      title: 'Flat created',
      changes: [],
    });
    expect(describeAuditEntry(entry({ action: 'delete', table_name: 'meters' }))).toEqual({
      title: 'Meter deleted',
      changes: [],
    });
  });

  it('lists each changed field with old and new values, hiding technical columns', () => {
    expect(
      describeAuditEntry(
        entry({
          old_values: { owner_name: 'Ravi', updated_at: 'x' },
          new_values: { owner_name: 'Ravi Kumar', updated_at: 'y' },
        }),
      ),
    ).toEqual({ title: 'Flat changed', changes: ['Owner name: Ravi → Ravi Kumar'] });
  });

  it('formats money and capacity, and inherited block values', () => {
    const { changes } = describeAuditEntry(
      entry({
        table_name: 'block_settings',
        old_values: { fixed_maintenance_paise: null, tanker_capacity_litres: 10000 },
        new_values: { fixed_maintenance_paise: 120050, tanker_capacity_litres: 12500 },
      }),
    );
    expect(changes).toEqual([
      'Fixed maintenance: apartment value → ₹1,200.50',
      'Tanker capacity: 10 KL → 12.5 KL',
    ]);
  });

  it('shows a cleared contact as "not set"', () => {
    const { changes } = describeAuditEntry(
      entry({
        table_name: 'flat_owner_contacts',
        old_values: { email: 'a@b.co' },
        new_values: { email: null },
      }),
    );
    expect(changes).toEqual(['Owner email: a@b.co → not set']);
  });
});

describe('HistoryList', () => {
  it('shows who made each change', async () => {
    await renderWithProviders(
      <HistoryList
        entries={[
          entry({ old_values: { owner_name: 'Ravi' }, new_values: { owner_name: 'Ravi Kumar' } }),
        ]}
      />,
    );
    expect(screen.getByText('Flat changed')).toBeOnTheScreen();
    expect(screen.getByText(/· Asha Rao$/)).toBeOnTheScreen();
    expect(screen.getByText('Owner name: Ravi → Ravi Kumar')).toBeOnTheScreen();
  });

  it('shows "Platform Admin" as returned, and never an email', async () => {
    await renderWithProviders(
      <HistoryList
        entries={[
          entry({ id: 1, actor_email: 'Platform Admin' }),
          entry({ id: 2, actor_email: 'someone@example.com' }),
        ]}
      />,
    );
    expect(screen.getByText(/· Platform Admin$/)).toBeOnTheScreen();
    expect(screen.getByText(/· Name not available$/)).toBeOnTheScreen();
    expect(screen.queryByText(/@/)).toBeNull();
  });

  it('describes a tenancy change', () => {
    expect(
      describeAuditEntry(
        entry({
          table_name: 'tenancies',
          old_values: { email: null, payer_setting: 'tenant' },
          new_values: { email: 'r@x.in', payer_setting: 'split' },
        }),
      ),
    ).toEqual({
      title: 'Tenancy changed',
      changes: ['Tenant email: not set → r@x.in', 'Who pays: tenant pays all → split'],
    });
  });

  it('says when there is nothing yet', async () => {
    await renderWithProviders(<HistoryList entries={[]} />);
    expect(screen.getByText('No changes recorded yet.')).toBeOnTheScreen();
  });
});
