import type { ReactNode } from 'react';
import { View } from 'react-native';

import { IconRow } from '@/components/IconRow';
import { StatusChip } from '@/components/StatusChip';
import { useStyles } from '@/theme/useAppTheme';

import type { FlatRow } from '../api';

type Props = {
  flat: FlatRow;
  onPress?: () => void;
  /** Extra chips (invitation status, block admin) shown to admins. */
  chips?: ReactNode;
};

/** One row of the flat list: flat number, owner name and status chips. */
export function FlatListItem({ flat, onPress, chips }: Props) {
  const s = useStyles(() => ({ chips: { flexDirection: 'row', flexWrap: 'wrap' } }));
  return (
    <IconRow
      icon="home"
      label={flat.flat_number}
      meta={flat.owner_name}
      extra={
        !flat.is_active || chips ? (
          <View style={s.chips}>
            {!flat.is_active ? <StatusChip label="Inactive" tone="warn" /> : null}
            {chips}
          </View>
        ) : undefined
      }
      onPress={onPress}
      accessibilityLabel={`Flat ${flat.flat_number}, ${flat.owner_name}${flat.is_active ? '' : ', inactive'}`}
      testID={`flat-${flat.flat_number}`}
    />
  );
}
