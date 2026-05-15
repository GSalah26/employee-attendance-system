/**
 * EBS Attendance System — General Utilities
 */

// ── Date & Time ───────────────────────────────────────────

/** Returns today's date as YYYY-MM-DD in local timezone */
export function getTodayDate() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

/**
 * Formats a date string or Date object to a readable date.
 * e.g. "Monday, April 14, 2025"
 */
export function formatDate(date, options = {}) {
  const d = date instanceof Date ? date : new Date(date);
  const defaults = {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  };
  return d.toLocaleDateString('en-US', { ...defaults, ...options });
}

/**
 * Formats a timestamptz string to time string.
 * e.g. "09:15 AM"
 */
export function formatTime(timestamp) {
  if (!timestamp) return '—';
  const d = new Date(timestamp);
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Formats a date for display in tables.
 * e.g. "Apr 14, 2025"
 */
export function formatShortDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Calculates duration between two timestamps in hours and minutes.
 * e.g. "8h 32m"
 */
export function calcDuration(startTs, endTs) {
  if (!startTs || !endTs) return '—';
  const diffMs = new Date(endTs) - new Date(startTs);
  if (diffMs <= 0) return '—';
  const hours   = Math.floor(diffMs / 3600000);
  const minutes = Math.floor((diffMs % 3600000) / 60000);
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

/**
 * Returns a greeting based on the current hour.
 */
export function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Returns time string "HH:MM:SS" for live clock display.
 */
export function getLiveTimeString() {
  return new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

// ── Validation ────────────────────────────────────────────

const COMPANY_DOMAIN = '@egyptbakerystores.com';

export function validateEmail(email) {
  if (!email) return 'Email is required.';
  if (!email.endsWith(COMPANY_DOMAIN)) {
    return `Email must end with ${COMPANY_DOMAIN}`;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) return 'Please enter a valid email address.';
  return null;
}

export function validatePassword(password) {
  if (!password) return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Z]/.test(password)) return 'Include at least one uppercase letter.';
  if (!/[0-9]/.test(password)) return 'Include at least one number.';
  return null;
}

export function validateEmployeeCode(code) {
  if (!code) return 'Employee code is required.';
  if (!/^[A-Za-z0-9\-_]+$/.test(code)) {
    return 'Employee code can only contain letters, numbers, dashes, and underscores.';
  }
  if (code.length < 3) return 'Employee code must be at least 3 characters.';
  return null;
}

export function validateRequired(value, fieldName) {
  if (!value || String(value).trim() === '') {
    return `${fieldName} is required.`;
  }
  return null;
}

export function getPasswordStrength(password) {
  if (!password) return { score: 0, label: '' };
  let score = 0;
  if (password.length >= 8)  score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  const levels = ['', 'weak', 'fair', 'good', 'strong', 'strong'];
  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong', 'Strong'];
  return { score, label: labels[score], className: levels[score] };
}

// ── String Helpers ────────────────────────────────────────

/** Extracts initials from a full name. "Ahmed Hassan" → "AH" */
export function getInitials(fullName) {
  if (!fullName) return '??';
  return fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(n => n[0].toUpperCase())
    .join('');
}

/** Capitalizes the first letter of each word. */
export function toTitleCase(str) {
  if (!str) return '';
  return str.replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

/** Truncates a string to maxLength characters with ellipsis. */
export function truncate(str, maxLength = 40) {
  if (!str) return '';
  return str.length <= maxLength ? str : str.slice(0, maxLength - 3) + '...';
}

// ── Device & Browser ──────────────────────────────────────

/** Returns a string describing the user's browser and OS. */
export function getDeviceInfo() {
  const ua = navigator.userAgent;
  let browser = 'Unknown Browser';
  if (ua.includes('Chrome') && !ua.includes('Edg')) browser = 'Chrome';
  else if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Safari') && !ua.includes('Chrome')) browser = 'Safari';
  else if (ua.includes('Edg')) browser = 'Edge';

  let os = 'Unknown OS';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac')) os = 'macOS';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return `${browser} / ${os}`;
}

// ── DOM Helpers ───────────────────────────────────────────

/** Gets an element by ID, throws if not found. */
export function $id(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Element #${id} not found`);
  return el;
}

/** Gets an element by CSS selector. */
export function $qs(selector, parent = document) {
  return parent.querySelector(selector);
}

/** Gets all elements matching a CSS selector. */
export function $qsa(selector, parent = document) {
  return Array.from(parent.querySelectorAll(selector));
}

/** Sets or clears the error message for a form field. */
export function setFieldError(inputEl, errorEl, message) {
  if (message) {
    inputEl?.classList.add('input-error');
    inputEl?.classList.remove('input-success');
    if (errorEl) errorEl.textContent = message;
  } else {
    inputEl?.classList.remove('input-error');
    if (errorEl) errorEl.textContent = '';
  }
}

/** Clears all field error states in a form. */
export function clearFormErrors(formEl) {
  formEl.querySelectorAll('.input-error').forEach(el => el.classList.remove('input-error'));
  formEl.querySelectorAll('.form-error').forEach(el => (el.textContent = ''));
}

// ── Navigation ────────────────────────────────────────────

export function navigateTo(path) {
  window.location.href = path;
}

export function getDepartmentList() {
  return [
    'Administration',
    'Finance',
    'Human Resources',
    'Information Technology',
    'Marketing',
    'Operations',
    'Production',
    'Quality Assurance',
    'Sales',
    'Supply Chain',
    'Warehouse',
  ];
}
