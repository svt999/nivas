import { Button, type ButtonProps } from 'react-native-paper';

import { useStyles } from '@/theme/useAppTheme';

/** Full-width filled button for the main action on a screen (12 px radius, at least 48 px high). */
export function PrimaryButton({
  style,
  contentStyle,
  labelStyle,
  ...rest
}: Omit<ButtonProps, 'mode'>) {
  const s = useStyles((t) => ({
    button: { marginVertical: t.tokens.spacing.xs, borderRadius: t.tokens.radius.button },
    content: { minHeight: t.tokens.touch.min },
    label: { ...t.tokens.type.label },
  }));
  return (
    <Button
      mode="contained"
      style={[s.button, style]}
      contentStyle={[s.content, contentStyle]}
      labelStyle={[s.label, labelStyle]}
      {...rest}
    />
  );
}
