// client/js/dashboard.js
// ─────────────────────────────────────────────────────────────
//  Powers dashboard.html
//  • Fetches and renders all groups
//  • Create-group modal
//  • Join / leave a group
//  • Tab switch: All groups ↔ My groups
// ─────────────────────────────────────────────────────────────

'use strict';

/* ── State ───────────────────────────────────────────────────── */
let allGroups  = [];
let myGroups   = [];
let activeTab  = 'all';  // 'all' | 'mine'

const GROUP_EMOJIS = ['💬','🎯','🚀','⚡','🌊','🔥','💡','🎮','📚','🎵','🌿','🏆'];

/* ── DOM refs ────────────────────────────────────────────────── */
const gridEl      = () => document.getElementById('groups-grid');
const tabAll      = () => document.getElementById('tab-all');
const tabMine     = () => document.getElementById('tab-mine');
const searchEl    = () => document.getElementById('search-input');

/* ── Init ────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async () => {
  if (!requireAuth()) return;

  renderNavUser('nav-user');
  await loadGroups();

  // Tab buttons
  document.getElementById('tab-all') .addEventListener('click', () => switchTab('all'));
  document.getElementById('tab-mine').addEventListener('click', () => switchTab('mine'));

  // Search
  document.getElementById('search-input').addEventListener('input', renderGrid);

  // Create group button
  document.getElementById('create-btn').addEventListener('click', openCreateModal);

  // Create form submit
  document.getElementById('create-form').addEventListener('submit', handleCreate);

  // Load sidebar
  await loadSidebar();
});

/* ── Load sidebar ────────────────────────────────────────────── */
async function loadSidebar() {
  try {
    const { groups } = await api('/groups/mine');
    const list = document.getElementById('sidebar-list');
    if (!groups.length) {
      list.innerHTML = `<p class="txt-xs txt-muted" style="padding:12px 16px">No groups yet.</p>`;
      return;
    }
    const emojis = ['💬','🎯','🚀','⚡','🌊','🔥','💡','🎮','📚','🎵'];
    list.innerHTML = groups.map(g => `
      <div class="chat-list-item"
           onclick="goToChat(${g.id}, '${escHtml(g.name).replace(/'/g,"\\'")}')">
        <div class="chat-list-avatar">${emojis[g.id % emojis.length]}</div>
        <div class="chat-list-info">
          <div class="chat-list-top">
            <div class="chat-list-name">${escHtml(g.name)}</div>
          </div>
          <div class="chat-list-bottom">
            <div class="chat-list-preview">${g.member_count} members</div>
          </div>
        </div>
      </div>
    `).join('');
  } catch (_) {}
}

/* ── Load data ───────────────────────────────────────────────── */
async function loadGroups() {
  showSkeleton();
  try {
    const [allRes, mineRes] = await Promise.all([
      api('/groups'),
      api('/groups/mine'),
    ]);
    allGroups = allRes.groups  || [];
    myGroups  = mineRes.groups || [];
    renderGrid();
  } catch (err) {
    toast(err.message, 'error');
    gridEl().innerHTML = `<div class="empty"><div class="empty-icon anim-float">😕</div>
      <p class="empty-title">Failed to load groups</p>
      <p class="empty-desc">${escHtml(err.message)}</p></div>`;
  }
}

/* ── Tab switching ───────────────────────────────────────────── */
function switchTab(tab) {
  activeTab = tab;
  tabAll().classList.toggle('btn-primary', tab === 'all');
  tabAll().classList.toggle('btn-ghost',   tab !== 'all');
  tabMine().classList.toggle('btn-primary', tab === 'mine');
  tabMine().classList.toggle('btn-ghost',   tab !== 'mine');
  renderGrid();
}

/* ── Render groups grid ──────────────────────────────────────── */
function renderGrid() {
  const q      = (searchEl()?.value || '').toLowerCase().trim();
  const source = activeTab === 'all' ? allGroups : myGroups;

  const filtered = q
    ? source.filter(g =>
        g.name.toLowerCase().includes(q) ||
        (g.description || '').toLowerCase().includes(q)
      )
    : source;

  if (!filtered.length) {
    gridEl().innerHTML = `
      <div class="empty" style="grid-column:1/-1">
        <div class="empty-icon anim-float">${activeTab==='mine'?'🚪':'🔍'}</div>
        <p class="empty-title">${activeTab==='mine'?'No groups joined yet':'No groups found'}</p>
        <p class="empty-desc">${activeTab==='mine'
          ? 'Browse all groups and hit Join to get started.'
          : q ? `No results for "${escHtml(q)}"` : 'Create the first group!'}</p>
      </div>`;
    return;
  }

  gridEl().innerHTML = filtered.map((g, i) => groupCardHtml(g, i)).join('');

  // Attach action buttons
  filtered.forEach(g => {
    const joinBtn  = document.getElementById(`join-${g.id}`);
    const leaveBtn = document.getElementById(`leave-${g.id}`);
    const openBtn  = document.getElementById(`open-${g.id}`);
    if (joinBtn)  joinBtn .addEventListener('click', e => { e.stopPropagation(); handleJoin(g.id, joinBtn); });
    if (leaveBtn) leaveBtn.addEventListener('click', e => { e.stopPropagation(); handleLeave(g.id, leaveBtn); });
    if (openBtn)  openBtn .addEventListener('click', () => goToChat(g.id, g.name));
    // Card click
    document.getElementById(`card-${g.id}`)?.addEventListener('click', () => {
      if (g.is_member) goToChat(g.id, g.name);
    });
  });
}

