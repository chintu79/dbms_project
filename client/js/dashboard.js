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
});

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
  const capClass = pct >= 90 ? 'high' : pct >= 60 ? 'mid' : 'low';
  const emoji = GROUP_EMOJIS[g.id % GROUP_EMOJIS.length];
  const delay = `d${Math.min(i+1,6)}`;
  const isMember = g.is_member || (activeTab === 'mine');

  return `
  <div class="card group-card anim-up ${delay}" id="card-${g.id}" style="cursor:${isMember?'pointer':'default'}">
    <div class="group-card-header">
      <div class="flex gap-3" style="align-items:center">
        <div class="group-icon">${emoji}</div>
        <div>
          <div class="group-name">${escHtml(g.name)}</div>
          <div class="txt-xs txt-muted">by ${escHtml(g.creator_name || 'unknown')}</div>
        </div>
      </div>
      ${isMember ? `<span class="badge badge-accent">Joined</span>` : ''}
    </div>

    <p class="group-desc">${escHtml(g.description || 'No description provided.')}</p>

    <!-- Capacity bar -->
    <div style="margin-bottom:14px">
      <div class="flex between txt-xs txt-muted" style="margin-bottom:5px">
        <span>👥 ${g.member_count} / ${g.max_members} members</span>
        <span>${g.message_count || 0} msgs</span>
      </div>
      <div class="cap-bar">
        <div class="cap-fill ${capClass}" style="width:${pct}%"></div>
      </div>
    </div>

    <!-- Actions -->
    <div class="flex gap-2">
      ${isMember
        ? `<button class="btn btn-primary btn-sm" id="open-${g.id}">Open Chat →</button>
           <button class="btn btn-ghost btn-sm btn-danger" id="leave-${g.id}">Leave</button>`
        : pct >= 100
          ? `<button class="btn btn-sm" disabled style="background:var(--bg-input);color:var(--txt-muted);cursor:not-allowed">Full 🔒</button>`
          : `<button class="btn btn-outline btn-sm" id="join-${g.id}">
               <div class="spin" style="width:13px;height:13px;border:2px solid var(--accent);border-top-color:transparent;border-radius:50%"></div>
               <span class="lbl">Join Group</span>
             </button>`
      }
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