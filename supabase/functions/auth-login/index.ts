// Supabase Edge Function: auth-login
// Secure server-side login supporting email OR username without exposing account enumeration (PRD 7.1 & 10.3).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Simple in-memory per-isolate rate limiter (complemented by Supabase Auth & WAF rate limits)
const attempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now > entry.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 10) return false;
  entry.count += 1;
  return true;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { identifier, password } = await req.json();
    const cleanIdentifier = typeof identifier === 'string' ? identifier.trim().toLowerCase() : '';
    const clientIp = req.headers.get('x-forwarded-for') ?? 'unknown';

    if (!checkRateLimit(`${clientIp}:${cleanIdentifier}`)) {
      return new Response(
        JSON.stringify({ error: 'Terlalu banyak percobaan login. Silakan tunggu beberapa saat.' }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!cleanIdentifier || typeof password !== 'string' || password.length < 6) {
      return new Response(
        JSON.stringify({ error: 'Email/username atau password salah.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const authClient = createClient(supabaseUrl, anonKey);

    let resolvedEmail = cleanIdentifier;

    if (!cleanIdentifier.includes('@')) {
      const { data: profile } = await adminClient
        .from('profiles')
        .select('email')
        .eq('username_normalized', cleanIdentifier)
        .maybeSingle();

      if (!profile?.email) {
        // Uniform error message to prevent username enumeration
        return new Response(
          JSON.stringify({ error: 'Email/username atau password salah.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      resolvedEmail = profile.email;
    }

    const { data, error } = await authClient.auth.signInWithPassword({
      email: resolvedEmail,
      password,
    });

    if (error || !data.session) {
      await adminClient.from('audit_logs').insert({
        actor_id: null,
        actor_role: 'anonymous',
        action: 'auth.login_failed',
        target_type: 'auth',
        metadata: { identifier_type: cleanIdentifier.includes('@') ? 'email' : 'username' },
      });

      return new Response(
        JSON.stringify({ error: 'Email/username atau password salah.' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    await adminClient.from('audit_logs').insert({
      actor_id: data.user.id,
      actor_role: 'user',
      action: 'auth.login_success',
      target_type: 'auth',
      target_id: data.user.id,
      metadata: { method: cleanIdentifier.includes('@') ? 'email' : 'username' },
    });

    return new Response(
      JSON.stringify({ session: data.session, user: data.user }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch {
    return new Response(
      JSON.stringify({ error: 'Permintaan tidak valid.' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
