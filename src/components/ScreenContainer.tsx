import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { useStyles } from '@/theme/useAppTheme';

/** Page background with the content centred in a column of at most the design width. */
export function ScreenContainer({ children, scroll }: { children: ReactNode; scroll?: boolean }) {
  const s = useStyles((t) => ({
    page: { flex: 1, backgroundColor: t.tokens.colors.background },
    column: { flex: 1, width: '100%', maxWidth: t.tokens.layout.maxWidth, alignSelf: 'center' },
    scroll: { flexGrow: 1 },
  }));
  return (
    <View style={s.page} testID="screen-container">
      <View style={s.column} testID="screen-column">
        {scroll ? <ScrollView contentContainerStyle={s.scroll}>{children}</ScrollView> : children}
      </View>
    </View>
  );
}
