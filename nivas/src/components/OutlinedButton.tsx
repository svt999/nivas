import { Button, type ButtonProps } from 'react-native-paper';

import { useAppTheme, useStyles } from '@/theme/useAppTheme';

/** Full-width secondary button outlined in the primary colour. */
export function OutlinedButton({
  style,
  contentStyle,
  labelStyle,
  ...rest
}: Omit<ButtonProps, 'mode'>) {
  const { tokens } = useAppTheme();
  const s = useStyles((t) => ({
    button: {
      marginVertical: t.tokens.spacing.xs,
      borderRadius: t.tokens.radius.button,
      borderColor: t.tokens.colors.primary,
      borderWidth: t.tokens.size.border,
    },
    content: { minHeight: t.tokens.touch.min },
    label: { ...t.tokens.type.label },
  }));
  return (
    <Button
      mode="outlined"
      textColor={tokens.colors.primary}
      style={[s.button, style]}
      contentStyle={[s.content, contentStyle]}
      labelStyle={[s.label, labelStyle]}
      {...rest}
    />
  );
}
