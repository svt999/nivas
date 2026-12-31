import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Text, TextInput } from 'react-native-paper';

import { CenteredMessage } from '@/components/CenteredMessage';
import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { StatusChip } from '@/components/StatusChip';
import { useTopBar } from '@/components/TopBarContext';
import { userMessage } from '@/lib/errors';
import { groupIndian } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import { usePlatformApartments, type DirectoryApartment } from './directory';

function count(n: number, one: string, many: string) {
  return `${groupIndian(String(n))} ${n === 1 ? one : many}`;
}

export function apartmentSummary(a: DirectoryApartment): string {
  return [
    count(a.blocks, 'block', 'blocks'),
    count(a.flats, 'flat', 'flats'),
    count(a.users, 'user', 'users'),
  ].join(' · ');
}

/** Super admin: every apartment with blocks, flats, users, plan and status (feature 012 US1). */
export function ApartmentsScreen() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const list = usePlatformApartments(search);
  useTopBar({ title: 'Apartments' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    body: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text },
    input: { ...t.tokens.type.bodyLarge, minHeight: t.tokens.touch.min },
  }));

  if (list.error) {
    return (
      <CenteredMessage error title="Couldn't load apartments" body={userMessage(list.error)} />
    );
  }
  const rows = list.data ?? [];

  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <TextInput
        mode="outlined"
        label="Search by name"
        value={search}
        onChangeText={setSearch}
        maxLength={120}
        style={s.input}
        left={<TextInput.Icon icon="magnify" />}
        testID="apartment-search"
      />
      <DetailCard title="All apartments">
        {list.isPending ? (
          <Text style={s.body}>Loading…</Text>
        ) : rows.length === 0 ? (
          <Text style={s.body} testID="no-apartments">
            {search.trim() ? 'No apartment matches this name.' : 'No apartments yet.'}
          </Text>
        ) : (
          rows.map((a) => (
            <IconRow
              key={a.id}
              icon="office-building"
              label={a.name}
              meta={apartmentSummary(a)}
              chip={
                <>
                  <StatusChip tone="info" label={a.plan === 'paid' ? 'Paid plan' : 'Free plan'} />
                  <StatusChip
                    tone={a.status === 'active' ? 'ok' : 'neutral'}
                    label={a.status === 'active' ? 'Active' : 'Suspended'}
                  />
                </>
              }
              onPress={() => router.push(`/admin/apartments/${a.id}` as never)}
              accessibilityLabel={`${a.name}, ${apartmentSummary(a)}, ${a.status}`}
              testID={`apartment-${a.id}`}
            />
          ))
        )}
      </DetailCard>
    </ScrollView>
  );
}
