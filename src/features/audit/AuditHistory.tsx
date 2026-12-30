import { useState } from 'react';
import { View } from 'react-native';
import { Button, Divider, Text } from 'react-native-paper';

import { displayPerson } from '@/lib/names';
import { useStyles } from '@/theme/useAppTheme';

import { useAuditLog } from './api';
import { describeAuditEntry, formatWhen, type AuditEntry } from './format';

type Props = {
  tables: string[];
  rowId: string | undefined;
  enabled?: boolean;
};

/** Collapsible "Change history" list: who, when, old → new (FR-029). */
export function AuditHistory({ tables, rowId, enabled = true }: Props) {
  const [open, setOpen] = useState(false);
  const styles = useStyles((t) => ({
    wrapper: { marginTop: t.tokens.spacing.lg },
    toggle: { minHeight: t.tokens.touch.min, justifyContent: 'flex-start' },
  }));
  const log = useAuditLog(tables, rowId, enabled && open);

  if (!enabled) return null;

  return (
    <View style={styles.wrapper}>
      <Button
        mode="text"
        icon={open ? 'chevron-up' : 'history'}
        onPress={() => setOpen((v) => !v)}
        contentStyle={styles.toggle}
        testID="history-toggle"
      >
        {open ? 'Hide change history' : 'Show change history'}
      </Button>
      {open ? (
        <HistoryList entries={log.data} loading={log.isPending} failed={!!log.error} />
      ) : null}
    </View>
  );
}

export function HistoryList({
  entries,
  loading,
  failed,
}: {
  entries: AuditEntry[] | undefined;
  loading?: boolean;
  failed?: boolean;
}) {
  const styles = useStyles((t) => ({
    entry: { paddingVertical: t.tokens.spacing.sm },
    meta: { opacity: 0.75, marginBottom: t.tokens.spacing.xs },
  }));
  if (loading) return <Text variant="bodyLarge">Loading…</Text>;
  if (failed)
    return <Text variant="bodyLarge">Couldn&apos;t load the history. Please try again.</Text>;
  if (!entries || entries.length === 0)
    return <Text variant="bodyLarge">No changes recorded yet.</Text>;

  return (
    <View testID="history-list">
      {entries.map((entry, i) => {
        const { title, changes } = describeAuditEntry(entry);
        return (
          <View key={entry.id}>
            {i > 0 ? <Divider /> : null}
            <View style={styles.entry}>
              <Text variant="titleMedium">{title}</Text>
              <Text variant="bodyMedium" style={styles.meta}>
                {formatWhen(entry.created_at)} · {displayPerson(entry.actor_email, 'System')}
              </Text>
              {changes.map((line) => (
                <Text key={line} variant="bodyLarge">
                  {line}
                </Text>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}
