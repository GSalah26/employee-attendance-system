/**
 * EBS Attendance System — Attendance Module
 * Check-in, check-out, record retrieval, and business rules.
 */

import { supabase } from '../config/supabase.js';
import { getDeviceInfo, getTodayDate } from './utils.js';

// ── Business Rule Constants ───────────────────────────────

/** Hour after which a check-in is marked as "late" (24h format) */
const LATE_THRESHOLD_HOUR   = 9;
const LATE_THRESHOLD_MINUTE = 0;

/** Hour before which a checkout is marked as "early_leave" */
const EARLY_LEAVE_HOUR   = 17;
const EARLY_LEAVE_MINUTE = 0;

// ── Helpers ───────────────────────────────────────────────

function determineStatus(checkinTime) {
  const t = new Date(checkinTime);
  const hour   = t.getHours();
  const minute = t.getMinutes();

  const isLate =
    hour > LATE_THRESHOLD_HOUR ||
    (hour === LATE_THRESHOLD_HOUR && minute > LATE_THRESHOLD_MINUTE);

  return isLate ? 'late' : 'present';
}

// ── Read ──────────────────────────────────────────────────

/**
 * Retrieves today's attendance record for the user, or null.
 * @param {string} userId
 * @returns {Promise<{record, error}>}
 */
export async function getTodayRecord(userId) {
  const today = getTodayDate();

  const { data, error } = await supabase
    .from('attendance_records')
    .select('*')
    .eq('user_id', userId)
    .eq('attendance_date', today)
    .maybeSingle();

  return { record: data, error };
}

/**
 * Retrieves recent attendance history for the user.
 * @param {string} userId
 * @param {number} [limit=30]
 * @returns {Promise<{records, error}>}
 */
export async function getAttendanceHistory(userId, limit = 30) {
  const { data, error } = await supabase
    .from('attendance_records')
    .select('*')
    .eq('user_id', userId)
    .order('attendance_date', { ascending: false })
    .limit(limit);

  return { records: data || [], error };
}

/**
 * Retrieves attendance records for a specific month.
 * @param {string} userId
 * @param {number} year
 * @param {number} month  (1–12)
 */
export async function getMonthlyRecords(userId, year, month) {
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endDate = `${year}-${String(month).padStart(2, '0')}-${lastDay}`;

  const { data, error } = await supabase
    .from('attendance_records')
    .select('*')
    .eq('user_id', userId)
    .gte('attendance_date', startDate)
    .lte('attendance_date', endDate)
    .order('attendance_date', { ascending: true });

  return { records: data || [], error };
}

// ── Write ─────────────────────────────────────────────────

/**
 * Performs a check-in for the user.
 *
 * Business rules enforced:
 * - One check-in per day
 * - Status automatically set based on check-in time
 *
 * @param {Object} params
 * @param {string} params.userId
 * @param {string} params.employeeCode
 * @param {number} params.lat
 * @param {number} params.lng
 * @param {string} params.locationText
 *
 * @returns {Promise<{record, error}>}
 */
export async function checkIn({ userId, employeeCode, lat, lng, locationText }) {
  const today = getTodayDate();
  const now   = new Date().toISOString();

  // Guard: no duplicate check-in
  const { record: existing } = await getTodayRecord(userId);
  if (existing) {
    return {
      record: null,
      error: { message: 'You have already checked in today.' },
    };
  }

  const status = determineStatus(now);

  const { data, error } = await supabase
    .from('attendance_records')
    .insert({
      user_id:               userId,
      employee_code:         employeeCode,
      attendance_date:       today,
      checkin_time:          now,
      checkin_lat:           lat,
      checkin_lng:           lng,
      checkin_location_text: locationText,
      checkin_device:        getDeviceInfo(),
      status,
    })
    .select()
    .single();

  return { record: data, error };
}

/**
 * Performs a check-out for the user.
 *
 * Business rules enforced:
 * - Must have checked in today
 * - No duplicate checkout
 *
 * @param {Object} params
 * @param {string} params.userId
 * @param {number} params.lat
 * @param {number} params.lng
 * @param {string} params.locationText
 *
 * @returns {Promise<{record, error}>}
 */
export async function checkOut({ userId, lat, lng, locationText }) {
  const today = getTodayDate();
  const now   = new Date().toISOString();

  // Guard: must have checked in
  const { record: existing } = await getTodayRecord(userId);
  if (!existing) {
    return {
      record: null,
      error: { message: 'You must check in before checking out.' },
    };
  }

  // Guard: no duplicate checkout
  if (existing.checkout_time) {
    return {
      record: null,
      error: { message: 'You have already checked out today.' },
    };
  }

  // Determine if early leave
  const checkoutTime = new Date(now);
  const isEarlyLeave =
    checkoutTime.getHours() < EARLY_LEAVE_HOUR ||
    (checkoutTime.getHours() === EARLY_LEAVE_HOUR && checkoutTime.getMinutes() < EARLY_LEAVE_MINUTE);

  // Keep 'late' status if applicable, otherwise set early_leave or keep present
  let status = existing.status;
  if (isEarlyLeave && status === 'present') {
    status = 'early_leave';
  }

  const { data, error } = await supabase
    .from('attendance_records')
    .update({
      checkout_time:          now,
      checkout_lat:           lat,
      checkout_lng:           lng,
      checkout_location_text: locationText,
      checkout_device:        getDeviceInfo(),
      status,
    })
    .eq('id', existing.id)
    .select()
    .single();

  return { record: data, error };
}
