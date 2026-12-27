import { useQuery } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

import type { AuditEntry } from './format';

/** Change history of one row (admins only; others get an empty list). FR-029. */
export function useAuditLog(tables: string[], rowId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['audit', tables.join(','), rowId ?? ''],
    enabled: !!rowId && enabled,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('audit_history', {
          p_tables: tables,
          p_row_id: rowId as string,
          p_limit: 50,
        }),
      ) as AuditEntry[],
  });
}
