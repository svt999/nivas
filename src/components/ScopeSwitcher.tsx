import { ScrollView } from 'react-native';
import { Dialog, List, Portal } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import type { ScopeOption } from '@/features/scope/api';
import { useStyles } from '@/theme/useAppTheme';

type Props = {
  visible: boolean;
  options: ScopeOption[];
  currentBlockId: string | undefined;
  onSelect: (option: ScopeOption) => void;
  onDismiss: () => void;
};

/** Describes the user's role in a block, e.g. "Block admin · owner of A-101". */
export function describeScope(option: ScopeOption): string {
  const role =
    option.role === 'apartment_admin'
      ? 'Apartment admin'
      : option.role === 'block_admin'
        ? 'Block admin'
        : 'Owner';
  const flats = option.ownedFlatNumbers.join(', ');
  if (!flats) return role;
  return option.role === 'owner' ? `Owner of ${flats}` : `${role} · owner of ${flats}`;
}

/** Lets someone with several memberships switch apartment/block/flat (FR-017). */
export function ScopeSwitcher({ visible, options, currentBlockId, onSelect, onDismiss }: Props) {
  const styles = useStyles((t) => ({
    dialog: { maxWidth: t.tokens.layout.maxWidth, width: '92%', alignSelf: 'center' },
    area: { paddingHorizontal: 0, maxHeight: t.tokens.size.dialogList },
    item: { minHeight: t.tokens.touch.min + t.tokens.spacing.lg },
    title: { ...t.tokens.type.title },
    description: { ...t.tokens.type.body },
  }));
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title>Switch block</Dialog.Title>
        <Dialog.ScrollArea style={styles.area}>
          <ScrollView>
            {options.map((o) => {
              const selected = o.blockId === currentBlockId;
              return (
                <List.Item
                  key={o.blockId}
                  title={`${o.apartmentName} · ${o.blockName}`}
                  titleStyle={styles.title}
                  description={describeScope(o)}
                  descriptionStyle={styles.description}
                  onPress={() => onSelect(o)}
                  left={(props) => (
                    <List.Icon {...props} icon={selected ? 'check-circle' : 'home-city-outline'} />
                  )}
                  style={styles.item}
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${o.apartmentName}, block ${o.blockName}, ${describeScope(o)}`}
                  testID={`scope-${o.blockId}`}
                />
              );
            })}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <DialogButton onPress={onDismiss}>Close</DialogButton>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
