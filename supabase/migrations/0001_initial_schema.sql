-- Kalkulasi Listrik — Initial PostgreSQL & RLS Schema Migration
-- Compliant with PRD v1.0 (Sections 8, 9, 10)
-- All timestamps stored in UTC (timestamptz). Financial & kWh values use numeric.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. ENUMS
-- ============================================================================
DO $$ BEGIN
  CREATE TYPE public.account_status AS ENUM (
    'pending_email_verification',
    'pending_approval',
    'active',
    'rejected',
    'suspended',
    'deletion_requested',
    'closed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('user', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.customer_type AS ENUM ('prabayar', 'pascabayar');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.reading_source AS ENUM ('manual', 'ocr', 'rollover');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.calculation_type AS ENUM (
    'meter_kwh',
    'appliance_watt',
    'multi_appliance',
    'token_pln'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- 2. CORE IDENTITY & ROLE TABLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  username_normalized text GENERATED ALWAYS AS (lower(trim(username))) STORED,
  display_name text NOT NULL,
  email text NOT NULL,
  status public.account_status NOT NULL DEFAULT 'pending_email_verification',
  status_reason text,
  approved_by uuid REFERENCES auth.users(id),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT profiles_username_unique UNIQUE (username_normalized),
  CONSTRAINT profiles_username_format CHECK (username ~ '^[a-zA-Z0-9._-]{3,32}$')
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'user',
  assigned_by uuid REFERENCES auth.users(id),
  assigned_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  theme text NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark', 'light')),
  timezone text NOT NULL DEFAULT 'Asia/Makassar',
  anomaly_threshold_pct numeric(5,2) NOT NULL DEFAULT 25.00 CHECK (anomaly_threshold_pct >= 5 AND anomaly_threshold_pct <= 200),
  in_app_reminders boolean NOT NULL DEFAULT true,
  web_push_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- 3. HELPER SECURITY FUNCTIONS (NON-RECURSIVE)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_admin(check_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = check_user_id
      AND ur.role = 'admin'
      AND p.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_account(check_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = check_user_id
      AND p.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

-- Trigger when user signs up in Supabase Auth:
-- Always assigns role = 'user' (FR-AUTH-12 / BR-14), never trusts client role metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  raw_username text;
  raw_display_name text;
BEGIN
  raw_username := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'username'), ''),
    'user_' || replace(left(NEW.id::text, 8), '-', '')
  );
  raw_display_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'display_name'), ''),
    raw_username
  );

  INSERT INTO public.profiles (id, username, display_name, email, status)
  VALUES (
    NEW.id,
    raw_username,
    raw_display_name,
    COALESCE(NEW.email, ''),
    CASE
      WHEN NEW.email_confirmed_at IS NOT NULL THEN 'pending_approval'::public.account_status
      ELSE 'pending_email_verification'::public.account_status
    END
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Promote status from pending_email_verification -> pending_approval once email is confirmed
CREATE OR REPLACE FUNCTION public.handle_user_email_confirmed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    UPDATE public.profiles
    SET status = 'pending_approval',
        updated_at = timezone('utc', now())
    WHERE id = NEW.id
      AND status = 'pending_email_verification';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_user_email_confirmed();

-- ============================================================================
-- 4. GLOBAL / CATALOG / TARIFF TABLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.power_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  va_capacity integer,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.tariffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  power_group_id uuid NOT NULL REFERENCES public.power_groups(id) ON DELETE RESTRICT,
  customer_type public.customer_type NOT NULL,
  name text NOT NULL,
  is_custom boolean NOT NULL DEFAULT false,
  owner_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT tariffs_custom_owner_chk CHECK (
    (is_custom = false AND owner_user_id IS NULL) OR
    (is_custom = true AND owner_user_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.tariff_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tariff_id uuid NOT NULL REFERENCES public.tariffs(id) ON DELETE CASCADE,
  version_number integer NOT NULL DEFAULT 1,
  rate_per_kwh numeric(14,4) NOT NULL CHECK (rate_per_kwh >= 0),
  effective_from timestamptz NOT NULL,
  effective_to timestamptz,
  source_reference text NOT NULL,
  verified_at timestamptz,
  notes text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT tariff_versions_dates_chk CHECK (effective_to IS NULL OR effective_to > effective_from),
  CONSTRAINT tariff_versions_unique_ver UNIQUE (tariff_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.tariff_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tariff_version_id uuid NOT NULL REFERENCES public.tariff_versions(id) ON DELETE CASCADE,
  name text NOT NULL,
  component_type text NOT NULL CHECK (component_type IN ('percentage', 'fixed')),
  value numeric(14,4) NOT NULL CHECK (value >= 0),
  applies_to text NOT NULL DEFAULT 'energy' CHECK (applies_to IN ('energy', 'total', 'token')),
  region text,
  source_reference text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.appliance_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL,
  default_wattage numeric(10,2) NOT NULL CHECK (default_wattage > 0),
  default_hours_per_day numeric(5,2) NOT NULL DEFAULT 4 CHECK (default_hours_per_day >= 0 AND default_hours_per_day <= 24),
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.app_config (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- 5. PRIVATE USER DOMAIN TABLES (STRICTLY ISOLATED BY USER_ID + RLS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.houses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text,
  notes text,
  is_default boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.electricity_meters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id uuid NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  meter_identifier text NOT NULL,
  label text NOT NULL,
  customer_type public.customer_type NOT NULL DEFAULT 'prabayar',
  power_group_id uuid REFERENCES public.power_groups(id) ON DELETE SET NULL,
  max_digits integer NOT NULL DEFAULT 6 CHECK (max_digits BETWEEN 4 AND 10),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.appliances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  house_id uuid NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  catalog_id uuid REFERENCES public.appliance_catalog(id) ON DELETE SET NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'Umum',
  wattage numeric(10,2) NOT NULL CHECK (wattage > 0),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  hours_per_day numeric(5,2) NOT NULL DEFAULT 1 CHECK (hours_per_day >= 0 AND hours_per_day <= 24),
  days_per_month integer NOT NULL DEFAULT 30 CHECK (days_per_month BETWEEN 1 AND 31),
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.meter_readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  meter_id uuid NOT NULL REFERENCES public.electricity_meters(id) ON DELETE CASCADE,
  reading_value numeric(14,3) NOT NULL CHECK (reading_value >= 0),
  reading_at timestamptz NOT NULL,
  source public.reading_source NOT NULL DEFAULT 'manual',
  ocr_confidence numeric(5,2),
  confirmed_by_user boolean NOT NULL DEFAULT true,
  is_rollover boolean NOT NULL DEFAULT false,
  notes text,
  correction_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.calculations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  house_id uuid NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  meter_id uuid REFERENCES public.electricity_meters(id) ON DELETE SET NULL,
  calculation_type public.calculation_type NOT NULL,
  title text NOT NULL,
  is_estimate boolean NOT NULL DEFAULT true,
  input_snapshot jsonb NOT NULL,
  result_snapshot jsonb NOT NULL,
  tariff_snapshot jsonb NOT NULL,
  formula_version text NOT NULL DEFAULT 'v1.0',
  calculated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.calculation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  calculation_id uuid NOT NULL REFERENCES public.calculations(id) ON DELETE CASCADE,
  appliance_id uuid REFERENCES public.appliances(id) ON DELETE SET NULL,
  name text NOT NULL,
  wattage numeric(10,2) NOT NULL CHECK (wattage > 0),
  quantity integer NOT NULL CHECK (quantity >= 1),
  hours_per_day numeric(5,2) NOT NULL CHECK (hours_per_day >= 0 AND hours_per_day <= 24),
  days_per_month integer NOT NULL CHECK (days_per_month BETWEEN 1 AND 31),
  energy_kwh numeric(14,4) NOT NULL CHECK (energy_kwh >= 0),
  estimated_cost numeric(14,2) NOT NULL CHECK (estimated_cost >= 0)
);

CREATE TABLE IF NOT EXISTS public.reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  house_id uuid REFERENCES public.houses(id) ON DELETE CASCADE,
  title text NOT NULL,
  schedule_config jsonb NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  last_triggered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  subscription_data jsonb NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- 6. TRASH, DELETION REQUESTS, AND APPEND-ONLY AUDIT LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.trash_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('house', 'meter', 'meter_reading', 'appliance', 'calculation')),
  entity_id uuid NOT NULL,
  entity_label text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  deleted_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  expires_at timestamptz NOT NULL DEFAULT (timezone('utc', now()) + interval '30 days'),
  restored_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'completed', 'rejected')),
  reason text,
  processed_by uuid REFERENCES auth.users(id),
  processed_notes text,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role text NOT NULL DEFAULT 'user',
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- 7. INDEXES FOR QUERY PERFORMANCE & PAGINATION (NFR-14)
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_houses_user_active ON public.houses(user_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_meters_house ON public.electricity_meters(house_id, user_id);
CREATE INDEX IF NOT EXISTS idx_appliances_house ON public.appliances(house_id, user_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_readings_meter_date ON public.meter_readings(meter_id, reading_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_calculations_user_house_date ON public.calculations(user_id, house_id, calculated_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_trash_user_expires ON public.trash_records(user_id, expires_at) WHERE restored_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, created_at DESC) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_time ON public.audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tariff_versions_lookup ON public.tariff_versions(tariff_id, effective_from DESC);

-- Updated_at triggers
DROP TRIGGER IF EXISTS trg_profiles_updated ON public.profiles;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS trg_houses_updated ON public.houses;
CREATE TRIGGER trg_houses_updated BEFORE UPDATE ON public.houses FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS trg_meters_updated ON public.electricity_meters;
CREATE TRIGGER trg_meters_updated BEFORE UPDATE ON public.electricity_meters FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS trg_appliances_updated ON public.appliances;
CREATE TRIGGER trg_appliances_updated BEFORE UPDATE ON public.appliances FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS trg_readings_updated ON public.meter_readings;
CREATE TRIGGER trg_readings_updated BEFORE UPDATE ON public.meter_readings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS trg_reminders_updated ON public.reminders;
CREATE TRIGGER trg_reminders_updated BEFORE UPDATE ON public.reminders FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================================================
-- 8. ROW LEVEL SECURITY (RLS) POLICIES — STRICT ISOLATION (NFR-01, BR-02, BR-12)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.power_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tariffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tariff_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tariff_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appliance_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.houses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.electricity_meters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appliances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meter_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calculations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calculation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trash_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES: users read/update own safe display fields; Admin reads operational account list
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND status = (SELECT p.status FROM public.profiles p WHERE p.id = auth.uid())
  );

-- USER ROLES: read own or admin; never self-modified by users (FR-AUTH-12)
CREATE POLICY user_roles_select ON public.user_roles
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

-- USER PREFERENCES: strictly own
CREATE POLICY user_prefs_all_own ON public.user_preferences
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- POWER GROUPS & APPLIANCE CATALOG: readable by active users & admin; writable only by admin
CREATE POLICY power_groups_select ON public.power_groups
  FOR SELECT USING (public.is_active_account() OR public.is_admin());
CREATE POLICY power_groups_admin_write ON public.power_groups
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY appliance_catalog_select ON public.appliance_catalog
  FOR SELECT USING (public.is_active_account() OR public.is_admin());
CREATE POLICY appliance_catalog_admin_write ON public.appliance_catalog
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- TARIFFS: Global tariffs readable by active users & admin; custom tariffs strictly owner-only (even Admin cannot read/modify user custom tariffs)
CREATE POLICY tariffs_select ON public.tariffs
  FOR SELECT USING (
    (is_custom = false AND (public.is_active_account() OR public.is_admin()))
    OR (is_custom = true AND owner_user_id = auth.uid() AND public.is_active_account())
  );
CREATE POLICY tariffs_admin_global_write ON public.tariffs
  FOR ALL USING (is_custom = false AND public.is_admin())
  WITH CHECK (is_custom = false AND public.is_admin());
CREATE POLICY tariffs_user_custom_write ON public.tariffs
  FOR ALL USING (is_custom = true AND owner_user_id = auth.uid() AND public.is_active_account())
  WITH CHECK (is_custom = true AND owner_user_id = auth.uid() AND public.is_active_account());

CREATE POLICY tariff_versions_select ON public.tariff_versions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.tariffs t
      WHERE t.id = tariff_id
        AND (
          (t.is_custom = false AND (public.is_active_account() OR public.is_admin()))
          OR (t.is_custom = true AND t.owner_user_id = auth.uid() AND public.is_active_account())
        )
    )
  );
CREATE POLICY tariff_versions_admin_write ON public.tariff_versions
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.tariffs t WHERE t.id = tariff_id AND t.is_custom = false)
    AND public.is_admin()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.tariffs t WHERE t.id = tariff_id AND t.is_custom = false)
    AND public.is_admin()
  );
