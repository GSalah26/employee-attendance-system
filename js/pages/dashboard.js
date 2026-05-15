/**
 * EBS Attendance System — Dashboard Page Controller
 */

import { requireAuth, logoutEmployee } from '../modules/auth.js';
import { getCurrentRole } from '../modules/admin.js';
import { getProfile, getMonthlySummary } from '../modules/profile.js';
import { getTodayRecord, getAttendanceHistory, checkIn, checkOut } from '../modules/attendance.js';
import { captureLocation, getLocationErrorMessage, buildMapsLink } from '../modules/location.js';
import { toast, hidePageLoader, setButtonLoading, initSidebar, showConfirmModal } from '../modules/ui.js';
import {
  getGreeting, getLiveTimeString, formatDate, formatTime, formatShortDate,
  calcDuration, getInitials, getTodayDate,
} from '../modules/utils.js';

// ── State ─────────────────────────────────────────────────
let currentUser    = null;
let currentProfile = null;
let todayRecord    = null;
let clockInterval  = null;

// ── Bootstrap ─────────────────────────────────────────────
async function init() {
  const loaderTimeout = setTimeout(hidePageLoader, 12000);

  try {
    currentUser = await requireAuth();
    if (!currentUser) return;

    initSidebar();
    startClock();
    updateTopnavDate();

    const [profileResult, todayResult] = await Promise.all([
      getProfile(currentUser.id),
      getTodayRecord(currentUser.id),
    ]);

    if (profileResult.error) {
      console.error('[EBS Dashboard] Profile DB error:', profileResult.error);
      toast.error('Database error: ' + (profileResult.error.message || 'Could not load profile.'), 'Error');
      return;
    }

    if (!profileResult.profile) {
      toast.error('Profile not found. Please contact HR or re-register.', 'Profile Missing');
      return;
    }

    currentProfile = profileResult.profile;
    todayRecord    = todayResult.record;

    renderSidebar();
    checkAdminAccess();
    renderGreeting();
    renderAttendanceCard();
    renderTodayDetail();
    renderLocationCards();
    await renderStats();
    await renderHistory();

    bindEvents();

  } catch (err) {
    console.error('[EBS Dashboard] Unexpected error:', err);
    toast.error('Something went wrong. Please refresh the page.', 'Error');
  } finally {
    clearTimeout(loaderTimeout);
    hidePageLoader();
  }
}

// ── Live Clock ─────────────────────────────────────────────
function startClock() {
  const clockEl    = document.getElementById('live-clock');
  const clockDateEl = document.getElementById('live-clock-date');

  function tick() {
    if (clockEl) clockEl.textContent = getLiveTimeString();
    if (clockDateEl) {
      clockDateEl.textContent = formatDate(new Date(), {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      });
    }
  }
  tick();
  clockInterval = setInterval(tick, 1000);
}

function updateTopnavDate() {
  const el = document.getElementById('topnav-date');
  if (el) el.textContent = formatDate(new Date(), { weekday: 'short', month: 'short', day: 'numeric' });
}

// ── Sidebar ───────────────────────────────────────────────
function renderSidebar() {
  const initials = getInitials(currentProfile.full_name);
  const nameEl   = document.getElementById('sidebar-name');
  const roleEl   = document.getElementById('sidebar-role');
  const avatarEl = document.getElementById('sidebar-avatar');
  const topAvatar = document.getElementById('topnav-avatar');

  if (nameEl) nameEl.textContent = currentProfile.full_name;
  if (roleEl) roleEl.textContent = `${currentProfile.employee_code} · ${currentProfile.department}`;
  if (avatarEl) avatarEl.textContent = initials;
  if (topAvatar) topAvatar.textContent = initials;
}

// ── Admin Link Visibility ─────────────────────────────────
async function checkAdminAccess() {
  const role = await getCurrentRole();
  if (['admin', 'manager'].includes(role)) {
    document.getElementById('admin-nav-link')?.style && (document.getElementById('admin-nav-link').style.display = 'flex');
    document.getElementById('admin-section')?.style && (document.getElementById('admin-section').style.display = 'block');
  }
}