/* ── Card HTML ───────────────────────────────────────────────── */
function groupCardHtml(g, i) {
  const pct   = Math.round((g.member_count / g.max_members) * 100);
  const emoji = GROUP_EMOJIS[g.id % GROUP_EMOJIS.length];
  const delay = `d${Math.min(i+1,6)}`;
  const isMember = g.is_member || (activeTab === 'mine');

  const coverGradients = ['cover-grad-1','cover-grad-2','cover-grad-3','cover-grad-4'];
  const coverClass = coverGradients[g.id % coverGradients.length];

  return `
  <div class="community-card anim-up ${delay}" id="card-${g.id}">
    <div class="card-cover ${coverClass}">
      <div class="card-cover-avatar">
        <div class="card-cover-avatar-inner">${emoji}</div>
      </div>
    </div>

    <div class="card-body">
      <div class="card-title">${escHtml(g.name)}</div>
      <div class="card-meta">${g.member_count} members · Created by ${escHtml(g.creator_name || 'unknown')}</div>

      <div class="card-desc">${escHtml(g.description || 'No description provided.')}</div>

      <div class="card-progress">
        <div class="card-progress-labels">
          <span>Capacity</span>
          <span>${g.message_count || 0} msgs</span>
        </div>
        <div class="card-progress-track">
          <div class="card-progress-fill" style="width:${pct}%"></div>
        </div>
      </div>

      <div class="card-footer">
        ${isMember
          ? `<button class="card-action-btn card-view-btn" id="open-${g.id}">View Community</button>`
          : pct >= 100
            ? `<button class="card-action-btn card-full-btn" disabled>Full 🔒</button>`
            : `<button class="card-action-btn card-join-btn" id="join-${g.id}">
                 <span class="lbl">Join Community</span>
               </button>`
        }
      </div>
    </div>
  </div>`;
}

/* ── Skeleton ────────────────────────────────────────────────── */
function showSkeleton() {
  gridEl().innerHTML = Array(6).fill('').map(() => `
    <div class="card" style="padding:22px">
      <div class="flex gap-3" style="margin-bottom:14px;align-items:center">
        <div class="skel" style="width:46px;height:46px;border-radius:12px"></div>
        <div style="flex:1">
          <div class="skel" style="height:14px;width:60%;margin-bottom:7px"></div>
          <div class="skel" style="height:11px;width:40%"></div>
        </div>
      </div>
      <div class="skel" style="height:11px;width:90%;margin-bottom:6px"></div>
      <div class="skel" style="height:11px;width:70%;margin-bottom:16px"></div>
      <div class="skel" style="height:5px;width:100%;margin-bottom:14px"></div>
      <div class="flex gap-2">
        <div class="skel" style="height:32px;width:90px;border-radius:8px"></div>
      </div>
    </div>
  `).join('');
}

/* ── Join ────────────────────────────────────────────────────── */
async function handleJoin(groupId, btn) {
  setBtnLoading(btn, true);
  try {
    await api(`/groups/${groupId}/join`, { method: 'POST' });
    toast('Joined group! 🎉', 'success');
    await loadGroups();
  } catch (err) {
    toast(err.message, 'error');
    setBtnLoading(btn, false);
  }
}

/* ── Leave ───────────────────────────────────────────────────── */
async function handleLeave(groupId, btn) {
  if (!confirm('Leave this group?')) return;
  setBtnLoading(btn, true);
  try {
    await api(`/groups/${groupId}/leave`, { method: 'POST' });
    toast('Left group.', 'info');
    await loadGroups();
  } catch (err) {
    toast(err.message, 'error');
    setBtnLoading(btn, false);
  }
}

/* ── Navigate to chat ────────────────────────────────────────── */
function goToChat(groupId, groupName) {
  localStorage.setItem('nx_active_group', JSON.stringify({ id: groupId, name: groupName }));
  window.location.href = `chat.html?gid=${groupId}`;
}

/* ── Create Group Modal ──────────────────────────────────────── */
function openCreateModal() {
  document.getElementById('create-modal').classList.remove('hidden');
  document.getElementById('g-name').focus();
}

function closeCreateModal() {
  document.getElementById('create-modal').classList.add('hidden');
  document.getElementById('create-form').reset();
}

async function handleCreate(e) {
  e.preventDefault();
  const btn  = document.getElementById('create-submit');
  const name = document.getElementById('g-name').value.trim();
  const desc = document.getElementById('g-desc').value.trim();
  const max  = parseInt(document.getElementById('g-max').value) || 50;

  setBtnLoading(btn, true);
  try {
    await api('/groups', { method:'POST', body:{ name, description:desc, max_members:max } });
    toast(`Group "${name}" created! 🚀`, 'success');
    closeCreateModal();
    await loadGroups();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    setBtnLoading(btn, false);
  }
}

// Close modal on overlay click
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('create-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'create-modal') closeCreateModal();
  });
});