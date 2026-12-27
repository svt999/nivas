// Temporary sign-in screen (T020). Feature 1 replaces it with the full sign-in flow.
import { zodResolver } from '@hookform/resolvers/zod';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Platform, ScrollView } from 'react-native';
import { Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';

import { FormError } from '@/components/FormError';
import { FormField } from '@/components/FormField';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SummaryCard } from '@/components/SummaryCard';
import { supabase } from '@/lib/supabase';
import { useStyles } from '@/theme/useAppTheme';

const schema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
});
type Form = z.input<typeof schema>;

function redirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin;
  return Linking.createURL('/');
}

export default function SignInScreen() {
  const { control, handleSubmit, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const s = useStyles((t) => ({
    safe: { flex: 1, backgroundColor: t.tokens.colors.background },
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    sent: { ...t.tokens.type.title, color: t.tokens.colors.text },
    body: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text },
  }));

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const email = schema.parse(values).email;
    // shouldCreateUser: invited owners whose email link expired can still sign in within 7 days
    // and claim their flat (research R9).
    const { error: e } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectUrl(), shouldCreateUser: true },
    });
    if (e) setError("We couldn't send the link. Please try again in a minute.");
    else setSentTo(email);
  });

  const google = async () => {
    setError(null);
    const { error: e } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectUrl() },
    });
    if (e) setError("Google sign-in isn't available right now.");
  };

  return (
    <SafeAreaView style={s.safe}>
      <ScreenContainer>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <SummaryCard
            label="Welcome"
            amount="Nivas"
            caption="Apartment maintenance, water and payments."
          />

          {sentTo ? (
            <>
              <Text style={s.sent}>Check your email</Text>
              <Text style={s.body}>
                We sent a sign-in link to {sentTo}. Open it on this device to continue.
              </Text>
              <OutlinedButton onPress={() => setSentTo(null)}>Use a different email</OutlinedButton>
            </>
          ) : (
            <>
              <FormField
                control={control}
                name="email"
                label="Email address"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
              />
              <PrimaryButton
                onPress={() => void onSubmit()}
                loading={formState.isSubmitting}
                disabled={formState.isSubmitting}
              >
                Send me a sign-in link
              </PrimaryButton>
              {Platform.OS === 'web' ? (
                <OutlinedButton icon="google" onPress={google}>
                  Sign in with Google
                </OutlinedButton>
              ) : null}
            </>
          )}
          <FormError message={error} testID="sign-in-error" />
        </ScrollView>
      </ScreenContainer>
    </SafeAreaView>
  );
}
