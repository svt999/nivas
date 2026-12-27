// Deno entry for the send-staff-invite Edge Function. Holds the service-role key server-side.
// Logic lives in handler.ts (unit-tested with Jest in __tests__/functions/).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { handleSendStaffInvite, type PreparedStaffInvitation } from './handler.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json(405, { error: 'METHOD_NOT_ALLOWED' });

  const authorization = req.headers.get('Authorization');
  if (!authorization) return json(401, { error: 'NOT_SIGNED_IN' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const appUrl = Deno.env.get('APP_URL') ?? 'http://localhost:8081';

  const asCaller = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const service = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    body = null;
  }

  const result = await handleSendStaffInvite(body, {
    appUrl,
    prepareInvitation: async (invitationId) => {
      const { data, error } = await asCaller
        .rpc('prepare_staff_invitation', { p_invitation_id: invitationId })
        .single<PreparedStaffInvitation>();
      return { data, error };
    },
    inviteNewUser: async (email, redirectTo, data) => {
      const { error } = await service.auth.admin.inviteUserByEmail(email, { redirectTo, data });
      return { error };
    },
    sendMagicLink: async (email, redirectTo) => {
      const { error } = await service.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
      });
      return { error };
    },
    log: (message, detail) => console.error(message, detail),
  });

  return json(result.status, result.body);
});
