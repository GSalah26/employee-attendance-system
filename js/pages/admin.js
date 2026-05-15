/**
 * EBS Attendance System — Admin Page Controller
 */

import { requireAuth, logoutEmployee } from '../modules/auth.js';
import { requireAdmin, getAllEmployees, getAttendanceByDate, getAttendanceRange, getTodayStats, setEmployeeActive, setEmployeeRole, getEmployeeHistory } from '../modules/admin.js';
import { toast, hidePageLoader, setButtonLoading, initSidebar, showConfirmModal } from '../modules/ui.js';
import {
  getInitials, formatDate, formatTime, formatShortDate, calcDuration,
  getTodayDate, getDepartmentList,
} from '../modules/utils.js';
import { buildMapsLink } from '../modules/location.js';

// ── State ─────────────────────────────────────────────────
let currentUser   = null;
let currentRole   = null;
let allEmployees  = [];
let todayRecords  = [];
let reportRecords = [];
let activeTab     = 'today';

// ── Bootstrap ─────────────────────────────────────────────
async function init() {
  const loaderTimeout = setTimeout(hidePageLoader, 12000);

  try {
    currentUser = await requireAuth();
    if (!currentUser) return;

    currentRole = await requireAdmin(); // redirects non-admins
    if (!currentRole) return;

    initSidebar();
    updateTopnavDate();
    populateDeptFilters();
    setDefaultDates();

    // Load initial data
    const [, empRes] = await Promise.all([
      loadTodayData(),
      getAllEmployees(),
    ]);

    allEmployees = empRes.employees;
    renderEmployees(allEmployees);
    updateEmpCount(allEmployees.length);
    renderSidebar();

    bindEvents();

  } catch (err) {
    console.error('[EBS Admin] Unexpected error:', err);
    toast.error('Something went wrong loading the admin panel. Please refresh.', 'Error');
  } finally {
    clearTimeout(loaderTimeout);
    hidePageLoader();
  }
}

// ── Helpers ───────────────────────────────────────────────
function updateTopnavDate() {
  const el = document.getElementById('topnav-date');
  if (el) el.textContent = formatDate(new Date(), { weekday: 'short', month: 'short', day: 'numeric' });
}

function setDefaultDates() {
  const today = getTodayDate();
  const picker = document.getElementById('today-date-picker');
  if (picker) picker.value = today;

  const start = document.getElementById('report-start');
  const end   = document.getElementById('report-end');
  // Default: last 7 days
  const d = new Date();
  d.setDate(d.getDate() - 6);
  if (start) start.value = d.toISOString().slice(0, 10);
  if (end)   end.value   = today;
}

function populateDeptFilters() {
  const depts = getDepartmentList();
  ['dept-filter', 'report-dept'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    depts.forEach(dept => {
      const opt = document.createElement('option');
      opt.value = dept;
      opt.textContent = dept;
      el.appendChild(opt);
    });
  });
}

function renderSidebar() {
  const profile = allEmployees.find(e => e.user_id === currentUser.id);
  const name    = profile?.full_name || 'Admin';
  const initials = getInitials(name);

  document.getElementById('sidebar-name')?.setAttribute && (document.getElementById('sidebar-name').textContent = name);
  document.getElementById('sidebar-avatar').textContent = initials;
  document.getElementById('topnav-avatar').textContent = initials;
  document.getElementById('sidebar-role-label').textContent = currentRole === 'admin' ? '⚡ Admin' : '👔 Manager';
}

// ── Today Data ────────────────────────────────────────────
async function loadTodayData() {
  const date   = document.getElementById('today-date-picker')?.value || getTodayDate();
  const [stats, attendanceRes] = await Promise.all([
    getTodayStats(date),
    getAttendanceByDate(date),
  ]);

  todayRecords = attendanceRes.records;

  // Update stats
  document.getElementById('stat-total').textContent      = stats.totalActive;
  document.getElementById('stat-checked-in').textContent = stats.checkedIn;
  document.getElementById('stat-late').textContent       = stats.late;
  document.getElementById('stat-checked-out').textContent = stats.checkedOut;
  document.getElementById('stat-not-in').textContent     = stats.notIn;

  renderTodayTable(todayRecords);
}

