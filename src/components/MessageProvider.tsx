import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { FieldValues, UseFormHandleSubmit } from 'react-hook-form';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppMessage, type MessageType } from '@/components/AppMessage';
import { useStyles } from '@/theme/useAppTheme';

export type ShownMessage = { type: MessageType; text: string };
type Entry = ShownMessage & { id: number };
type Messages = {
  /** Shows the result of an action below the top bar. It survives moving to another screen. */
  show: (message: ShownMessage) => void;
  /** Closes the message with this text, for example an earlier error when a form is sent again. */
  clear: (text: string) => void;
};

const MessageContext = createContext<Messages | null>(null);

/** Messages stack. The same text shows once, and a new success replaces an older success only. */
export function addMessage(list: Entry[], message: ShownMessage, id: number): Entry[] {
  const kept = list.filter(
    (m) => m.text !== message.text && !(message.type === 'success' && m.type === 'success'),
  );
  return [...kept, { ...message, id }];
}

export function MessageProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ next: number; list: Entry[] }>({ next: 1, list: [] });
  const insets = useSafeAreaInsets();
  const s = useStyles((t) => ({
    layer: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
    column: {
      width: '100%',
      maxWidth: t.tokens.layout.maxWidth,
      paddingHorizontal: t.tokens.spacing.lg,
    },
    below: { marginTop: t.tokens.size.topBar },
  }));

  const show = useCallback((message: ShownMessage) => {
    setState((v) => ({ next: v.next + 1, list: addMessage(v.list, message, v.next) }));
  }, []);
  const clear = useCallback((text: string) => {
    setState((v) => ({ ...v, list: v.list.filter((m) => m.text !== text) }));
  }, []);
  const value = useMemo(() => ({ show, clear }), [show, clear]);

  return (
    <MessageContext.Provider value={value}>
      {children}
      <View style={[s.layer, { top: insets.top }]} pointerEvents="box-none">
        <View style={[s.column, s.below]} pointerEvents="box-none">
          {state.list.map((m) => (
            <HostedMessage key={m.id} message={m} onClose={clear} />
          ))}
        </View>
      </View>
    </MessageContext.Provider>
  );
}

function HostedMessage({ message, onClose }: { message: Entry; onClose: (text: string) => void }) {
  const close = useCallback(() => onClose(message.text), [onClose, message.text]);
  return <AppMessage type={message.type} text={message.text} onClose={close} />;
}

export const CHECK_FIELDS = 'Check the highlighted fields.';

/**
 * Wraps a form's handleSubmit: invalid fields also give an error message, which closes once the
 * form is valid. Forms in dialogs keep the errors under the fields only.
 */
export function useFormSubmit<F extends FieldValues, T>(
  handleSubmit: UseFormHandleSubmit<F, T>,
): UseFormHandleSubmit<F, T> {
  const { show, clear } = useMessages();
  return (onValid, onInvalid) =>
    handleSubmit(
      (values, event) => {
        clear(CHECK_FIELDS);
        return onValid(values, event);
      },
      (errors, event) => {
        show({ type: 'error', text: CHECK_FIELDS });
        return onInvalid?.(errors, event);
      },
    );
}

export function useMessages(): Messages {
  const value = useContext(MessageContext);
  if (!value) throw new Error('useMessages needs MessageProvider');
  return value;
}
