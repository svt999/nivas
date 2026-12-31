import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MessageProvider } from '@/components/MessageProvider';
import { lightTheme } from '@/theme';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/**
 * Picks a day in a DateField through its calendar (see the react-native-paper-dates mock in
 * jest.setup.ts). Days outside the field's allowed range are ignored, as in the real picker.
 */
export async function pickDate(label: string, isoDate: string) {
  await fireEvent.press(screen.getByLabelText(new RegExp(`^${label}\\. `)));
  await fireEvent(screen.getByLabelText(`${label} calendar`), 'submitEditing', {
    nativeEvent: { text: isoDate },
  });
}

/** Renders UI inside the same providers the app uses (Paper theme, safe area, React Query). */
export function renderWithProviders(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}>
        <PaperProvider theme={lightTheme}>
          <MessageProvider>{ui}</MessageProvider>
        </PaperProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}