// ── Greeting ──────────────────────────────────────────────
function renderGreeting() {
  const firstName = currentProfile.full_name.split(' ')[0];
  const greeting  = getGreeting();

  const greetEl   = document.getElementById('page-greeting');
  const subEl     = document.getElementById('page-subheading');
  const cardGreet = document.getElementById('card-greeting');
  const cardName  = document.getElementById('card-name');

  if (greetEl) greetEl.textContent = `${greeting}, ${firstName}`;
  if (subEl)   subEl.textContent   = `Here's your attendance overview for today, ${formatDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}.`;
  if (cardGreet) cardGreet.textContent = `${greeting},`;
  if (cardName)  cardName.textContent  = currentProfile.full_name;

  const now = new Date();
  const dayEl   = document.getElementById('card-date-day');
  const monthEl = document.getElementById('card-date-month');
  if (dayEl)   dayEl.textContent   = now.getDate();
  if (monthEl) monthEl.textContent = now.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

// ── Attendance Card Buttons ────────────────────────────────
function renderAttendanceCard() {
  const checkinBtn  = document.getElementById('checkin-btn');
  const checkoutBtn = document.getElementById('checkout-btn');

  const checkinTimeEl  = document.getElementById('info-checkin-time');
  const checkoutTimeEl = document.getElementById('info-checkout-time');
  const statusEl       = document.getElementById('info-status');
  const durationEl     = document.getElementById('info-duration');

  if (!todayRecord) {
    // No record: enable check-in only
    checkinBtn.disabled  = false;
    checkoutBtn.disabled = true;
    checkinBtn.classList.add('active-pulse');
    return;
  }

  // Has check-in
  checkinBtn.disabled = true;
  checkinBtn.classList.remove('active-pulse');
  checkinBtn.classList.add('completed');
  checkinBtn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
    Checked In
  `;

  if (checkinTimeEl) {
    checkinTimeEl.textContent = formatTime(todayRecord.checkin_time);
    checkinTimeEl.classList.remove('not-set');
  }

  if (statusEl) {
    statusEl.textContent = formatStatus(todayRecord.status);
    statusEl.classList.remove('not-set');
    statusEl.style.color = statusColor(todayRecord.status);
  }

  if (!todayRecord.checkout_time) {
    // Checked in, not checked out
    checkoutBtn.disabled = false;
    checkoutBtn.classList.add('active-pulse');
  } else {
    // Fully completed
    checkoutBtn.disabled = true;
    checkoutBtn.classList.add('completed');
    checkoutBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
      Checked Out
    `;

    if (checkoutTimeEl) {
      checkoutTimeEl.textContent = formatTime(todayRecord.checkout_time);
      checkoutTimeEl.classList.remove('not-set');
    }

    const duration = calcDuration(todayRecord.checkin_time, todayRecord.checkout_time);
    if (durationEl) {
      durationEl.textContent = duration;
      durationEl.classList.remove('not-set');
    }
  }
}

// ── Today's Detail Card ───────────────────────────────────
function renderTodayDetail() {
  const dateLabel    = document.getElementById('today-date-label');
  const badgeEl      = document.getElementById('today-badge');
  const detailCI     = document.getElementById('detail-checkin');
  const detailCO     = document.getElementById('detail-checkout');
  const detailDur    = document.getElementById('detail-duration');
  const detailStatus = document.getElementById('detail-status');

  if (dateLabel) {
    dateLabel.textContent = formatDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' });
  }

  if (!todayRecord) {
    setBadge(badgeEl, 'pending', 'Not Started');
    return;
  }

  if (todayRecord.checkin_time) {
    if (detailCI) { detailCI.textContent = formatTime(todayRecord.checkin_time); detailCI.classList.remove('not-set'); }
  }

  if (todayRecord.checkout_time) {
    if (detailCO)  { detailCO.textContent = formatTime(todayRecord.checkout_time); detailCO.classList.remove('not-set'); }
    const dur = calcDuration(todayRecord.checkin_time, todayRecord.checkout_time);
    if (detailDur) { detailDur.textContent = dur; detailDur.classList.remove('not-set'); }
    setBadge(badgeEl, todayRecord.status, formatStatus(todayRecord.status));
  } else {
    setBadge(badgeEl, 'pending', 'In Progress');
  }

  if (detailStatus) {
    detailStatus.textContent = formatStatus(todayRecord.status);
    detailStatus.classList.remove('not-set');
    detailStatus.style.color = statusColor(todayRecord.status);
  }
}

