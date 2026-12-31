import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useStyles } from '@/theme/useAppTheme';

/** Keeps a notice above the top bar in the same centred column as the screens. */
export function NoticeBar({ children }: { children: ReactNode }) {
  const s = useStyles((t) => ({
    bar: {
      width: '100%',
      maxWidth: t.tokens.layout.maxWidth,
      alignSelf: 'center',
      paddingHorizontal: t.tokens.spacing.lg,
    },
  }));
  return <View style={s.bar}>{children}</View>;
}
