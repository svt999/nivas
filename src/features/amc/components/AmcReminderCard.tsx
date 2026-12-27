import { DetailCard } from '@/components/DetailCard';
import { IconRow } from '@/components/IconRow';
import { StatusChip } from '@/components/StatusChip';

import type { AmcReminder } from '../api';
import { shortDate } from '../term';

export function reminderText(r: AmcReminder): string {
  const type = r.amc_type === 'lift' ? 'Lift' : 'Generator';
  const left =
    r.days_left === 0 ? 'ends today' : `${r.days_left} ${r.days_left === 1 ? 'day' : 'days'} left`;
  return `${type} AMC with ${r.vendor} ends on ${shortDate(r.end_date)} – ${left}`;
}

/** Admin home: contracts ending within 30 days with no renewal recorded yet. */
export function AmcReminderCard({
  reminders,
  onOpen,
}: {
  reminders: AmcReminder[];
  onOpen: (reminder: AmcReminder) => void;
}) {
  if (reminders.length === 0) return null;
  return (
    <DetailCard title="Contract renewals due">
      {reminders.map((r) => (
        <IconRow
          key={r.amc_id}
          icon={r.amc_type === 'lift' ? 'elevator' : 'engine'}
          label={reminderText(r)}
          chip={<StatusChip tone="warn" label="Renew" />}
          onPress={() => onOpen(r)}
          accessibilityLabel={reminderText(r)}
          testID={`reminder-${r.amc_id}`}
        />
      ))}
    </DetailCard>
  );
}
