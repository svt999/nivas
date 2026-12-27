import { Button, type ButtonProps } from 'react-native-paper';

import { useStyles } from '@/theme/useAppTheme';

import { OutlinedButton } from './OutlinedButton';
import { PrimaryButton } from './PrimaryButton';

/** Kept so existing imports work: contained is the primary button, outlined the outlined one. */
export function BigButton({
  mode = 'contained',
  style,
  contentStyle,
  labelStyle,
  ...rest
}: ButtonProps) {
  const s = useStyles((t) => ({
    button: { marginVertical: t.tokens.spacing.xs, borderRadius: t.tokens.radius.button },
    content: { minHeight: t.tokens.touch.min },
    label: { ...t.tokens.type.label },
  }));
  if (mode === 'contained') {
    return (
      <PrimaryButton style={style} contentStyle={contentStyle} labelStyle={labelStyle} {...rest} />
    );
  }
  if (mode === 'outlined') {
    return (
      <OutlinedButton style={style} contentStyle={contentStyle} labelStyle={labelStyle} {...rest} />
    );
  }
  return (
    <Button
      mode={mode}
      style={[s.button, style]}
      contentStyle={[s.content, contentStyle]}
      labelStyle={[s.label, labelStyle]}
      {...rest}
    />
  );
}
