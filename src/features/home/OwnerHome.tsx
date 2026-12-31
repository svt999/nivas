import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { Text } from 'react-native-paper';

import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { tilesFor } from '@/components/navigation';
import { QuickActionTiles } from '@/components/QuickActionTiles';
import { SummaryCard } from '@/components/SummaryCard';
import { useTopBar } from '@/components/TopBarContext';
import {
  useAckPaymentDetails,
  useMyBillPayments,
  usePaymentDetails,
  usePaymentDetailsNotice,
} from '@/features/payments/api';
import { useAuth } from '@/features/auth/AuthProvider';
import { BillPaymentCard } from '@/features/payments/components/BillPaymentCard';
import { DetailsChangedNotice } from '@/features/payments/components/DetailsChangedNotice';
import { monthLabel } from '@/features/tankers/month';
import { formatKl, formatLitres, formatPaise } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import { useLatestOwnBill, useOwnerName } from './api';
import { firstName, greetingFor, greetingName } from './greeting';

/**
 * Owner Home: greeting, each owned flat's latest bill with amount due, status and Pay via UPI,
 * four tiles and the bill lines.
 */
export function OwnerHome({
  blockId,
  flatId,
  isTenant = false,
}: {
  blockId: string;
  flatId?: string;
  /** The person rents this flat, so the greeting never uses the owner's name. */
  isTenant?: boolean;
}) {
  const router = useRouter();
  const { name: savedName, email } = useAuth();
  const ownerName = useOwnerName(isTenant ? undefined : flatId);
  const name = isTenant ? greetingName(savedName, email) : firstName(ownerName.data);
  const bill = useLatestOwnBill(blockId, flatId);
  const payBills = useMyBillPayments(blockId);
  const details = usePaymentDetails(blockId);
  const notice = usePaymentDetailsNotice(blockId);
  const ack = useAckPaymentDetails(blockId);
  useTopBar({ greeting: greetingFor(name) });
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
      {payBills.data && payBills.data.length > 0 ? (
        payBills.data.map((b) => (
          <BillPaymentCard
            key={b.bill_id}
            bill={b}
            details={details.data ?? null}
            onReport={() =>
              router.push(`/blocks/${blockId}/pay/report?billId=${b.bill_id}` as never)
            }
          />
        ))
      ) : data ? (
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
      {notice.data ? (
        <DetailsChangedNotice
          onDismiss={() => ack.mutate()}
          onView={() => router.push(`/blocks/${blockId}/pay` as never)}
          dismissing={ack.isPending}
        />
      ) : null}
      <QuickActionTiles tiles={tiles} />
      {data ? (
        <DetailCard>
          <IconRow
            icon="water"
            label={`Water · ${formatKl(data.litres_used)}`}
            amount={formatPaise(data.water_charge_paise)}
          />
          {data.fixed_maintenance_paise !== null ? (
            <IconRow
              icon="home-city"
              label="Maintenance"
              amount={formatPaise(data.fixed_maintenance_paise)}
            />
          ) : null}
        </DetailCard>
      ) : (
        <View>
          <Text style={s.note}>Your bill will appear here once your block admin generates it.</Text>
        </View>
      )}
    </ScrollView>
  );
}
