import { HelperText } from 'react-native-paper';

import { useStyles } from '@/theme/useAppTheme';

/** Server error shown under a form, in the body text size. */
export function FormError({
  message,
  testID = 'server-error',
}: {
  message?: string | null;
  testID?: string;
}) {
  const s = useStyles((t) => ({ text: { ...t.tokens.type.body } }));
  if (!message) return null;
  return (
    <HelperText type="error" visible testID={testID} style={s.text}>
      {message}
    </HelperText>
  );
}