function setBadge(el, type, label) {
  if (!el) return;
  const classMap = {
    present:     'badge-present',
    late:        'badge-late',
    early_leave: 'badge-late',
    absent:      'badge-absent',
    pending:     'badge-pending',
  };
  el.className = `badge ${classMap[type] || 'badge-pending'}`;
  el.innerHTML = `<span class="badge-dot"></span>${label}`;
}

// ── Location Cards ────────────────────────────────────────
function renderLocationCards() {
  if (!todayRecord) return;

  if (todayRecord.checkin_location_text) {
    const el = document.getElementById('checkin-location-text');
    if (el) el.textContent = todayRecord.checkin_location_text;

    if (todayRecord.checkin_lat && todayRecord.checkin_lng) {
      const link = document.getElementById('checkin-map-link');
      if (link) {
        link.href = buildMapsLink(todayRecord.checkin_lat, todayRecord.checkin_lng);
        link.style.display = 'inline';
      }
    }
  }

  if (todayRecord.checkout_location_text) {
    const el = document.getElementById('checkout-location-text');
    if (el) el.textContent = todayRecord.checkout_location_text;

    if (todayRecord.checkout_lat && todayRecord.checkout_lng) {
      const link = document.getElementById('checkout-map-link');
      if (link) {
        link.href = buildMapsLink(todayRecord.checkout_lat, todayRecord.checkout_lng);
        link.style.display = 'inline';
      }
    }
  }
}

// ── Stats ─────────────────────────────────────────────────
async function renderStats() {
  const summary = await getMonthlySummary(currentUser.id);

  setStatEl('stat-present', summary.present);
  setStatEl('stat-late',    summary.late);
  setStatEl('stat-absent',  summary.absent);

  // Calculate average working hours
  let totalMs = 0, countWithBoth = 0;
  (summary.records || []).forEach(r => {
    if (r.checkin_time && r.checkout_time) {
      totalMs += new Date(r.checkout_time) - new Date(r.checkin_time);
      countWithBoth++;
    }
  });

  if (countWithBoth > 0) {
    const avgHours = totalMs / countWithBoth / 3600000;
    setStatEl('stat-avg-hours', `${avgHours.toFixed(1)}h`);
  } else {
    setStatEl('stat-avg-hours', '—');
  }
}

function setStatEl(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value ?? '0';
}

// ── History Table ─────────────────────────────────────────
async function renderHistory() {
  const tbody = document.getElementById('history-tbody');
  if (!tbody) return;

  const { records } = await getAttendanceHistory(currentUser.id, 30);

  if (!records.length) return; // keep empty state

  tbody.innerHTML = records.map(r => `
    <tr>
      <td class="history-date-col">
        <div style="font-weight:var(--fw-semibold); color:var(--gray-800);">${formatShortDate(r.attendance_date)}</div>
        <div style="font-size:var(--text-xs); color:var(--gray-400);">${new Date(r.attendance_date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' })}</div>
      </td>
      <td>
        <div class="history-time">${formatTime(r.checkin_time)}</div>
      </td>
      <td>
        <div class="history-time">${formatTime(r.checkout_time)}</div>
      </td>
      <td>
        <div class="history-time">${calcDuration(r.checkin_time, r.checkout_time)}</div>
      </td>
      <td>
        <div style="font-size:var(--text-xs); color:var(--gray-500); max-width:180px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${r.checkin_location_text || ''}">
          ${r.checkin_location_text
            ? `<a href="${buildMapsLink(r.checkin_lat, r.checkin_lng)}" target="_blank" rel="noopener" style="color:var(--primary-600);">${r.checkin_location_text}</a>`
            : '—'}
        </div>
      </td>
      <td>${renderStatusBadge(r.status)}</td>
    </tr>
  `).join('');
}

