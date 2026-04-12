// client/js/auth.js
// ─────────────────────────────────────────────────────────────
//  Shared utilities: API fetch, auth storage, theme, toasts,
//  avatar, time formatting. Loaded on every page.
// ─────────────────────────────────────────────────────────────

'use strict';

/* ── Config ──────────────────────────────────────────────────── */
const API = window.__API_BASE__ || 'https://dbmsproject-production-23d9.up.railway.app/api';

/* ── Token / User storage ────────────────────────────────────── */
const getToken = ()  => localStorage.getItem('nx_token');
const getUser  = ()  => JSON.parse(localStorage.getItem('nx_user') || 'null');

function setAuth(token, user) {
  localStorage.setItem('nx_token', token);
  localStorage.setItem('nx_user', JSON.stringify(user));
}

function clearAuth() {
  localStorage.removeItem('nx_token');
  localStorage.removeItem('nx_user');
}

/** Redirect to login if not authenticated */
function requireAuth() {
  if (!getToken()) { window.location.href = 'index.html'; return false; }
  return true;
}

/** Redirect to dashboard if already authenticated */
function redirectIfAuth() {
  if (getToken()) { window.location.href = 'dashboard.html'; return true; }
  return false;
}

/* ── API Fetch ───────────────────────────────────────────────── */
async function api(path, opts = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API}${path}`, {
    ...opts,
    headers,
    body: opts.body != null ? JSON.stringify(opts.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));

  // Auto-logout on 401/403
  if (res.status === 401 || res.status === 403) {
    clearAuth();
    window.location.href = 'index.html';
    throw new Error(data.error || 'Session expired.');
  }

  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

/* ── Toast Notifications ─────────────────────────────────────── */
function toast(msg, type = 'info', dur = 3500) {
  let box = document.getElementById('toasts');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts';
    document.body.appendChild(box);
  }
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `<span class="toast-pip"></span><span>${escHtml(msg)}</span>`;
  box.appendChild(t);

  const dismiss = () => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 280);
  };
  t.addEventListener('click', dismiss);
  setTimeout(dismiss, dur);
}

/* ── Theme ───────────────────────────────────────────────────── */
const getTheme = () => localStorage.getItem('nx_theme') || 'dark';

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('nx_theme', theme);
  const btn = document.getElementById('theme-btn');
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
}

function toggleTheme() {
  applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
}

/* ── Avatar ──────────────────────────────────────────────────── */
function initials(name = '') { return (name.slice(0, 2) || '??').toUpperCase(); }

function avatarHtml(username, color, size = 'sm') {
  const bg = color || '#6366f1';
  return `<div class="avatar av-${size}" style="background:${escHtml(bg)}">${initials(username)}</div>`;
}

/* ── Time ────────────────────────────────────────────────────── */
function relTime(iso) {
  const d = new Date(iso), now = Date.now(), diff = now - d;
  if (diff < 60_000)     return 'just now';
  if (diff < 3_600_000)  return `${Math.floor(diff/60_000)}m ago`;
  if (diff < 86_400_000) return d.toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
  return d.toLocaleDateString([], { month:'short', day:'numeric' });
}

function clockTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
}

function dateLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today); yesterday.setDate(today.getDate()-1);
  if (d.toDateString() === today.toDateString())     return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month:'long', day:'numeric', year:'numeric' });
}

/* ── HTML escaping ───────────────────────────────────────────── */
function escHtml(str) {
  const d = document.createElement('div');
  d.textContent = String(str ?? '');
  return d.innerHTML;
}

/* ── Button loading state ────────────────────────────────────── */
function setBtnLoading(btn, on) {
  if (on) { btn.classList.add('loading'); btn.disabled = true; }
  else    { btn.classList.remove('loading'); btn.disabled = false; }
}

/* ── Render nav user chip ────────────────────────────────────── */
function renderNavUser(containerId = 'nav-user') {
  const el   = document.getElementById(containerId);
  const user = getUser();
  if (!el || !user) return;
  el.innerHTML = `
    <div class="flex gap-2" style="align-items:center">
      ${avatarHtml(user.username, user.avatar_color, 'sm')}
      <span class="txt-sm fw-600">${escHtml(user.username)}</span>
    </div>
    <button class="btn btn-ghost btn-sm" onclick="handleLogout()">Sign out</button>
  `;
}

function handleLogout() {
  clearAuth();
  window.location.href = 'index.html';
}

/* ── Init (runs on every page) ───────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  applyTheme(getTheme());
  const themeBtn = document.getElementById('theme-btn');
  if (themeBtn) themeBtn.addEventListener('click', toggleTheme);
});