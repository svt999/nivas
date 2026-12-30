import { useState } from 'react';
import { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { IconButton, Snackbar, Text } from 'react-native-paper';

import { useStyles } from '@/theme/useAppTheme';

const COPY_FAILED = "Couldn't copy. Long-press the value to copy it.";

type Props = {
  label: string;
  value: string;
  testID?: string;
};

/** A label and value with a copy button (UPI ID, payment mobile number, account number). */
export function CopyField({ label, value, testID }: Props) {
  const [message, setMessage] = useState<string | null>(null);
  const styles = useStyles((t) => ({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: t.tokens.touch.min,
      gap: t.tokens.spacing.sm,
    },
    text: { flex: 1 },
    label: { ...t.tokens.type.secondary, color: t.tokens.colors.muted },
    value: { ...t.tokens.type.body, color: t.tokens.colors.text },
    button: { width: t.tokens.touch.min, height: t.tokens.touch.min, margin: 0 },
  }));

  const id = testID ?? 'copy-field';
  return (
    <View>
      <View style={styles.row}>
        <View style={styles.text}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.value} selectable testID={`${id}-value`}>
            {value}
          </Text>
        </View>
        <IconButton
          icon="content-copy"
          accessibilityLabel={`Copy ${label}`}
          onPress={async () => {
            try {
              const ok = await Clipboard.setStringAsync(value);
              setMessage(ok === false ? COPY_FAILED : 'Copied');
            } catch {
              setMessage(COPY_FAILED);
            }
          }}
          style={styles.button}
          testID={`${id}-copy`}
        />
      </View>
      <Snackbar visible={message !== null} onDismiss={() => setMessage(null)} duration={3000}>
        {message ?? ''}
      </Snackbar>
    </View>
  );
}
