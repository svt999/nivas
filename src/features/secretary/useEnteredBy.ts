import { useQuery } from '@tanstack/react-query';

import { throwIfError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

// Feature 014 US5: "Entered by <name>" for the last person who entered or changed an entry.

/** The last editor of a row: updated_by, else the creator (pure; unit-tested). */
export function lastEditor(row: {
  updated_by?: string | null;
  created_by?: string | null;
  entered_by?: string | null;
}): string | null {
  return row.updated_by ?? row.created_by ?? row.entered_by ?? null;
}

/** Unique, sorted, non-empty ids (pure; keeps the query key stable). */
export function uniqueIds(ids: (string | null | undefined)[]): string[] {
  return [...new Set(ids.filter((id): id is string => !!id))].sort();
}

/** Looks up names for the given user ids in a block. Returns a lookup function. */
export function useEnteredBy(blockId: string | undefined, ids: (string | null | undefined)[]) {
  const list = uniqueIds(ids);
  const query = useQuery({
    queryKey: ['entered-by', blockId ?? '', list.join(',')],
    enabled: !!blockId && list.length > 0,
    staleTime: 5 * 60 * 1000,
    queryFn: async () =>
      throwIfError(
        await supabase.rpc('entry_author_names', { p_block_id: blockId, p_user_ids: list }),
      ) as { user_id: string; name: string }[],
  });
  const names = new Map((query.data ?? []).map((r) => [r.user_id, r.name]));
  return (id: string | null | undefined): string | null => (id ? (names.get(id) ?? null) : null);
}

/** Who last entered each flat's reading for the month (flat id -> user id). */
export function useReadingAuthors(blockId: string | undefined, month: string, enabled = true) {
  return useQuery({
    // Under the billing keys so saving a reading refreshes it.
    queryKey: ['billing', blockId ?? '', month, 'authors'],
    enabled: !!blockId && enabled,
    queryFn: async () =>
      throwIfError(
        await supabase
          .from('meter_readings')
          .select('flat_id, entered_by, updated_by')
          .eq('block_id', blockId as string)
          .eq('billing_month', month),
      ) as { flat_id: string; entered_by: string | null; updated_by: string | null }[],
  });
}
