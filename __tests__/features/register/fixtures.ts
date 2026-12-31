import type { RegisterRow } from '@/features/register/api';

export const row = (over: Partial<RegisterRow>): RegisterRow => ({
  flat_id: over.flat_number ?? 'f',
  flat_number: 'A-1',
  owner_name: 'Ravi Kumar',
  previous_reading: 0,
  current_reading: 4000,
  litres: 4000,
  water_charge_paise: 40000,
  fixed_maintenance_paise: 100000,
  total_paise: 140000,
  months_billed: 1,
  meter_replaced: false,
  status: null,
  due_paise: null,
  tenant_name: null,
  ...over,
});

/** Owner of A-1 view: status only on A-1. */
export const ownerRows: RegisterRow[] = [
  row({ flat_id: 'f1', flat_number: 'A-1', status: 'unpaid', due_paise: 140000 }),
  row({
    flat_id: 'f2',
    flat_number: 'A-2',
    owner_name: null,
    current_reading: 6000,
    litres: 6000,
    water_charge_paise: 60000,
    total_paise: 160000,
  }),
];

export const meta = {
  apartmentName: 'Green Park',
  blockName: 'A Block',
  period: { from: '2026-11-01', to: '2026-11-01' },
  generatedOn: new Date('2026-12-30T06:00:00Z'),
};

/** A rented flat: the tenant's name replaces the owner's. */
export const rentedRow = row({ flat_id: 'f3', flat_number: 'A-3', tenant_name: 'Meena Rao' });