CREATE POLICY tariff_versions_user_custom_write ON public.tariff_versions
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.tariffs t WHERE t.id = tariff_id AND t.is_custom = true AND t.owner_user_id = auth.uid())
    AND public.is_active_account()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.tariffs t WHERE t.id = tariff_id AND t.is_custom = true AND t.owner_user_id = auth.uid())
    AND public.is_active_account()
  );

CREATE POLICY tariff_components_select ON public.tariff_components
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.tariff_versions tv
      JOIN public.tariffs t ON t.id = tv.tariff_id
      WHERE tv.id = tariff_version_id
        AND (
          (t.is_custom = false AND (public.is_active_account() OR public.is_admin()))
          OR (t.is_custom = true AND t.owner_user_id = auth.uid() AND public.is_active_account())
        )
    )
  );
CREATE POLICY tariff_components_admin_write ON public.tariff_components
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.tariff_versions tv
      JOIN public.tariffs t ON t.id = tv.tariff_id
      WHERE tv.id = tariff_version_id AND t.is_custom = false
    ) AND public.is_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tariff_versions tv
      JOIN public.tariffs t ON t.id = tv.tariff_id
      WHERE tv.id = tariff_version_id AND t.is_custom = false
    ) AND public.is_admin()
  );

-- APP CONFIG: admin-only write, active users can read public config
CREATE POLICY app_config_select ON public.app_config
  FOR SELECT USING (public.is_active_account() OR public.is_admin());
