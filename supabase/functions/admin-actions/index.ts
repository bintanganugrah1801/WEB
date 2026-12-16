// Supabase Edge Function: admin-actions
// Server-side validation for sensitive administrative operations (FR-ADM-08, FR-ADM-09, FR-ADM-12).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Verify caller has active admin role
    const { data: roleRow } = await adminClient
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single();
    const { data: adminProfile } = await adminClient
      .from('profiles')
      .select('status')
      .eq('id', user.id)
      .single();

    if (roleRow?.role !== 'admin' || adminProfile?.status !== 'active') {
      return new Response(JSON.stringify({ error: 'Forbidden: Admin access required' }), { status: 403, headers: corsHeaders });
    }

    const { action, targetUserId, reason, requestId } = await req.json();

    if (targetUserId === user.id && (action === 'suspend_user' || action === 'reject_user')) {
      return new Response(JSON.stringify({ error: 'Admin tidak dapat menonaktifkan akun sendiri.' }), { status: 400, headers: corsHeaders });
    }

    if (action === 'approve_user') {
      await adminClient.from('profiles').update({
        status: 'active',
        approved_by: user.id,
        approved_at: new Date().toISOString(),
        status_reason: reason ?? 'Disetujui Admin',
      }).eq('id', targetUserId);
    } else if (action === 'reject_user') {
      await adminClient.from('profiles').update({
        status: 'rejected',
        status_reason: reason ?? 'Ditolak Admin',
      }).eq('id', targetUserId);
    } else if (action === 'suspend_user') {
      if (!reason || String(reason).trim().length < 3) {
        return new Response(JSON.stringify({ error: 'Alasan penonaktifan wajib diisi.' }), { status: 400, headers: corsHeaders });
      }
      await adminClient.from('profiles').update({
        status: 'suspended',
        status_reason: String(reason).trim(),
      }).eq('id', targetUserId);
    } else if (action === 'activate_user') {
      await adminClient.from('profiles').update({
        status: 'active',
        status_reason: reason ?? 'Diaktifkan kembali oleh Admin',
      }).eq('id', targetUserId);
    } else if (action === 'process_deletion_request') {
      await adminClient.from('deletion_requests').update({
        status: 'completed',
        processed_by: user.id,
        processed_notes: reason ?? 'Diproses sesuai prosedur penghapusan akun',
        processed_at: new Date().toISOString(),
      }).eq('id', requestId);

      await adminClient.from('profiles').update({
        status: 'closed',
        status_reason: 'Akun ditutup berdasarkan permintaan pemilik akun',
      }).eq('id', targetUserId);
    } else {
      return new Response(JSON.stringify({ error: 'Aksi tidak dikenal.' }), { status: 400, headers: corsHeaders });
    }

    await adminClient.from('audit_logs').insert({
      actor_id: user.id,
      actor_role: 'admin',
      action: `admin.${action}`,
      target_type: 'account',
      target_id: targetUserId ?? requestId,
      metadata: { reason: reason ?? null },
    });

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
