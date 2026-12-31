import { formatDisplayDate } from '@/lib/dates';

import { AppMessage } from './AppMessage';
import { NoticeBar } from './NoticeBar';

/** Feature 014: shown on every screen of the secretary view while an end date is set. */
export function SecretaryBanner({ endsOn }: { endsOn: string | null | undefined }) {
  if (!endsOn) return null;
  return (
    <NoticeBar>
      <AppMessage
        type="warning"
        closable={false}
        text={`Secretary access until ${formatDisplayDate(endsOn)}`}
        testID="secretary-banner"
      />
    </NoticeBar>
  );
}
