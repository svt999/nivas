import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Icon, IconButton, Text } from 'react-native-paper';

import { DialogButton } from '@/components/DialogButton';
import { useAppTheme, useStyles } from '@/theme/useAppTheme';

export type MessageType = 'success' | 'warning' | 'error' | 'info';

/** Success messages close by themselves after this time (spec FR-027). */
export const SUCCESS_CLOSE_MS = 4000;

const LOOK = {
  success: { icon: 'check-circle', label: 'Success', color: 'ok', background: 'okBackground' },
  warning: { icon: 'alert', label: 'Warning', color: 'warn', background: 'warnBackground' },
  error: { icon: 'close-circle', label: 'Error', color: 'bad', background: 'badBackground' },
  info: { icon: 'information', label: 'Information', color: 'info', background: 'infoBackground' },
} as const;

/** The icon and colours of a message type, shared with FieldMessage. */
export function useMessageLook(type: MessageType) {
  const { colors } = useAppTheme().tokens;
  const look = LOOK[type];
  return {
    icon: look.icon,
    label: look.label,
    color: colors[look.color],
    background: colors[look.background],
  };
}

type Props = {
  type: MessageType;
  /** Bold first line, for notices that are part of the screen. */
  title?: string;
  /** Nothing is shown without text. */
  text?: string | null;
  /** Called when the message closes, by hand or after 4 seconds for success. */
  onClose?: () => void;
  /** False for a notice that is part of the screen. */
  closable?: boolean;
  action?: { label: string; onPress: () => void; disabled?: boolean; testID?: string };
  /** Extra content such as a time left or two buttons. */
  children?: ReactNode;
  testID?: string;
  /** testID for the message text alone, without the icon. */
  textTestID?: string;
};

/** The one message design of the app: an icon, plain text and a colour for each type. */
export function AppMessage({
  type,
  title,
  text,
  onClose,
  closable = true,
  action,
  children,
  testID,
  textTestID,
}: Props) {
  const look = useMessageLook(type);
  const [closedText, setClosedText] = useState<string | null>(null);
  // A message that was cleared and comes back is new, so it shows again.
  if (!text && closedText !== null) setClosedText(null);
  const visible = !!text && closedText !== text;

  const s = useStyles((t) => ({
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: t.tokens.radius.button,
      borderWidth: t.tokens.size.border,
      paddingLeft: t.tokens.spacing.md,
      marginVertical: t.tokens.spacing.xs,
      minHeight: t.tokens.touch.min,
    },
    content: {
      flex: 1,
      paddingVertical: t.tokens.spacing.sm,
      paddingHorizontal: t.tokens.spacing.sm,
    },
    title: { ...t.tokens.type.body, color: t.tokens.colors.text, fontWeight: '700' },
    text: { ...t.tokens.type.body, color: t.tokens.colors.text },
    action: { alignItems: 'flex-start' },
    close: { width: t.tokens.touch.min, height: t.tokens.touch.min, margin: 0 },
  }));
  const { size } = useAppTheme().tokens;

  const close = () => {
    if (text) setClosedText(text);
    onClose?.();
  };
  // Kept in a ref so that a parent re-rendering does not restart the 4 seconds.
  const latestClose = useRef(onClose);
  useEffect(() => {
    latestClose.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (type !== 'success' || !visible || !closable) return;
    const timer = setTimeout(() => {
      setClosedText(text ?? null);
      latestClose.current?.();
    }, SUCCESS_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [type, visible, closable, text]);

  if (!visible) return null;
  const urgent = type === 'error' || type === 'warning';
  return (
    <View
      style={[s.box, { backgroundColor: look.background, borderColor: look.color }]}
      role={urgent ? 'alert' : 'status'}
      accessibilityLiveRegion={urgent ? 'assertive' : 'polite'}
      testID={testID ?? `message-${type}`}
    >
      <View accessible accessibilityRole="image" accessibilityLabel={`${look.label}:`}>
        <Icon source={look.icon} size={size.icon} color={look.color} />
      </View>
      <View style={s.content}>
        {title ? <Text style={s.title}>{title}</Text> : null}
        <Text style={s.text} testID={textTestID}>
          {text}
        </Text>
        {children}
        {action ? (
          <View style={s.action}>
            <DialogButton
              onPress={action.onPress}
              disabled={action.disabled}
              testID={action.testID}
            >
              {action.label}
            </DialogButton>
          </View>
        ) : null}
      </View>
      {closable ? (
        <IconButton
          icon="close"
          size={size.icon}
          accessibilityLabel="Close message"
          onPress={close}
          style={s.close}
          testID={`${testID ?? `message-${type}`}-close`}
        />
      ) : null}
    </View>
  );
}
