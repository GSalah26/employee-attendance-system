/**
 * EBS Attendance System — Profile Page Controller
 */

import { requireAuth, logoutEmployee } from '../modules/auth.js';
import { getProfile, getMonthlySummary } from '../modules/profile.js';
import { toast, hidePageLoader, setButtonLoading, initSidebar, showConfirmModal } from '../modules/ui.js';
import { getInitials, formatDate, formatShortDate } from '../modules/utils.js';
import { supabase } from '../config/supabase.js';

// ── State ─────────────────────────────────────────────────
let currentUser    = null;
let currentProfile = null;

// ── Bootstrap ─────────────────────────────────────────────
async function init() {
  // Safety: always hide loader after 12s max (network timeout fallback)
  const loaderTimeout = setTimeout(hidePageLoader, 12000);

  try {
    currentUser = await requireAuth();
    if (!currentUser) return; // redirected to login

    initSidebar();
    updateTopnavDate();

    const [profileResult, summaryResult] = await Promise.all([
      getProfile(currentUser.id),
      getMonthlySummary(currentUser.id),
    ]);

    if (profileResult.error) {
      console.error('[EBS Profile] DB error:', profileResult.error);
      toast.error('Database error loading profile: ' + (profileResult.error.message || 'Please try again.'), 'Error');
      return;
    }

    if (!profileResult.profile) {
      toast.error('Profile not found. Please contact HR or re-register.', 'Profile Missing');
      return;
    }

    currentProfile = profileResult.profile;

    renderSidebar();
    renderProfileHeader();
    renderProfileInfo();
    renderMonthlySummary(summaryResult);
    bindEvents();

  } catch (err) {
    console.error('[EBS Profile] Unexpected error:', err);
    toast.error('Something went wrong. Please refresh the page.', 'Error');
  } finally {
    clearTimeout(loaderTimeout);
    hidePageLoader();
  }
}

// ── Topnav Date ───────────────────────────────────────────
function updateTopnavDate() {
  const el = document.getElementById('topnav-date');
  if (el) el.textContent = formatDate(new Date(), { weekday: 'short', month: 'short', day: 'numeric' });
}

// ── Sidebar ───────────────────────────────────────────────
function renderSidebar() {
  const initials  = getInitials(currentProfile.full_name);
  const nameEl    = document.getElementById('sidebar-name');
  const roleEl    = document.getElementById('sidebar-role');
  const avatarEl  = document.getElementById('sidebar-avatar');
  const topAvatar = document.getElementById('topnav-avatar');

  if (nameEl)    nameEl.textContent    = currentProfile.full_name;
  if (roleEl)    roleEl.textContent    = `${currentProfile.employee_code} · ${currentProfile.department}`;
  if (avatarEl)  avatarEl.textContent  = initials;
  if (topAvatar) topAvatar.textContent = initials;
}

// ── Profile Header ────────────────────────────────────────
function renderProfileHeader() {
  const initials = getInitials(currentProfile.full_name);

  const avatarEl    = document.getElementById('profile-avatar-main');
  const nameEl      = document.getElementById('profile-full-name');
  const titleEl     = document.getElementById('profile-job-title');
  const badgeCode   = document.getElementById('profile-badge-code');
  const badgeDept   = document.getElementById('profile-badge-dept');

  if (avatarEl)  avatarEl.textContent  = initials;
  if (nameEl)    nameEl.textContent    = currentProfile.full_name;
  if (titleEl)   titleEl.textContent   = `${currentProfile.job_title} · ${currentProfile.department}`;
  if (badgeCode) badgeCode.textContent = currentProfile.employee_code;
  if (badgeDept) badgeDept.textContent = currentProfile.department;
}

