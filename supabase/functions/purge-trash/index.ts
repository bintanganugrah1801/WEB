// Supabase Edge Function: purge-trash
// Scheduled cleanup for soft-deleted records past 30-day retention (FR-TRASH / BR-11).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get('TRASH_PURGE_CRON_SECRET');
  const providedSecret = req.headers.get('x-cron-secret');

  if (!cronSecret || providedSecret !== cronSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  const { data, error } = await adminClient.rpc('purge_expired_trash');
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  await adminClient.from('audit_logs').insert({
    actor_id: null,
    actor_role: 'system',
    action: 'system.purge_expired_trash',
    target_type: 'trash_records',
    metadata: { purged_count: data ?? 0 },
  });

  return new Response(JSON.stringify({ purged: data ?? 0 }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
