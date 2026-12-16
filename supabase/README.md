# Supabase Setup — Kalkulasi Listrik

Dokumen ini menjelaskan cara menyiapkan backend Supabase sesuai PRD v1.0.

## 1. Migrasi Database
Jalankan file migrasi secara berurutan di SQL Editor Supabase atau melalui Supabase CLI (`supabase db push`):
1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_catalog_and_config_seed.sql`

## 2. Membuat Admin Pertama (Manual — FR-AUTH-11)
Admin pertama **tidak boleh** dibuat melalui halaman registrasi publik.
1. Daftarkan akun melalui Supabase Auth Dashboard (Authentication -> Users -> Add user) dengan email terverifikasi.
2. Jalankan SQL berikut di SQL Editor dengan mengganti `<ADMIN_UUID>`:
```sql
UPDATE public.profiles
SET status = 'active', approved_at = timezone('utc', now())
WHERE id = '<ADMIN_UUID>';

UPDATE public.user_roles
SET role = 'admin', assigned_at = timezone('utc', now())
WHERE user_id = '<ADMIN_UUID>';
```

## 3. Edge Functions
Deploy Edge Functions:
- `supabase functions deploy auth-login`
- `supabase functions deploy admin-actions`
- `supabase functions deploy purge-trash`

Set secret untuk cron cleanup:
- `supabase secrets set TRASH_PURGE_CRON_SECRET=<random-secret>`

## 4. Environment Variable Frontend (Vercel / Lokal)
Salin `.env.example` menjadi `.env`:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

**Penting:** Jangan pernah menaruh `SUPABASE_SERVICE_ROLE_KEY` di frontend atau file `.env` publik.
