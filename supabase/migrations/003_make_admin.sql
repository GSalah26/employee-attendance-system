-- ============================================================
-- EBS — Make a user an Admin
-- Run this in Supabase SQL Editor AFTER the user registers
-- Replace the email with the actual admin email
-- ============================================================

-- 1. Make a specific user an Admin:
UPDATE public.employee_profiles
SET role = 'admin'
WHERE email = 'YOUR_ADMIN_EMAIL@egyptbakerystores.com';

-- 2. Make a user a Manager (can view reports but not change roles):
-- UPDATE public.employee_profiles
-- SET role = 'manager'
-- WHERE email = 'manager@egyptbakerystores.com';

-- 3. Verify the change:
SELECT user_id, full_name, email, role, department
FROM public.employee_profiles
WHERE role IN ('admin', 'manager')
ORDER BY role, full_name;