CREATE POLICY app_config_admin_write ON public.app_config
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- PRIVATE USER TABLES: NO ADMIN ACCESS (BR-02, BR-12)
CREATE POLICY houses_owner_only ON public.houses
  FOR ALL USING (user_id = auth.uid() AND public.is_active_account())
  WITH CHECK (user_id = auth.uid() AND public.is_active_account());

CREATE POLICY meters_owner_only ON public.electricity_meters
  FOR ALL USING (
    user_id = auth.uid()
    AND public.is_active_account()
    AND EXISTS (SELECT 1 FROM public.houses h WHERE h.id = house_id AND h.user_id = auth.uid())
  )
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_active_account()
    AND EXISTS (SELECT 1 FROM public.houses h WHERE h.id = house_id AND h.user_id = auth.uid())
  );

CREATE POLICY appliances_owner_only ON public.appliances
  FOR ALL USING (
    user_id = auth.uid()
    AND public.is_active_account()
    AND EXISTS (SELECT 1 FROM public.houses h WHERE h.id = house_id AND h.user_id = auth.uid())
  )
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_active_account()
    AND EXISTS (SELECT 1 FROM public.houses h WHERE h.id = house_id AND h.user_id = auth.uid())
  );

CREATE POLICY readings_owner_only ON public.meter_readings
  FOR ALL USING (
    user_id = auth.uid()
    AND public.is_active_account()
    AND EXISTS (SELECT 1 FROM public.electricity_meters m WHERE m.id = meter_id AND m.user_id = auth.uid())
  )
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_active_account()
    AND EXISTS (SELECT 1 FROM public.electricity_meters m WHERE m.id = meter_id AND m.user_id = auth.uid())
  );

