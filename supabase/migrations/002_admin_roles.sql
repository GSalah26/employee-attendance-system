-- ============================================================
-- EBS Attendance System — Admin Roles & Policies
-- Run this AFTER 001_initial_schema.sql
-- ============================================================

-- ── Helper Function: Check if current user is admin/manager ─
-- SECURITY DEFINER bypasses RLS so the function can read profiles freely
CREATE OR REPLACE FUNCTION public.get_current_user_role()
RETURNS TEXT AS $$
DECLARE
  v_role TEXT;
BEGIN
  SELECT role INTO v_role
  FROM public.employee_profiles
  WHERE user_id = auth.uid();
  RETURN COALESCE(v_role, 'employee');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- Convenience booleans
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN public.get_current_user_role() IN ('admin', 'manager');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN public.get_current_user_role() = 'admin';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- ── Admin RLS: employee_profiles ──────────────────────────
-- Admins & managers can view ALL profiles
CREATE POLICY "admin: select all profiles"
  ON public.employee_profiles FOR SELECT
  USING (public.is_admin());

-- Only super admins can update other profiles (role changes, deactivation)
CREATE POLICY "admin: update all profiles"
  ON public.employee_profiles FOR UPDATE
  USING (public.is_super_admin());

-- ── Admin RLS: attendance_records ─────────────────────────
-- Admins & managers can view ALL attendance records
CREATE POLICY "admin: select all attendance"
  ON public.attendance_records FOR SELECT
  USING (public.is_admin());

-- Admins can update any attendance record (corrections)
CREATE POLICY "admin: update all attendance"
  ON public.attendance_records FOR UPDATE
  USING (public.is_super_admin());

-- ── How to make a user an Admin ───────────────────────────
-- Run this SQL after the user registers (replace the email):
--
-- UPDATE public.employee_profiles
-- SET role = 'admin'
-- WHERE email = 'admin@egyptbakerystores.com';
--
-- Or for manager:
-- UPDATE public.employee_profiles
-- SET role = 'manager'
-- WHERE email = 'manager@egyptbakerystores.com';

-- ── Grant execute on functions ─────────────────────────────
GRANT EXECUTE ON FUNCTION public.get_current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;
