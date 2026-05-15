/**
 * EBS Attendance System — Register Page Controller
 */

import { requireGuest, registerEmployee } from '../modules/auth.js';
import { toast, hidePageLoader, setButtonLoading } from '../modules/ui.js';
import {
  validateEmail, validatePassword, validateEmployeeCode,
  validateRequired, getPasswordStrength, setFieldError,
  clearFormErrors, getDepartmentList, navigateTo,
} from '../modules/utils.js';

// ── Bootstrap ─────────────────────────────────────────────
async function init() {
  const loaderTimeout = setTimeout(hidePageLoader, 8000);
  try {
    const isGuest = await requireGuest();
    if (!isGuest) return;
    populateDepartments();
    bindEvents();
  } catch (err) {
    console.error('[EBS Register] Init error:', err);
  } finally {
    clearTimeout(loaderTimeout);
    hidePageLoader();
  }
}

// ── Departments ───────────────────────────────────────────
function populateDepartments() {
  const select = document.getElementById('department');
  getDepartmentList().forEach(dept => {
    const opt = document.createElement('option');
    opt.value = dept;
    opt.textContent = dept;
    select.appendChild(opt);
  });
}

// ── Event Bindings ────────────────────────────────────────
function bindEvents() {
  const form           = document.getElementById('register-form');
  const passwordInput  = document.getElementById('password');
  const togglePwBtn    = document.getElementById('toggle-password');
  const eyeIcon        = document.getElementById('eye-icon');

  // Password visibility toggle
  togglePwBtn.addEventListener('click', () => {
    const isPassword = passwordInput.type === 'password';
    passwordInput.type = isPassword ? 'text' : 'password';
    eyeIcon.innerHTML = isPassword
      ? `<path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>`
      : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
  });

  // Password strength meter
  passwordInput.addEventListener('input', () => {
    const val = passwordInput.value;
    const strengthEl = document.getElementById('password-strength');
    const fillEl     = document.getElementById('strength-fill');
    const textEl     = document.getElementById('strength-text');

    if (!val) {
      strengthEl.style.display = 'none';
      return;
    }

    strengthEl.style.display = 'block';
    const { score, label, className } = getPasswordStrength(val);
    strengthEl.className = `password-strength strength-${className}`;
    textEl.textContent = label ? `Strength: ${label}` : '';
  });

  // Real-time email domain check
  document.getElementById('email').addEventListener('blur', (e) => {
    const errEl = document.getElementById('error-email');
    const err = validateEmail(e.target.value);
    setFieldError(e.target, errEl, err);
  });

  // Form submit
  form.addEventListener('submit', handleSubmit);
}

// ── Form Submission ───────────────────────────────────────
async function handleSubmit(e) {
  e.preventDefault();
  clearFormErrors(e.target);

  const employeeCode    = document.getElementById('employee-code').value.trim();
  const firstName       = document.getElementById('first-name').value.trim();
  const lastName        = document.getElementById('last-name').value.trim();
  const email           = document.getElementById('email').value.trim();
  const department      = document.getElementById('department').value;
  const jobTitle        = document.getElementById('job-title').value.trim();
  const password        = document.getElementById('password').value;
  const confirmPassword = document.getElementById('confirm-password').value;

  // ── Client-side Validation ────────────────────────────
  let hasError = false;

  const fields = [
    { id: 'employee-code',    errorId: 'error-employee-code',    fn: () => validateEmployeeCode(employeeCode) },
    { id: 'first-name',       errorId: 'error-first-name',       fn: () => validateRequired(firstName, 'First name') },
    { id: 'last-name',        errorId: 'error-last-name',        fn: () => validateRequired(lastName, 'Last name') },
    { id: 'email',            errorId: 'error-email',            fn: () => validateEmail(email) },
    { id: 'department',       errorId: 'error-department',       fn: () => validateRequired(department, 'Department') },
    { id: 'job-title',        errorId: 'error-job-title',        fn: () => validateRequired(jobTitle, 'Job title') },
    { id: 'password',         errorId: 'error-password',         fn: () => validatePassword(password) },
  ];

  fields.forEach(({ id, errorId, fn }) => {
    const err = fn();
    if (err) {
      setFieldError(document.getElementById(id), document.getElementById(errorId), err);
      hasError = true;
    }
  });

  // Confirm password
  if (password !== confirmPassword) {
    setFieldError(
      document.getElementById('confirm-password'),
      document.getElementById('error-confirm-password'),
      'Passwords do not match.'
    );
    hasError = true;
  }

  if (hasError) return;

  // ── Submit ────────────────────────────────────────────
  const submitBtn   = document.getElementById('submit-btn');
  const restoreBtn  = setButtonLoading(submitBtn, 'Creating account...');

  const { user, error } = await registerEmployee({
    email, password, employeeCode, firstName, lastName, department, jobTitle,
  });

  restoreBtn();

  if (error) {
    toast.error(error.message, 'Registration Failed');
    return;
  }

  toast.success(
    'Your account has been created. Redirecting to your dashboard...',
    'Welcome to EBS!',
    3000
  );

  setTimeout(() => navigateTo('/dashboard.html'), 2000);
}

// ── Start ─────────────────────────────────────────────────
init();