// ── Profile Info Grid ─────────────────────────────────────
function renderProfileInfo() {
  setText('info-full-name',   currentProfile.full_name);
  setText('info-emp-code',    currentProfile.employee_code);
  setText('info-email',       currentProfile.email);
  setText('info-department',  currentProfile.department);
  setText('info-job-title',   currentProfile.job_title);
  const joinedDate = currentProfile.created_at
    ? formatDate(new Date(currentProfile.created_at), { year: 'numeric', month: 'long', day: 'numeric' })
    : '—';
  setText('info-created-at', joinedDate);
  setText('security-email-display', currentProfile.email);
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value || '—';
}

// ── Monthly Summary ───────────────────────────────────────
function renderMonthlySummary(summary) {
  const now = new Date();
  const monthLabel = document.getElementById('month-label');
  if (monthLabel) {
    monthLabel.textContent = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  setText('month-present', summary.present);
  setText('month-late',    summary.late);
  setText('month-absent',  summary.absent);
  setText('month-total',   summary.totalDays);
}

// ── Change Password ───────────────────────────────────────
function openPasswordModal() {
  const modal = document.getElementById('change-password-modal');
  if (modal) modal.style.display = 'block';
  document.getElementById('new-password')?.focus();
}

function closePasswordModal() {
  const modal = document.getElementById('change-password-modal');
  if (modal) modal.style.display = 'none';
  document.getElementById('new-password').value = '';
  document.getElementById('confirm-new-password').value = '';
  document.getElementById('error-new-password').textContent = '';
  document.getElementById('error-confirm-new-password').textContent = '';
}

async function handleChangePassword() {
  const newPw      = document.getElementById('new-password').value;
  const confirmPw  = document.getElementById('confirm-new-password').value;
  const errNew     = document.getElementById('error-new-password');
  const errConfirm = document.getElementById('error-confirm-new-password');

  errNew.textContent     = '';
  errConfirm.textContent = '';

  if (!newPw || newPw.length < 8) {
    errNew.textContent = 'Password must be at least 8 characters.';
    document.getElementById('new-password').classList.add('input-error');
    return;
  }

  if (!/[A-Z]/.test(newPw)) {
    errNew.textContent = 'Include at least one uppercase letter.';
    document.getElementById('new-password').classList.add('input-error');
    return;
  }

  if (!/[0-9]/.test(newPw)) {
    errNew.textContent = 'Include at least one number.';
    document.getElementById('new-password').classList.add('input-error');
    return;
  }

  if (newPw !== confirmPw) {
    errConfirm.textContent = 'Passwords do not match.';
    document.getElementById('confirm-new-password').classList.add('input-error');
    return;
  }

  const saveBtn    = document.getElementById('save-password-btn');
  const restoreBtn = setButtonLoading(saveBtn, 'Updating...');

  const { error } = await supabase.auth.updateUser({ password: newPw });

  restoreBtn();

  if (error) {
    toast.error(error.message || 'Could not update password. Try again.', 'Error');
    return;
  }

  toast.success('Your password has been updated successfully.', 'Password Updated');
  closePasswordModal();
}

// ── Events ────────────────────────────────────────────────
function bindEvents() {
  document.getElementById('change-password-btn')?.addEventListener('click', openPasswordModal);
  document.getElementById('close-pw-modal')?.addEventListener('click', closePasswordModal);
  document.getElementById('cancel-pw-modal')?.addEventListener('click', closePasswordModal);
  document.getElementById('save-password-btn')?.addEventListener('click', handleChangePassword);

  // Close modal on backdrop click
  document.getElementById('pw-backdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closePasswordModal();
  });

  // Logout buttons
  const doLogout = async (e) => {
    e.preventDefault();
    const ok = await showConfirmModal({
      title:       'Sign Out',
      message:     'Are you sure you want to sign out of EBS Attendance?',
      confirmText: 'Sign Out',
      type:        'danger',
    });
    if (ok) logoutEmployee();
  };

  document.getElementById('logout-btn')?.addEventListener('click', doLogout);
  document.getElementById('profile-logout-btn')?.addEventListener('click', doLogout);
}

// ── Start ─────────────────────────────────────────────────
init();