function renderStatusBadge(status) {
  const map = {
    present:     ['badge-present', 'Present'],
    late:        ['badge-late',    'Late'],
    early_leave: ['badge-late',    'Early Leave'],
    absent:      ['badge-absent',  'Absent'],
    on_leave:    ['badge-leave',   'On Leave'],
  };
  const [cls, label] = map[status] || ['badge-pending', status];
  return `<span class="badge ${cls}"><span class="badge-dot"></span>${label}</span>`;
}

// ── Check-in Action ───────────────────────────────────────
async function handleCheckIn() {
  const btn        = document.getElementById('checkin-btn');
  const restoreBtn = setButtonLoading(btn, 'Getting location...');

  toast.info('Capturing your GPS location...', 'Check-in', 0);

  let locationData;
  try {
    locationData = await captureLocation();
  } catch (err) {
    restoreBtn();
    toast.error(getLocationErrorMessage(err), 'Location Required');
    return;
  }

  // Dismiss location toast
  document.querySelectorAll('.toast-info').forEach(t => t.remove());

  btn.innerHTML = `<span class="spinner"></span>Checking in...`;

  const { record, error } = await checkIn({
    userId:       currentUser.id,
    employeeCode: currentProfile.employee_code,
    lat:          locationData.lat,
    lng:          locationData.lng,
    locationText: locationData.locationText,
  });

  restoreBtn();

  if (error) {
    toast.error(error.message, 'Check-in Failed');
    return;
  }

  todayRecord = record;
  toast.success(
    `Checked in at ${formatTime(record.checkin_time)} — ${locationData.locationText}`,
    'Check-in Successful'
  );

  renderAttendanceCard();
  renderTodayDetail();
  renderLocationCards();
  await renderStats();
  await renderHistory();
}

// ── Check-out Action ──────────────────────────────────────
async function handleCheckOut() {
  const confirmed = await showConfirmModal({
    title:       'Confirm Check-out',
    message:     'Are you sure you want to check out? This will record your end time and GPS location.',
    confirmText: 'Yes, Check Out',
    cancelText:  'Cancel',
    type:        'danger',
  });

  if (!confirmed) return;

  const btn        = document.getElementById('checkout-btn');
  const restoreBtn = setButtonLoading(btn, 'Getting location...');

  toast.info('Capturing your GPS location...', 'Check-out', 0);

  let locationData;
  try {
    locationData = await captureLocation();
  } catch (err) {
    restoreBtn();
    toast.error(getLocationErrorMessage(err), 'Location Required');
    return;
  }

  document.querySelectorAll('.toast-info').forEach(t => t.remove());

  btn.innerHTML = `<span class="spinner"></span>Checking out...`;

  const { record, error } = await checkOut({
    userId:       currentUser.id,
    lat:          locationData.lat,
    lng:          locationData.lng,
    locationText: locationData.locationText,
  });

  restoreBtn();

  if (error) {
    toast.error(error.message, 'Check-out Failed');
    return;
  }

  todayRecord = record;
  const duration = calcDuration(record.checkin_time, record.checkout_time);
  toast.success(
    `Checked out at ${formatTime(record.checkout_time)} — ${duration} worked today`,
    'Check-out Successful'
  );

  renderAttendanceCard();
  renderTodayDetail();
  renderLocationCards();
  await renderStats();
  await renderHistory();
}

// ── Bind Events ───────────────────────────────────────────
function bindEvents() {
  document.getElementById('checkin-btn')?.addEventListener('click', handleCheckIn);
  document.getElementById('checkout-btn')?.addEventListener('click', handleCheckOut);
  document.getElementById('logout-btn')?.addEventListener('click', async (e) => {
    e.preventDefault();
    const ok = await showConfirmModal({
      title: 'Sign Out', message: 'Are you sure you want to sign out?',
      confirmText: 'Sign Out', type: 'danger',
    });
    if (ok) logoutEmployee();
  });
}

// ── Helpers ───────────────────────────────────────────────
function formatStatus(status) {
  return { present: 'Present', late: 'Late', early_leave: 'Early Leave', absent: 'Absent', on_leave: 'On Leave' }[status] || status;
}

function statusColor(status) {
  return { present: 'var(--success-500)', late: 'var(--warning-500)', early_leave: 'var(--warning-500)', absent: 'var(--error-500)' }[status] || 'var(--gray-400)';
}

// ── Start ─────────────────────────────────────────────────
init();
