import { Button, type ButtonProps } from 'react-native-paper';

import { useStyles } from '@/theme/useAppTheme';

/** Dialog action button with a 48 px minimum tap target (Principle X). */
export function DialogButton({ contentStyle, labelStyle, ...rest }: ButtonProps) {
  const s = useStyles((t) => ({
    content: { minHeight: t.tokens.touch.min, minWidth: t.tokens.touch.min + t.tokens.spacing.xl },
    label: { ...t.tokens.type.body },
  }));
  return (
    <Button contentStyle={[s.content, contentStyle]} labelStyle={[s.label, labelStyle]} {...rest} />
  );
}