CREATE POLICY calculations_owner_only ON public.calculations
  FOR ALL USING (
    user_id = auth.uid()
    AND public.is_active_account()
    AND EXISTS (SELECT 1 FROM public.houses h WHERE h.id = house_id AND h.user_id = auth.uid())
  )
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_active_account()
    AND EXISTS (SELECT 1 FROM public.houses h WHERE h.id = house_id AND h.user_id = auth.uid())
  );

CREATE POLICY calculation_items_owner_only ON public.calculation_items
  FOR ALL USING (
    user_id = auth.uid()
    AND public.is_active_account()
    AND EXISTS (SELECT 1 FROM public.calculations c WHERE c.id = calculation_id AND c.user_id = auth.uid())
  )
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_active_account()
    AND EXISTS (SELECT 1 FROM public.calculations c WHERE c.id = calculation_id AND c.user_id = auth.uid())
  );

CREATE POLICY reminders_owner_only ON public.reminders
  FOR ALL USING (user_id = auth.uid() AND public.is_active_account())
  WITH CHECK (user_id = auth.uid() AND public.is_active_account());

CREATE POLICY notifications_owner_only ON public.notifications
  FOR ALL USING (user_id = auth.uid() AND public.is_active_account())
  WITH CHECK (user_id = auth.uid() AND public.is_active_account());

