import { useState } from 'react';
import { Dialog, HelperText, Portal, Text, TextInput } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { groupIndian } from '@/lib/format';
import { useStyles } from '@/theme/useAppTheme';

import { previewLitres } from '../reading';
import { replacementSchema } from '../schemas';

type Props = {
  visible: boolean;
  previous: number;
  current: number;
  digits: number;
  onRolledOver: () => void;
  onReplaced: (values: { newStart: string; note: string; oldFinal?: string }) => void;
  onDismiss: () => void;
};

/** A lower reading must be resolved: the meter rolled over, or it was replaced. */
export function LowerReadingDialog({
  visible,
  previous,
  current,
  digits,
  onRolledOver,
  onReplaced,
  onDismiss,
}: Props) {
  const [replacing, setReplacing] = useState(false);
  const [newStart, setNewStart] = useState('');
  const [oldFinal, setOldFinal] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const styles = useStyles((t) => ({ gap: { marginTop: t.tokens.spacing.md } }));
  const rolloverLitres = previewLitres(previous, current, digits, 'rollover');

  const close = () => {
    setReplacing(false);
    setError(null);
    onDismiss();
  };

  const submitReplacement = () => {
    const parsed = replacementSchema(digits, previous).safeParse({ oldFinal, newStart, note });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the values.');
      return;
    }
    setError(null);
    onReplaced({
      newStart: parsed.data.newStart,
      note: parsed.data.note,
      oldFinal: parsed.data.oldFinal || undefined,
    });
  };

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={close} testID="lower-dialog">
        <Dialog.Title>Reading is lower than the last one</Dialog.Title>
        <Dialog.Content>
          {replacing ? (
            <>
              <TextInput
                mode="outlined"
                label="Old meter last reading (optional)"
                accessibilityLabel="Old meter last reading"
                value={oldFinal}
                onChangeText={setOldFinal}
                keyboardType="number-pad"
                maxLength={digits}
                testID="old-final"
              />
              <HelperText type="info" visible>
                {`Previous reading ${previous}. Litres on the old meter are added to this month.`}
              </HelperText>
              <TextInput
                mode="outlined"
                label="New meter starting reading"
                accessibilityLabel="New meter starting reading"
                value={newStart}
                onChangeText={setNewStart}
                keyboardType="number-pad"
                maxLength={digits}
              />
              <TextInput
                mode="outlined"
                label="Note"
                accessibilityLabel="Replacement note"
                value={note}
                onChangeText={setNote}
                style={styles.gap}
              />
              {error ? (
                <HelperText type="error" visible testID="lower-error">
                  {error}
                </HelperText>
              ) : null}
            </>
          ) : (
            <Text variant="bodyLarge">
              Last reading {previous}, now {current}. Did the meter go round past its highest
              number, or was it replaced?
              {rolloverLitres !== null
                ? ` If it rolled over, this flat used ${groupIndian(String(rolloverLitres))} litres.`
                : ''}
            </Text>
          )}
        </Dialog.Content>
        <Dialog.Actions>
          {replacing ? (
            <>
              <DialogButton onPress={() => setReplacing(false)}>Back</DialogButton>
              <DialogButton onPress={submitReplacement} testID="replaced-save">
                Save
              </DialogButton>
            </>
          ) : (
            <>
              <DialogButton onPress={close} testID="lower-cancel">
                Cancel
              </DialogButton>
              <DialogButton onPress={() => setReplacing(true)} testID="choose-replaced">
                Meter replaced
              </DialogButton>
              <DialogButton onPress={onRolledOver} testID="choose-rollover">
                Rolled over
              </DialogButton>
            </>
          )}
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
