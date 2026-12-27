import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { tilesFor } from '@/components/navigation';
import { QuickActionTiles } from '@/components/QuickActionTiles';
import { SummaryCard } from '@/components/SummaryCard';
import { useTopBar } from '@/components/TopBarContext';
import { monthLabel } from '@/features/tankers/month';
import { formatKl, formatLitres, formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import { useLatestOwnBill, useOwnerName } from './api';
import { firstName, greetingFor } from './greeting';

/** Owner Home: greeting, the latest bill in the blue card, four tiles and the bill lines. */
export function OwnerHome({ blockId, flatId }: { blockId: string; flatId?: string }) {
  const router = useRouter();
  const name = useOwnerName(flatId);
  const bill = useLatestOwnBill();
  useTopBar({ greeting: greetingFor(firstName(name.data)) });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    note: { ...t.tokens.type.body, color: t.tokens.colors.text },
  }));

  const data = bill.data;
  const tiles = tilesFor('owner').map((tile) => ({
    key: tile.key,
    icon: tile.icon,
    label: tile.label,
    onPress: () => router.push(tile.href(blockId) as never),
  }));

  return (
    <ScrollView contentContainerStyle={s.content}>
      {data ? (
        <SummaryCard
          label={`${monthLabel(data.billing_month)} bill`}
          amount={formatPaise(data.total_paise)}
          caption={`${formatLitres(data.litres_used)} of water used`}
        />
      ) : (
        <SummaryCard
          label="Your bill"
          amount="–"
          caption={bill.isPending ? 'Loading your bill…' : 'No bill has been generated yet.'}
        />
      )}
      <QuickActionTiles tiles={tiles} />
      {data ? (
        <DetailCard>
          <IconRow
            icon="water"
            label={`Water · ${formatKl(data.litres_used)}`}
            amount={formatPaise(data.water_charge_paise)}
          />
          <IconRow
            icon="home-city"
            label="Maintenance"
            amount={formatPaise(data.fixed_maintenance_paise)}
          />
        </DetailCard>
      ) : (
        <View>
          <Text style={s.note}>Your bill will appear here once your block admin generates it.</Text>
        </View>
      )}
    </ScrollView>
  );
}