function renderTodayTable(records, filter = '') {
  const tbody = document.getElementById('today-tbody');
  const query = filter.toLowerCase();

  const filtered = records.filter(r => {
    if (!query) return true;
    const p = r.employee_profiles;
    return (
      p?.full_name?.toLowerCase().includes(query) ||
      p?.employee_code?.toLowerCase().includes(query) ||
      p?.department?.toLowerCase().includes(query)
    );
  });

  if (!filtered.length) {
    tbody.innerHTML = `
      <tr><td colspan="7">
        <div class="empty-state">
          <div class="empty-state-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="32" height="32"><rect x="3" y="4" width="18" height="18" rx="2"/></svg>
          </div>
          <div class="empty-state-title">No records found</div>
          <div class="empty-state-desc">No employees have checked in for this date yet.</div>
        </div>
      </td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(r => {
    const p        = r.employee_profiles || {};
    const initials = getInitials(p.full_name);
    const duration = calcDuration(r.checkin_time, r.checkout_time);
    const mapsLink = r.checkin_lat
      ? `<a href="${buildMapsLink(r.checkin_lat, r.checkin_lng)}" target="_blank" rel="noopener" style="color:var(--primary-600); font-size:var(--text-xs);">📍 View</a>`
      : '<span class="not-recorded">—</span>';

    return `
      <tr>
        <td>
          <div class="emp-cell">
            <div class="avatar" style="width:34px;height:34px;font-size:var(--text-xs);">${initials}</div>
            <div class="emp-cell-info">
              <div class="emp-cell-name">${p.full_name || '—'}</div>
              <div class="emp-cell-meta">${p.employee_code || ''}</div>
            </div>
          </div>
        </td>
        <td><span class="text-sm">${p.department || '—'}</span></td>
        <td><span class="time-cell">${formatTime(r.checkin_time)}</span></td>
        <td><span class="time-cell">${r.checkout_time ? formatTime(r.checkout_time) : '<span class="not-recorded">—</span>'}</span></td>
        <td><span class="time-cell">${duration !== '—' ? duration : '<span class="not-recorded">In progress</span>'}</span></td>
        <td>${mapsLink}</td>
        <td>${statusBadge(r.status)}</td>
      </tr>`;
  }).join('');
}

// ── Employees Table ───────────────────────────────────────
function renderEmployees(employees, nameFilter = '', deptFilter = '', roleFilter = '') {
  const tbody = document.getElementById('employees-tbody');

  let filtered = employees;
  if (nameFilter) {
    const q = nameFilter.toLowerCase();
    filtered = filtered.filter(e =>
      e.full_name?.toLowerCase().includes(q) ||
      e.employee_code?.toLowerCase().includes(q) ||
      e.department?.toLowerCase().includes(q)
    );
  }
  if (deptFilter) filtered = filtered.filter(e => e.department === deptFilter);
  if (roleFilter) filtered = filtered.filter(e => e.role === roleFilter);

  updateEmpCount(filtered.length);

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state">
      <div class="empty-state-title">No employees found</div></div></td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(e => {
    const initials = getInitials(e.full_name);
    const isAdmin  = currentRole === 'admin';

    return `
      <tr>
        <td>
          <div class="emp-cell">
            <div class="avatar" style="width:34px;height:34px;font-size:var(--text-xs);">${initials}</div>
            <div class="emp-cell-info">
              <div class="emp-cell-name">${e.full_name}</div>
              <div class="emp-cell-meta">${e.email}</div>
            </div>
          </div>
        </td>
        <td><code style="font-size:var(--text-xs); background:var(--gray-100); padding:2px 6px; border-radius:4px;">${e.employee_code}</code></td>
        <td>${e.department}</td>
        <td style="color:var(--gray-500); font-size:var(--text-sm);">${e.job_title}</td>
        <td>
          <span class="role-badge role-${e.role}">${e.role}</span>
        </td>
        <td>
          <span class="badge ${e.is_active ? 'badge-present' : 'badge-absent'}">
            <span class="badge-dot"></span>
            ${e.is_active ? 'Active' : 'Inactive'}
          </span>
        </td>
        <td style="color:var(--gray-400); font-size:var(--text-xs);">${formatShortDate(e.created_at?.slice(0,10))}</td>
        <td>
          <div class="row-actions">
            <button class="action-btn" title="View history" onclick="window.openEmployeeDrawer('${e.user_id}', '${escapeAttr(e.full_name)}')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            </button>
            ${isAdmin ? `
            <button class="action-btn ${e.is_active ? 'danger' : 'success'}" title="${e.is_active ? 'Deactivate' : 'Activate'}"
              onclick="window.toggleEmployeeActive('${e.user_id}', ${e.is_active}, '${escapeAttr(e.full_name)}')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                ${e.is_active
                  ? '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>'
                  : '<path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>'}
              </svg>
            </button>
            ` : ''}
          </div>
        </td>
      </tr>`;
  }).join('');
}

function escapeAttr(str) {
  return String(str).replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

function updateEmpCount(n) {
  const el = document.getElementById('emp-count');
  if (el) el.textContent = `${n} employee${n !== 1 ? 's' : ''} found`;
}

// ── Employee Drawer ───────────────────────────────────────
window.openEmployeeDrawer = async (userId, name) => {
  const drawer  = document.getElementById('emp-drawer');
  const overlay = document.getElementById('drawer-overlay');
  const content = document.getElementById('drawer-content');

  content.innerHTML = '<div class="empty-state"><div class="spinner-lg"></div></div>';
  drawer.style.right = '0';
  overlay.style.display = 'block';

  const profile = allEmployees.find(e => e.user_id === userId);
  const { records } = await getEmployeeHistory(userId, 20);

  const initials = getInitials(name);
  const histRows = records.length
    ? records.map(r => `
        <tr>
          <td style="font-size:var(--text-xs);">${formatShortDate(r.attendance_date)}</td>
          <td style="font-size:var(--text-xs); font-variant-numeric:tabular-nums;">${formatTime(r.checkin_time)}</td>
          <td style="font-size:var(--text-xs); font-variant-numeric:tabular-nums;">${formatTime(r.checkout_time)}</td>
          <td style="font-size:var(--text-xs);">${calcDuration(r.checkin_time, r.checkout_time)}</td>
          <td>${statusBadge(r.status)}</td>
        </tr>`).join('')
    : `<tr><td colspan="5" style="text-align:center; padding:var(--space-6); color:var(--gray-400);">No records</td></tr>`;

  content.innerHTML = `
    <div style="display:flex; align-items:center; gap:var(--space-4); margin-bottom:var(--space-6); padding-bottom:var(--space-5); border-bottom:var(--border-width) solid var(--border-color);">
      <div class="avatar avatar-lg">${initials}</div>
      <div>
        <div style="font-size:var(--text-lg); font-weight:var(--fw-bold);">${profile?.full_name || name}</div>
        <div style="font-size:var(--text-sm); color:var(--gray-500);">${profile?.job_title || ''} · ${profile?.department || ''}</div>
        <div style="margin-top:var(--space-2);"><span class="role-badge role-${profile?.role || 'employee'}">${profile?.role || 'employee'}</span></div>
      </div>
    </div>

    <div style="display:grid; grid-template-columns:1fr 1fr; gap:var(--space-3); margin-bottom:var(--space-6);">
      ${infoItem('Code', profile?.employee_code)}
      ${infoItem('Email', profile?.email)}
      ${infoItem('Status', profile?.is_active ? '✅ Active' : '❌ Inactive')}
      ${infoItem('Member since', formatShortDate(profile?.created_at?.slice(0,10)))}
    </div>

    <div style="font-size:var(--text-sm); font-weight:var(--fw-semibold); color:var(--gray-700); margin-bottom:var(--space-3);">Last 20 Attendance Records</div>
    <div style="overflow-x:auto;">
      <table class="data-table">
        <thead>
          <tr><th>Date</th><th>In</th><th>Out</th><th>Hrs</th><th>Status</th></tr>
        </thead>
        <tbody>${histRows}</tbody>
      </table>
    </div>
  `;
};

function infoItem(label, value) {
  return `
    <div style="background:var(--gray-50); border-radius:var(--radius-lg); padding:var(--space-3);">
      <div style="font-size:var(--text-xs); color:var(--gray-400); font-weight:var(--fw-medium); margin-bottom:2px;">${label}</div>
      <div style="font-size:var(--text-sm); font-weight:var(--fw-semibold); color:var(--gray-800);">${value || '—'}</div>
    </div>`;
}

function closeDrawer() {
  document.getElementById('emp-drawer').style.right = '-420px';
  document.getElementById('drawer-overlay').style.display = 'none';
}

// ── Toggle Employee Active ────────────────────────────────
window.toggleEmployeeActive = async (userId, currentActive, name) => {
  const action = currentActive ? 'deactivate' : 'activate';
  const ok = await showConfirmModal({
    title:       `${action === 'deactivate' ? 'Deactivate' : 'Activate'} Employee`,
    message:     `Are you sure you want to ${action} ${name}?`,
    confirmText: action === 'deactivate' ? 'Deactivate' : 'Activate',
    type:        action === 'deactivate' ? 'danger' : 'primary',
  });

  if (!ok) return;

  const { error } = await setEmployeeActive(userId, !currentActive);
  if (error) { toast.error('Could not update employee status.', 'Error'); return; }

  // Update local state & re-render
  const emp = allEmployees.find(e => e.user_id === userId);
  if (emp) emp.is_active = !currentActive;

  toast.success(`${name} has been ${action}d.`, 'Updated');
  renderEmployees(
    allEmployees,
    document.getElementById('emp-search').value,
    document.getElementById('dept-filter').value,
    document.getElementById('role-filter').value,
  );
};

// ── Reports ───────────────────────────────────────────────
async function runReport() {
  const start  = document.getElementById('report-start').value;
  const end    = document.getElementById('report-end').value;
  const dept   = document.getElementById('report-dept').value;
  const status = document.getElementById('report-status').value;

  if (!start || !end) { toast.warning('Please select start and end dates.', 'Missing Dates'); return; }
  if (start > end)    { toast.warning('Start date must be before end date.', 'Invalid Range'); return; }

  const btn        = document.getElementById('report-run-btn');
  const restoreBtn = setButtonLoading(btn, 'Loading...');

  const { records, error } = await getAttendanceRange(start, end);
  restoreBtn();

  // Show error if DB query failed
  if (error) {
    console.error('[EBS Admin] Report query error:', error);
    toast.error('Could not load attendance data: ' + (error.message || 'Unknown error'), 'Query Failed');
    return;
  }

  // Show raw count before filtering (for debugging)
  console.log(`[EBS Admin] Report: ${records.length} total records from DB (${start} → ${end})`);

  // Apply filters
  let filtered = records;
  if (dept)   filtered = filtered.filter(r => r.employee_profiles?.department === dept);
  if (status) filtered = filtered.filter(r => r.status === status);

  reportRecords = filtered;
  renderReportTable(filtered);

  // Summary bar — show totals from full range (not post-filter)
  const summary = document.getElementById('report-summary');
  summary.style.display = 'block';
  document.getElementById('rs-total').textContent   = filtered.length;
  document.getElementById('rs-present').textContent = filtered.filter(r => r.status === 'present').length;
  document.getElementById('rs-late').textContent    = filtered.filter(r => r.status === 'late').length;
  document.getElementById('rs-early').textContent   = filtered.filter(r => r.status === 'early_leave').length;

  // Notify user
  if (filtered.length === 0) {
    toast.warning(
      records.length > 0
        ? `Found ${records.length} records but none match the current filters. Try removing the Department or Status filter.`
        : `No attendance records found between ${start} and ${end}.`,
      'No Results'
    );
  } else {
    toast.success(`Loaded ${filtered.length} record${filtered.length !== 1 ? 's' : ''}.`, 'Report Ready');
  }
}

function renderReportTable(records) {
  const tbody = document.getElementById('report-tbody');

  if (!records.length) {
    tbody.innerHTML = `<tr><td colspan="7">
      <div class="empty-state">
        <div class="empty-state-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="32" height="32"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
        </div>
        <div class="empty-state-title">No records found</div>
        <div class="empty-state-desc">Try changing the date range or removing filters, then click Run Report.</div>
      </div>
    </td></tr>`;
    return;
  }

  tbody.innerHTML = records.map(r => {
    const p = r.employee_profiles || {};
    return `
      <tr>
        <td style="white-space:nowrap;">${formatShortDate(r.attendance_date)}</td>
        <td>
          <div style="font-weight:var(--fw-semibold); font-size:var(--text-sm);">${p.full_name || '—'}</div>
          <div style="font-size:var(--text-xs); color:var(--gray-400);">${p.employee_code || ''}</div>
        </td>
        <td>${p.department || '—'}</td>
        <td><span class="time-cell">${formatTime(r.checkin_time)}</span></td>
        <td><span class="time-cell">${formatTime(r.checkout_time)}</span></td>
        <td>${calcDuration(r.checkin_time, r.checkout_time)}</td>
        <td>${statusBadge(r.status)}</td>
      </tr>`;
  }).join('');
}

// ── CSV Export ────────────────────────────────────────────
function exportToCSV(records, filename) {
  if (!records.length) { toast.warning('No data to export.'); return; }

  const headers = ['Date', 'Employee', 'Employee Code', 'Department', 'Job Title', 'Check-in', 'Check-out', 'Duration', 'Status', 'Checkin Location', 'Checkout Location'];

  const rows = records.map(r => {
    const p = r.employee_profiles || {};
    return [
      r.attendance_date,
      p.full_name || '',
      p.employee_code || '',
      p.department || '',
      p.job_title || '',
      r.checkin_time  ? new Date(r.checkin_time).toLocaleString()  : '',
      r.checkout_time ? new Date(r.checkout_time).toLocaleString() : '',
      calcDuration(r.checkin_time, r.checkout_time),
      r.status || '',
      r.checkin_location_text  || '',
      r.checkout_location_text || '',
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
  });

  const csv  = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  toast.success(`Exported ${records.length} records.`, 'CSV Downloaded');
}

// ── Tab Switching ─────────────────────────────────────────
function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${tab}`));
}

