import { AppMessage } from './AppMessage';
import { NoticeBar } from './NoticeBar';

type Props = {
  apartmentName: string;
  /** Suspended apartments are read-only while acting. */
  readOnly?: boolean;
  onExit: () => void;
  exiting?: boolean;
};

/** Shown on every screen while the super admin acts as an apartment's admin (feature 012). */
export function ActingBanner({ apartmentName, readOnly, onExit, exiting }: Props) {
  return (
    <NoticeBar>
      <AppMessage
        type="warning"
        closable={false}
        title="Acting as platform admin"
        text={`${apartmentName}${readOnly ? ' · Suspended, view only' : ''}`}
        action={{ label: 'Exit', onPress: onExit, disabled: exiting, testID: 'acting-exit' }}
        testID="acting-banner"
      />
    </NoticeBar>
  );
}
