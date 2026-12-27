import { CenteredMessage } from './CenteredMessage';
import { PrimaryButton } from './PrimaryButton';

/** Shared placeholder for tabs and tiles whose feature is not built yet. */
export function ComingSoon({
  title,
  body = 'This part of Nivas is coming soon.',
  onBack,
}: {
  title: string;
  body?: string;
  onBack?: () => void;
}) {
  return (
    <CenteredMessage title={title} body={body}>
      {onBack ? <PrimaryButton onPress={onBack}>Go back</PrimaryButton> : null}
    </CenteredMessage>
  );
}
