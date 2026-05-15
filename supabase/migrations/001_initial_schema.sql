-- ============================================================
-- EBS Employee Attendance System — Initial Database Schema
-- Run this in your Supabase SQL Editor
-- ============================================================

-- ── Extensions ────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── employee_profiles ──────────────────────────────────────
CREATE TABLE public.employee_profiles (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id       UUID REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE NOT NULL,
  employee_code TEXT UNIQUE NOT NULL,
  email         TEXT UNIQUE NOT NULL,
  department    TEXT NOT NULL,
  job_title     TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  avatar_url    TEXT,
  phone         TEXT,
  is_active     BOOLEAN DEFAULT TRUE,
  role          TEXT DEFAULT 'employee' CHECK (role IN ('employee', 'manager', 'admin')),
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ── attendance_records ─────────────────────────────────────
CREATE TABLE public.attendance_records (
  id                      UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id                 UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  employee_code           TEXT NOT NULL,
  attendance_date         DATE NOT NULL,
  checkin_time            TIMESTAMPTZ,
  checkout_time           TIMESTAMPTZ,
  checkin_lat             DECIMAL(10, 8),
  checkin_lng             DECIMAL(11, 8),
  checkout_lat            DECIMAL(10, 8),
  checkout_lng            DECIMAL(11, 8),
  checkin_location_text   TEXT,
  checkout_location_text  TEXT,
  checkin_ip              TEXT,
  checkout_ip             TEXT,
  checkin_device          TEXT,
  checkout_device         TEXT,
  checkin_selfie_url      TEXT,
  status                  TEXT DEFAULT 'present'
                            CHECK (status IN ('present','late','early_leave','absent','on_leave')),
  notes                   TEXT,
  is_approved             BOOLEAN DEFAULT TRUE,
  approved_by             UUID REFERENCES auth.users(id),
  approved_at             TIMESTAMPTZ,
  created_at              TIMESTAMPTZ DEFAULT NOW(),
  updated_at              TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, attendance_date)
);

-- ── geofence_zones (future) ────────────────────────────────
CREATE TABLE public.geofence_zones (
  id          UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name        TEXT NOT NULL,
  latitude    DECIMAL(10, 8) NOT NULL,
  longitude   DECIMAL(11, 8) NOT NULL,
  radius_m    INTEGER NOT NULL DEFAULT 200,
  is_active   BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ── leave_requests (future) ────────────────────────────────
CREATE TABLE public.leave_requests (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id       UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  employee_code TEXT NOT NULL,
  leave_type    TEXT NOT NULL CHECK (leave_type IN ('annual','sick','emergency','unpaid')),
  start_date    DATE NOT NULL,
  end_date      DATE NOT NULL,
  reason        TEXT,
  status        TEXT DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by   UUID REFERENCES auth.users(id),
  reviewed_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ── Triggers: updated_at ──────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_employee_profiles_updated_at
  BEFORE UPDATE ON public.employee_profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_attendance_records_updated_at
  BEFORE UPDATE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ── Row Level Security ─────────────────────────────────────
ALTER TABLE public.employee_profiles   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geofence_zones      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests      ENABLE ROW LEVEL SECURITY;

-- employee_profiles RLS
CREATE POLICY "employee: select own profile"
  ON public.employee_profiles FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "employee: insert own profile"
  ON public.employee_profiles FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "employee: update own profile"
  ON public.employee_profiles FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- attendance_records RLS
CREATE POLICY "employee: select own attendance"
  ON public.attendance_records FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "employee: insert own attendance"
  ON public.attendance_records FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "employee: update own attendance"
  ON public.attendance_records FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- geofence_zones — all authenticated users can read
CREATE POLICY "authenticated: select geofences"
  ON public.geofence_zones FOR SELECT
  USING (auth.role() = 'authenticated');

-- leave_requests RLS
CREATE POLICY "employee: select own leaves"
  ON public.leave_requests FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "employee: insert own leaves"
  ON public.leave_requests FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- ── Indexes ───────────────────────────────────────────────
CREATE INDEX idx_attendance_user_date   ON public.attendance_records(user_id, attendance_date DESC);
CREATE INDEX idx_attendance_date        ON public.attendance_records(attendance_date DESC);
CREATE INDEX idx_profiles_employee_code ON public.employee_profiles(employee_code);
CREATE INDEX idx_profiles_email         ON public.employee_profiles(email);

-- ── Seed: Departments lookup (informational) ──────────────
-- These are referenced in frontend dropdowns, not a table constraint.
-- Departments: IT, HR, Finance, Operations, Sales, Marketing, Supply Chain, Quality, Admin

COMMENT ON TABLE public.employee_profiles  IS 'Stores employee profile data linked to Supabase Auth users';
COMMENT ON TABLE public.attendance_records IS 'Daily attendance records with GPS check-in/out data';
COMMENT ON TABLE public.geofence_zones     IS 'Geofence zones for location-restricted check-in (future)';
COMMENT ON TABLE public.leave_requests     IS 'Employee leave requests with approval workflow (future)';
