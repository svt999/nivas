// Extends Jest with React Native Testing Library matchers.
import '@testing-library/react-native/matchers';

// AsyncStorage has no native module in Jest.
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The calendar modal is replaced by a small stand-in: while open it shows a text box labelled
// "<label> calendar". Entering "YYYY-MM-DD" there confirms that day, but only if it is a real
// date inside validRange, exactly like the real picker (out-of-range days cannot be chosen).
jest.mock('react-native-paper-dates', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const React = require('react');
  const { TextInput } = require('react-native');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return {
    en: {},
    registerTranslation: () => undefined,
    DatePickerModal: ({
      visible,
      label,
      validRange,
      onConfirm,
    }: {
      visible: boolean;
      label?: string;
      validRange?: { startDate?: Date; endDate?: Date };
      onConfirm: (p: { date: Date | undefined }) => void;
    }) => {
      if (!visible) return null;
      return React.createElement(TextInput, {
        accessibilityLabel: `${label ?? 'Date'} calendar`,
        onSubmitEditing: (e: { nativeEvent: { text: string } }) => {
          const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.nativeEvent.text);
          if (!m) return;
          const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
          if (date.getMonth() !== Number(m[2]) - 1) return;
          if (validRange?.startDate && day(date) < day(validRange.startDate)) return;
          if (validRange?.endDate && day(date) > day(validRange.endDate)) return;
          onConfirm({ date });
        },
      });
    },
  };
});

// Tests never talk to a real backend; individual tests mock '@/lib/supabase' as needed.
process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