CREATE POLICY push_subscriptions_owner_only ON public.push_subscriptions
  FOR ALL USING (user_id = auth.uid() AND public.is_active_account())
  WITH CHECK (user_id = auth.uid() AND public.is_active_account());

CREATE POLICY trash_records_owner_only ON public.trash_records
  FOR ALL USING (user_id = auth.uid() AND public.is_active_account())
  WITH CHECK (user_id = auth.uid() AND public.is_active_account());

-- DELETION REQUESTS: User creates/reads own; Admin reads/processes
CREATE POLICY deletion_requests_select ON public.deletion_requests
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY deletion_requests_insert_own ON public.deletion_requests
  FOR INSERT WITH CHECK (user_id = auth.uid());

-- AUDIT LOGS: Append-only. Users read own logs; Admin reads operational logs. No UPDATE/DELETE.
CREATE POLICY audit_logs_select ON public.audit_logs
  FOR SELECT USING (actor_id = auth.uid() OR public.is_admin());
CREATE POLICY audit_logs_insert ON public.audit_logs
  FOR INSERT WITH CHECK (actor_id = auth.uid() OR public.is_admin());

-- ============================================================================
-- 9. AGGREGATE STATS RPC (ADMIN ONLY — NO PRIVATE DETAIL EXPOSURE, BR-13)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_admin_aggregate_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  res jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required';
  END IF;

  SELECT jsonb_build_object(
    'total_accounts', (SELECT count(*) FROM public.profiles),
    'active_accounts', (SELECT count(*) FROM public.profiles WHERE status = 'active'),
    'pending_approval', (SELECT count(*) FROM public.profiles WHERE status = 'pending_approval'),
    'pending_email_verification', (SELECT count(*) FROM public.profiles WHERE status = 'pending_email_verification'),
    'suspended_accounts', (SELECT count(*) FROM public.profiles WHERE status = 'suspended'),
    'deletion_requests_pending', (SELECT count(*) FROM public.deletion_requests WHERE status = 'pending'),
    'total_houses', (SELECT count(*) FROM public.houses WHERE deleted_at IS NULL),
    'total_calculations', (SELECT count(*) FROM public.calculations WHERE deleted_at IS NULL),
    'daily_calculations_last_14d', (
      SELECT COALESCE(jsonb_agg(day_row ORDER BY day_row->>'date'), '[]'::jsonb)
      FROM (
        SELECT jsonb_build_object(
          'date', to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD'),
          'count', count(*)
        ) AS day_row
        FROM public.calculations
        WHERE created_at >= timezone('utc', now()) - interval '14 days'
          AND deleted_at IS NULL
        GROUP BY date_trunc('day', created_at AT TIME ZONE 'UTC')
      ) t
    )
  ) INTO res;

  RETURN res;
END;
$$;

-- ============================================================================
-- 10. SCHEDULED 30-DAY TRASH PURGE FUNCTION (FR-TRASH / BR-11)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.purge_expired_trash()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  purged_count integer := 0;
  cutoff timestamptz := timezone('utc', now()) - interval '30 days';
BEGIN
  DELETE FROM public.calculations WHERE deleted_at IS NOT NULL AND deleted_at < cutoff;
  DELETE FROM public.meter_readings WHERE deleted_at IS NOT NULL AND deleted_at < cutoff;
  DELETE FROM public.appliances WHERE deleted_at IS NOT NULL AND deleted_at < cutoff;
  DELETE FROM public.electricity_meters WHERE deleted_at IS NOT NULL AND deleted_at < cutoff;
  DELETE FROM public.houses WHERE deleted_at IS NOT NULL AND deleted_at < cutoff;

  DELETE FROM public.trash_records WHERE restored_at IS NULL AND expires_at < timezone('utc', now());
  GET DIAGNOSTICS purged_count = ROW_COUNT;

  RETURN purged_count;
END;
$$;
