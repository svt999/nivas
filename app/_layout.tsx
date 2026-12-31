import { QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { en, registerTranslation } from 'react-native-paper-dates';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MessageProvider } from '@/components/MessageProvider';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { queryClient } from '@/lib/queryClient';
import { darkTheme, lightTheme } from '@/theme';

// Calendar picker labels (DateField uses the en-IN locale key).
registerTranslation('en-IN', en);

/**
 * QueryClientProvider wraps PaperProvider on purpose: Paper renders dialogs, menus and date
 * pickers through its own portal layer, and anything there that loads data needs the query client.
 */
export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <PaperProvider theme={scheme === 'dark' ? darkTheme : lightTheme}>
          <MessageProvider>
            <AuthProvider>
              <StatusBar style="auto" />
              <Slot />
            </AuthProvider>
          </MessageProvider>
        </PaperProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
