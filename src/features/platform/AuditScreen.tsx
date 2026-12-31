import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ScrollView, View } from 'react-native';
import { Menu, Text } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DateField } from '@/components/DateField';
import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { OutlinedButton } from '@/components/OutlinedButton';
import { StatusChip } from '@/components/StatusChip';
import { useTopBar } from '@/components/TopBarContext';
import { toIsoDate } from '@/lib/dates';
import { userMessage } from '@/lib/errors';
import { PLATFORM_ADMIN } from '@/lib/names';
import { useStyles } from '@/theme/useAppTheme';

import { describeAction, describeChanges, formatAuditTime } from './auditFormat';
import { useAuditLog, usePlatformApartments, type AuditEntry } from './directory';
import { auditFilterSchema, type AuditFilterValues } from './schemas';

/** Super admin: every super admin view and change, filterable by apartment and date (US6). */
export function AuditScreen() {
  useTopBar({ title: 'Audit log' });
  const apartments = usePlatformApartments('');
  const [menuOpen, setMenuOpen] = useState(false);
  const { control, setValue } = useForm<AuditFilterValues>({
    resolver: zodResolver(auditFilterSchema),
    defaultValues: { apartmentId: '', from: '', to: '' },
    mode: 'onChange',
  });
  const filters = useWatch({ control }) as AuditFilterValues;
  const valid = auditFilterSchema.safeParse(filters).success;
  const log = useAuditLog(valid ? filters : { apartmentId: filters.apartmentId, from: '', to: '' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    body: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text },
    change: { ...t.tokens.type.secondary, color: t.tokens.colors.text },
    dates: { flexDirection: 'row' as const, gap: t.tokens.spacing.md },
    date: { flex: 1 },
  }));

  const today = toIsoDate(new Date());
  const apartmentName =
    apartments.data?.find((a) => a.id === filters.apartmentId)?.name ?? 'All apartments';
  const rows = log.data?.pages.flat() ?? [];

  return (
    <ScrollView contentContainerStyle={s.content}>
      <DetailCard title="Filters">
        <Menu
          visible={menuOpen}
          onDismiss={() => setMenuOpen(false)}
          anchor={
            <OutlinedButton
              icon="office-building"
              onPress={() => setMenuOpen(true)}
              testID="audit-apartment"
              accessibilityLabel={`Apartment filter: ${apartmentName}`}
            >
              {apartmentName}
            </OutlinedButton>
          }
        >
          <Menu.Item
            title="All apartments"
            onPress={() => {
              setValue('apartmentId', '');
              setMenuOpen(false);
            }}
          />
          {(apartments.data ?? []).map((a) => (
            <Menu.Item
              key={a.id}
              title={a.name}
              testID={`audit-apartment-${a.id}`}
              onPress={() => {
                setValue('apartmentId', a.id);
                setMenuOpen(false);
              }}
            />
          ))}
        </Menu>
        <View style={s.dates}>
          <View style={s.date}>
            <DateField
              control={control}
              name="from"
              label="From"
              maxDate={today}
              testID="audit-from"
            />
          </View>
          <View style={s.date}>
            <DateField
              control={control}
              name="to"
              label="To"
              minDate={filters.from || undefined}
              maxDate={today}
              testID="audit-to"
            />
          </View>
        </View>
      </DetailCard>

      {log.error ? (
        <CenteredMessage error title="Couldn't load the audit log" body={userMessage(log.error)} />
      ) : (
        <DetailCard title="Entries">
          {log.isPending ? (
            <Text style={s.body}>Loading…</Text>
          ) : rows.length === 0 ? (
            <Text style={s.body} testID="audit-empty">
              No entries for these filters.
            </Text>
          ) : (
            rows.map((e) => <AuditEntryRow key={e.id} entry={e} changeStyle={s.change} />)
          )}
        </DetailCard>
      )}

      {log.hasNextPage ? (
        <OutlinedButton
          onPress={() => void log.fetchNextPage()}
          loading={log.isFetchingNextPage}
          disabled={log.isFetchingNextPage}
          testID="audit-more"
        >
          Load more
        </OutlinedButton>
      ) : null}
    </ScrollView>
  );
}

function AuditEntryRow({ entry, changeStyle }: { entry: AuditEntry; changeStyle: object }) {
  const changes = describeChanges(entry.old_values, entry.new_values);
  return (
    <IconRow
      icon={entry.action.startsWith('view.') ? 'eye' : 'pencil'}
      label={describeAction(entry.action)}
      meta={[
        formatAuditTime(entry.created_at),
        entry.apartment_name,
        // Only platform admins write to this log, and their personal names are never shown.
        PLATFORM_ADMIN,
      ]
        .filter(Boolean)
        .join(' · ')}
      chip={entry.acting ? <StatusChip tone="warn" label="Acting as admin" /> : undefined}
      extra={
        changes.length > 0 ? (
          <View>
            {changes.map((c) => (
              <Text key={c} style={changeStyle}>
                {c}
              </Text>
            ))}
          </View>
        ) : undefined
      }
      testID={`audit-${entry.id}`}
    />
  );
}
