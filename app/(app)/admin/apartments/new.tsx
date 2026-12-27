import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { DetailCard } from '@/components/DetailCard';
import { useTopBar } from '@/components/TopBarContext';
import { useCreateApartment } from '@/features/platform/api';
import { ApartmentForm } from '@/features/platform/components/ApartmentForm';
import { userMessage } from '@/lib/errors';
import { useStyles } from '@/theme/useAppTheme';

/** Super admin: add an apartment and invite its admin (US1). The database enforces the role. */
export default function NewApartmentScreen() {
  const router = useRouter();
  const create = useCreateApartment();
  const [error, setError] = useState<string | null>(null);
  useTopBar({ title: 'Add apartment' });
  const s = useStyles((t) => ({
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
  }));

  return (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <DetailCard>
        <ApartmentForm
          submitting={create.isPending}
          serverError={error}
          onSubmit={async (values) => {
            setError(null);
            try {
              await create.mutateAsync(values);
              router.replace('/admin');
            } catch (e) {
              setError(userMessage(e));
            }
          }}
        />
      </DetailCard>
    </ScrollView>
  );
}
