/**
 * EBS Attendance System — Admin Module
 * All queries available only to admin/manager roles.
 */

import { supabase } from '../config/supabase.js';

// ── Role Check ────────────────────────────────────────────

/**
 * Returns the current user's role from the DB.
 * @returns {Promise<'admin'|'manager'|'employee'>}
 */
export async function getCurrentRole() {
  const { data, error } = await supabase.rpc('get_current_user_role');
  if (error) return 'employee';
  return data || 'employee';
}

/**
 * Guards an admin page: redirects non-admins to dashboard.
 */
export async function requireAdmin() {
  const role = await getCurrentRole();
  if (!['admin', 'manager'].includes(role)) {
    window.location.href = '/dashboard.html';
    return false;
  }
  return role;
}

// ── Employees ─────────────────────────────────────────────

/**
 * Fetches ALL employee profiles.
 */
export async function getAllEmployees() {
  const { data, error } = await supabase
    .from('employee_profiles')
    .select('*')
    .order('full_name', { ascending: true });

  return { employees: data || [], error };
}

/**
 * Activates or deactivates an employee (admin only).
 */
export async function setEmployeeActive(userId, isActive) {
  const { error } = await supabase
    .from('employee_profiles')
    .update({ is_active: isActive })
    .eq('user_id', userId);

  return { error };
}

/**
 * Changes an employee's role (admin only).
 */
export async function setEmployeeRole(userId, role) {
  const { error } = await supabase
    .from('employee_profiles')
    .update({ role })
    .eq('user_id', userId);

  return { error };
}

// ── Attendance — Admin Views ──────────────────────────────

/**
 * Helper: fetches all employee profiles and returns a userId→profile map.
 * Avoids Supabase JOIN FK-name issues by doing a separate query.
 */
async function fetchProfileMap() {
  const { data } = await supabase
    .from('employee_profiles')
    .select('user_id, full_name, department, job_title, employee_code');
  return Object.fromEntries((data || []).map(p => [p.user_id, p]));
}

/**
 * Helper: merges attendance records with profile map.
 */
function mergeWithProfiles(records, profileMap) {
  return records.map(r => ({
    ...r,
    employee_profiles: profileMap[r.user_id] || {
      full_name:     r.employee_code || 'Unknown',
      department:    '—',
      job_title:     '—',
      employee_code: r.employee_code || '—',
    },
  }));
}

/**
 * Fetches ALL attendance records for a specific date.
 */
export async function getAttendanceByDate(date) {
  const [attendanceRes, profileMap] = await Promise.all([
    supabase
      .from('attendance_records')
      .select('*')
      .eq('attendance_date', date)
      .order('checkin_time', { ascending: true, nullsLast: true }),
    fetchProfileMap(),
  ]);

  if (attendanceRes.error) return { records: [], error: attendanceRes.error };

  return {
    records: mergeWithProfiles(attendanceRes.data || [], profileMap),
    error: null,
  };
}

/**
 * Fetches attendance for a date range — all employees.
 */
export async function getAttendanceRange(startDate, endDate) {
  const [attendanceRes, profileMap] = await Promise.all([
    supabase
      .from('attendance_records')
      .select('*')
      .gte('attendance_date', startDate)
      .lte('attendance_date', endDate)
      .order('attendance_date', { ascending: false }),
    fetchProfileMap(),
  ]);

  if (attendanceRes.error) return { records: [], error: attendanceRes.error };

  return {
    records: mergeWithProfiles(attendanceRes.data || [], profileMap),
    error: null,
  };
}

/**
 * Gets today's summary stats for the admin dashboard.
 * Returns counts: total, checked_in, late, not_checked_in
 */
export async function getTodayStats(date) {
  const [profilesRes, attendanceRes] = await Promise.all([
    supabase
      .from('employee_profiles')
      .select('id, is_active')
      .eq('is_active', true),
    supabase
      .from('attendance_records')
      .select('status, checkin_time, checkout_time, user_id')
      .eq('attendance_date', date),
  ]);

  const totalActive  = (profilesRes.data || []).length;
  const records      = attendanceRes.data || [];

  const checkedIn   = records.filter(r => r.checkin_time).length;
  const checkedOut  = records.filter(r => r.checkout_time).length;
  const late        = records.filter(r => r.status === 'late').length;
  const notIn       = totalActive - checkedIn;

  return { totalActive, checkedIn, checkedOut, late, notIn };
}

/**
 * Searches attendance + employees by name, code, or department.
 */
export async function searchEmployees(query) {
  const { data, error } = await supabase
    .from('employee_profiles')
    .select('*')
    .or(`full_name.ilike.%${query}%,employee_code.ilike.%${query}%,department.ilike.%${query}%`)
    .order('full_name');

  return { employees: data || [], error };
}

/**
 * Gets attendance history for a specific employee (admin view).
 */
export async function getEmployeeHistory(userId, limit = 30) {
  const { data, error } = await supabase
    .from('attendance_records')
    .select('*')
    .eq('user_id', userId)
    .order('attendance_date', { ascending: false })
    .limit(limit);

  return { records: data || [], error };
}
