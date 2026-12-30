import type { RegisterRow } from './api';

export type RegisterTotals = {
  litres: string;
  water_charge_paise: string;
  fixed_maintenance_paise: string;
  total_paise: string;
};

/** Totals row: exact sums of the server's whole paise and litres with BigInt (no floats). */
export function registerTotals(rows: RegisterRow[]): RegisterTotals {
  const sum = (pick: (r: RegisterRow) => number | string) =>
    rows.reduce((acc, r) => acc + BigInt(pick(r)), 0n).toString();
  return {
    litres: sum((r) => r.litres),
    water_charge_paise: sum((r) => r.water_charge_paise),
    fixed_maintenance_paise: sum((r) => r.fixed_maintenance_paise),
    total_paise: sum((r) => r.total_paise),
  };
}
