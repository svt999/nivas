import { zodResolver } from '@hookform/resolvers/zod';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Platform, ScrollView } from 'react-native';
import { Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';

import { AppMessage } from '@/components/AppMessage';
import { FormField } from '@/components/FormField';
import { useFormSubmit } from '@/components/MessageProvider';
import { OutlinedButton } from '@/components/OutlinedButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SummaryCard } from '@/components/SummaryCard';
import { supabase } from '@/lib/supabase';
import { useStyles } from '@/theme/useAppTheme';

const schema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string(),
  code: z.string(),
});
type Form = z.input<typeof schema>;

function redirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin;
  return Linking.createURL('/');
}

export default function SignInScreen() {
  const {
    control,
    handleSubmit: submitForm,
    formState,
    getValues,
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', code: '' },
  });
  const handleSubmit = useFormSubmit(submitForm);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const s = useStyles((t) => ({
    safe: { flex: 1, backgroundColor: t.tokens.colors.background },
    content: { padding: t.tokens.spacing.lg, gap: t.tokens.spacing.md },
    sent: { ...t.tokens.type.title, color: t.tokens.colors.text },
    body: { ...t.tokens.type.bodyLarge, color: t.tokens.colors.text },
  }));

  const signInWithPassword = handleSubmit(async (values) => {
    setError(null);
    if (!values.password) {
      setError('Enter your password, or use an email code instead.');
      return;
    }
    const { error: e } = await supabase.auth.signInWithPassword({
      email: schema.parse(values).email,
      password: values.password,
    });
    if (e) setError('Wrong email or password. You can also sign in with an email code.');
  });

  // shouldCreateUser: invited owners can sign in within 7 days and claim their flat (research R9).
  const sendCode = handleSubmit(async (values) => {
    setError(null);
    const email = schema.parse(values).email;
    const { error: e } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectUrl(), shouldCreateUser: true },
    });
    if (e) setError("We couldn't send the code. Please try again in a minute.");
    else setSentTo(email);
  });

  const verifyCode = async () => {
    setError(null);
    const token = getValues('code').replace(/\s/g, '');
    if (!/^\d{6,8}$/.test(token)) {
      setError('Enter the code from the email.');
      return;
    }
    const { error: e } = await supabase.auth.verifyOtp({
      email: sentTo ?? '',
      token,
      type: 'email',
    });
    if (e) setError('That code is wrong or has expired. Ask for a new one.');
  };

  // Google sign-in is parked until SSO is configured (research R20).
  // const google = async () => {
  //   setError(null);
  //   const { error: e } = await supabase.auth.signInWithOAuth({
  //     provider: 'google',
  //     options: { redirectTo: redirectUrl() },
  //   });
  //   if (e) setError("Google sign-in isn't available right now.");
  // };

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
              <Text style={s.body}>We sent a code to {sentTo}. Enter it below to sign in.</Text>
              <FormField
                control={control}
                name="code"
                label="Code from the email"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                maxLength={8}
              />
              <PrimaryButton onPress={() => void verifyCode()} testID="verify-code">
                Verify and sign in
              </PrimaryButton>
              <OutlinedButton onPress={() => void sendCode()} testID="resend-code">
                Send a new code
              </OutlinedButton>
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
              <FormField
                control={control}
                name="password"
                label="Password"
                autoCapitalize="none"
                autoComplete="current-password"
                secureTextEntry
              />
              <PrimaryButton
                onPress={() => void signInWithPassword()}
                loading={formState.isSubmitting}
                disabled={formState.isSubmitting}
                testID="sign-in-password"
              >
                Sign in
              </PrimaryButton>
              <OutlinedButton
                onPress={() => void sendCode()}
                disabled={formState.isSubmitting}
                testID="send-code"
              >
                Email me a code instead
              </OutlinedButton>
              {/* Google sign-in button parked until SSO is configured. */}
            </>
          )}
          <AppMessage
            type="error"
            text={error}
            onClose={() => setError(null)}
            testID="sign-in-error"
          />
        </ScrollView>
      </ScreenContainer>
    </SafeAreaView>
  );
}
