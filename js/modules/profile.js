/**
 * EBS Attendance System — Employee Profile Module
 */

import { supabase } from '../config/supabase.js';

/**
 * Fetches the employee profile for the given userId.
 * @param {string} userId
 * @returns {Promise<{profile, error}>}
 */
export async function getProfile(userId) {
  // maybeSingle() returns null (not an error) when no row found
  const { data, error } = await supabase
    .from('employee_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  return { profile: data, error };
}

/**
 * Updates mutable profile fields (phone, avatar_url).
 * Employee code, email, department, job_title require HR approval (future feature).
 * @param {string} userId
 * @param {Object} updates
 * @returns {Promise<{error}>}
 */
export async function updateProfile(userId, updates) {
  const allowed = ['phone', 'avatar_url'];
  const sanitized = Object.fromEntries(
    Object.entries(updates).filter(([key]) => allowed.includes(key))
  );

  const { error } = await supabase
    .from('employee_profiles')
    .update(sanitized)
    .eq('user_id', userId);

  return { error };
}

/**
 * Fetches attendance summary statistics for the current month.
 * @param {string} userId
 * @returns {Promise<{present, late, absent, totalDays}>}
 */
export async function getMonthlySummary(userId) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    .toISOString()
    .slice(0, 10);
  const today = now.toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('attendance_records')
    .select('status, attendance_date, checkin_time, checkout_time')
    .eq('user_id', userId)
    .gte('attendance_date', monthStart)
    .lte('attendance_date', today)
    .order('attendance_date', { ascending: false });

  if (error) return { present: 0, late: 0, absent: 0, totalDays: 0, records: [] };

  const present  = data.filter(r => r.status === 'present').length;
  const late     = data.filter(r => r.status === 'late').length;
  const absent   = data.filter(r => r.status === 'absent').length;

  return {
    present: present + late,
    late,
    absent,
    totalDays: data.length,
    records: data,
  };
}
