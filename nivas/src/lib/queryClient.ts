import { focusManager, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { errorCode } from './errors';

// A refusal from the server usually means the user's role changed (handover, owner replacement):
// refresh memberships so every screen switches to what the user may do now (T076).
function refreshRolesOnRefusal(error: unknown) {
  const code = errorCode(error);
  if (code === 'NOT_ALLOWED' || code === '42501') {
    void queryClient.invalidateQueries({ queryKey: ['memberships'] });
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: refreshRolesOnRefusal }),
  mutationCache: new MutationCache({ onError: refreshRolesOnRefusal }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
    mutations: {
      retry: 0,
    },
  },
});

// On Android/iOS, treat returning to the app like a browser tab regaining focus, so stale data
// (including memberships) is refetched. The web already does this through visibilitychange.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));
}
