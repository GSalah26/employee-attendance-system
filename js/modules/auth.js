/**
 * EBS Attendance System — Authentication Module
 * Handles registration, login, logout, and session management.
 */

import { supabase } from '../config/supabase.js';
import { getDeviceInfo, getTodayDate } from './utils.js';

// ── Session Management ────────────────────────────────────

/**
 * Returns the current authenticated session, or null.
 */
export async function getSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}

/**
 * Returns the current user object, or null.
 */
export async function getCurrentUser() {
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

/**
 * Guards a page: redirects to login if not authenticated.
 * Call this at the top of every protected page.
 */
export async function requireAuth() {
  const session = await getSession();
  if (!session) {
    window.location.href = '/login.html';
    return null;
  }
  return session.user;
}

/**
 * Guards a page: redirects to dashboard if already authenticated.
 * Call this on login/register pages.
 */
export async function requireGuest() {
  const session = await getSession();
  if (session) {
    window.location.href = '/dashboard.html';
    return false;
  }
  return true;
}

// ── Registration ──────────────────────────────────────────

/**
 * Registers a new employee.
 *
 * @param {Object} data
 * @param {string} data.email
 * @param {string} data.password
 * @param {string} data.employeeCode
 * @param {string} data.firstName
 * @param {string} data.lastName
 * @param {string} data.department
 * @param {string} data.jobTitle
 * @returns {Promise<{user, error}>}
 */
export async function registerEmployee({ email, password, employeeCode, firstName, lastName, department, jobTitle }) {
  const fullName = `${firstName.trim()} ${lastName.trim()}`;

  // 1. Check for duplicate employee_code (before creating auth user)
  const { data: existingCode } = await supabase
    .from('employee_profiles')
    .select('id')
    .eq('employee_code', employeeCode.trim().toUpperCase())
    .maybeSingle();

  if (existingCode) {
    return { user: null, error: { message: 'This employee code is already registered. Please check with HR.' } };
  }

  // 2. Create auth user
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: {
        full_name:     fullName,
        employee_code: employeeCode.trim().toUpperCase(),
        department,
        job_title:     jobTitle,
      },
    },
  });

  if (authError) {
    // Provide friendly messages for common errors
    if (authError.message.includes('already registered')) {
      return { user: null, error: { message: 'This email is already registered. Please login instead.' } };
    }
    return { user: null, error: authError };
  }

  if (!authData.user) {
    return { user: null, error: { message: 'Registration failed. Please try again.' } };
  }

  // 3. Create employee profile
  const { error: profileError } = await supabase
    .from('employee_profiles')
    .insert({
      user_id:       authData.user.id,
      employee_code: employeeCode.trim().toUpperCase(),
      email:         email.trim().toLowerCase(),
      department,
      job_title:     jobTitle,
      full_name:     fullName,
    });

  if (profileError) {
    // Cleanup: we can't roll back the auth user easily, but log the error
    console.error('[EBS Auth] Profile insert failed:', profileError);
    return { user: null, error: { message: 'Account created but profile setup failed. Please contact IT support.' } };
  }

  return { user: authData.user, error: null };
}

// ── Login ─────────────────────────────────────────────────

/**
 * Logs in an employee with email and password.
 * @returns {Promise<{user, error}>}
 */
export async function loginEmployee({ email, password }) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) {
    if (error.message.includes('Invalid login credentials')) {
      return { user: null, error: { message: 'Incorrect email or password. Please try again.' } };
    }
    if (error.message.includes('Email not confirmed')) {
      return { user: null, error: { message: 'Please confirm your email address before logging in.' } };
    }
    return { user: null, error };
  }

  return { user: data.user, error: null };
}

// ── Logout ────────────────────────────────────────────────

/**
 * Signs the current user out and redirects to login.
 */
export async function logoutEmployee() {
  await supabase.auth.signOut();
  window.location.href = '/login.html';
}

// ── Auth State Change ─────────────────────────────────────

/**
 * Subscribes to auth state changes.
 * @param {function} callback - Called with (event, session)
 * @returns {function} Unsubscribe function
 */
export function onAuthStateChange(callback) {
  const { data: { subscription } } = supabase.auth.onAuthStateChange(callback);
  return () => subscription.unsubscribe();
}