// ── Helpers ───────────────────────────────────────────────
function statusBadge(status) {
  const map = {
    present:     ['badge-present', 'Present'],
    late:        ['badge-late',    'Late'],
    early_leave: ['badge-late',    'Early Leave'],
    absent:      ['badge-absent',  'Absent'],
    on_leave:    ['badge-leave',   'On Leave'],
  };
  const [cls, label] = map[status] || ['badge-pending', status || '—'];
  return `<span class="badge ${cls}"><span class="badge-dot"></span>${label}</span>`;
}

// ── Event Bindings ────────────────────────────────────────
function bindEvents() {
  // Tab buttons
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Sidebar tab links
  document.getElementById('nav-today')?.addEventListener('click', (e) => { e.preventDefault(); switchTab('today'); });
  document.getElementById('nav-employees')?.addEventListener('click', (e) => { e.preventDefault(); switchTab('employees'); });
  document.getElementById('nav-reports')?.addEventListener('click', (e) => { e.preventDefault(); switchTab('reports'); });

  // Today search
  document.getElementById('today-search').addEventListener('input', e => {
    renderTodayTable(todayRecords, e.target.value);
  });

  // Today date picker
  document.getElementById('today-date-picker').addEventListener('change', loadTodayData);
  document.getElementById('today-refresh-btn').addEventListener('click', loadTodayData);

  // Today export
  document.getElementById('today-export-btn').addEventListener('click', () => {
    const date = document.getElementById('today-date-picker').value || getTodayDate();
    exportToCSV(todayRecords, `attendance_${date}.csv`);
  });

  // Employee search + filters
  const filterEmployees = () => renderEmployees(
    allEmployees,
    document.getElementById('emp-search').value,
    document.getElementById('dept-filter').value,
    document.getElementById('role-filter').value,
  );
  document.getElementById('emp-search').addEventListener('input', filterEmployees);
  document.getElementById('dept-filter').addEventListener('change', filterEmployees);
  document.getElementById('role-filter').addEventListener('change', filterEmployees);

  // Reports
  document.getElementById('report-run-btn').addEventListener('click', runReport);
  document.getElementById('report-export-btn').addEventListener('click', () => {
    const start = document.getElementById('report-start').value;
    const end   = document.getElementById('report-end').value;
    exportToCSV(reportRecords, `report_${start}_to_${end}.csv`);
  });

  // Drawer close
  document.getElementById('close-drawer').addEventListener('click', closeDrawer);
  document.getElementById('drawer-overlay').addEventListener('click', closeDrawer);

  // Logout
  document.getElementById('logout-btn').addEventListener('click', async (e) => {
    e.preventDefault();
    const ok = await showConfirmModal({ title: 'Sign Out', message: 'Sign out of EBS Admin?', confirmText: 'Sign Out', type: 'danger' });
    if (ok) logoutEmployee();
  });
}

// ── Start ─────────────────────────────────────────────────
init();
