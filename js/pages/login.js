/**
 * EBS Attendance System — Login Page Controller
 */

import { requireGuest, loginEmployee } from '../modules/auth.js';
import { toast, hidePageLoader, setButtonLoading } from '../modules/ui.js';
import {
  validateEmail, validateRequired,
  setFieldError, clearFormErrors, navigateTo,
} from '../modules/utils.js';
import { supabase } from '../config/supabase.js';

// ── Bootstrap ─────────────────────────────────────────────
async function init() {
  const loaderTimeout = setTimeout(hidePageLoader, 8000);
  try {
    const isGuest = await requireGuest();
    if (!isGuest) return;
    bindEvents();
  } catch (err) {
    console.error('[EBS Login] Init error:', err);
  } finally {
    clearTimeout(loaderTimeout);
    hidePageLoader();
  }
}

// ── Events ────────────────────────────────────────────────
function bindEvents() {
  const form        = document.getElementById('login-form');
  const passwordEl  = document.getElementById('password');
  const toggleBtn   = document.getElementById('toggle-password');
  const eyeIcon     = document.getElementById('eye-icon');
  const forgotLink  = document.getElementById('forgot-link');

  // Password toggle
  toggleBtn.addEventListener('click', () => {
    const isHidden = passwordEl.type === 'password';
    passwordEl.type = isHidden ? 'text' : 'password';
    eyeIcon.innerHTML = isHidden
      ? `<path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>`
      : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
  });

  // Forgot password
  forgotLink.addEventListener('click', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    if (!email) {
      toast.warning('Enter your company email first, then click "Forgot password".', 'Email Required');
      document.getElementById('email').focus();
      return;
    }
    const emailErr = validateEmail(email);
    if (emailErr) {
      toast.error(emailErr, 'Invalid Email');
      return;
    }

    forgotLink.textContent = 'Sending...';
    forgotLink.style.pointerEvents = 'none';

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/profile.html?reset=1`,
    });

    forgotLink.textContent = 'Forgot password?';
    forgotLink.style.pointerEvents = '';

    if (error) {
      toast.error('Could not send reset email. Please try again.', 'Error');
    } else {
      toast.success(
        'Password reset instructions have been sent to your company email.',
        'Check Your Email',
        6000
      );
    }
  });

  form.addEventListener('submit', handleSubmit);
}

// ── Show/Hide General Error ───────────────────────────────
function showLoginError(message) {
  const errorBox  = document.getElementById('login-error');
  const errorText = document.getElementById('login-error-text');
  errorText.textContent = message;
  errorBox.style.display = 'flex';
}

function clearLoginError() {
  document.getElementById('login-error').style.display = 'none';
}

// ── Submit ────────────────────────────────────────────────
async function handleSubmit(e) {
  e.preventDefault();
  clearFormErrors(e.target);
  clearLoginError();

  const email    = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;

  let hasError = false;

  const emailErr = validateEmail(email);
  if (emailErr) {
    setFieldError(document.getElementById('email'), document.getElementById('error-email'), emailErr);
    hasError = true;
  }

  const pwErr = validateRequired(password, 'Password');
  if (pwErr) {
    setFieldError(document.getElementById('password'), document.getElementById('error-password'), pwErr);
    hasError = true;
  }

  if (hasError) return;

  const submitBtn  = document.getElementById('submit-btn');
  const restoreBtn = setButtonLoading(submitBtn, 'Signing in...');

  const { user, error } = await loginEmployee({ email, password });

  restoreBtn();

  if (error) {
    showLoginError(error.message);
    return;
  }

  toast.success('Welcome back! Redirecting...', 'Signed In', 2000);
  setTimeout(() => navigateTo('/dashboard.html'), 1200);
}

// ── Start ─────────────────────────────────────────────────
init();
