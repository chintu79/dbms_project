// client/js/chat.js
// ─────────────────────────────────────────────────────────────
//  Powers chat.html
//  • Renders message history with JOIN data from the API
//  • Sends messages (POST)
//  • Polls for new messages every 3 seconds
//  • Sidebar: user's groups list
//  • Members panel toggle
// ─────────────────────────────────────────────────────────────

'use strict';

/* ── State ───────────────────────────────────────────────────── */
let currentGroupId   = null;
let currentGroupName = '';
let messages         = [];
let membersList      = [];
let pollTimer        = null;
let lastMsgId        = 0;
let isAtBottom       = true;

/* ── DOM refs ────────────────────────────────────────────────── */
const $ = id => document.getElementById(id);

/* ── Init ────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async () => {
  if (!requireAuth()) return;

  // Get group from URL ?gid=
  const params = new URLSearchParams(location.search);
  currentGroupId = params.get('gid');
  if (!currentGroupId) { window.location.href = 'dashboard.html'; return; }

  // Render nav user info
  renderNavUser('nav-user');

  // Load sidebar (my groups)
  loadSidebar();

  // Load the selected group
  await loadGroup(currentGroupId);

  // Message input listeners
  const inp = $('msg-input');
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });
  inp.addEventListener('input', autoResizeInput);

  $('send-btn').addEventListener('click', sendMessage);

  // Members panel toggle
  $('members-toggle').addEventListener('click', toggleMembersPanel);

  // Scroll detection — pause auto-scroll if user scrolled up
  $('messages-area').addEventListener('scroll', checkScroll);

  // Start polling
  pollTimer = setInterval(pollMessages, 3000);
});

/* ── Load group detail ───────────────────────────────────────── */
async function loadGroup(gid) {
  try {
    const data = await api(`/groups/${gid}`);
    const { group, members, is_member } = data;

    if (!is_member) {
      toast('You are not a member of this group.', 'error');
      setTimeout(() => { window.location.href = 'dashboard.html'; }, 1500);
      return;
    }

    currentGroupName = group.name;
    membersList      = members || [];

    // Update header
    $('chat-group-name').textContent = group.name;
    $('chat-group-meta').textContent =
      `${group.member_count} / ${group.max_members} members · ${group.description || ''}`;

    // Render members panel
    renderMembers();

    // Load messages
    await loadMessages();

  } catch (err) {
    toast(err.message, 'error');
  }
}

/* ── Load message history ────────────────────────────────────── */
async function loadMessages() {
  try {
    const data = await api(`/groups/${currentGroupId}/messages?limit=80`);
    messages = data.messages || [];
    if (messages.length) lastMsgId = messages[messages.length - 1].id;
    renderMessages(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

/* ── Poll for new messages ───────────────────────────────────── */
async function pollMessages() {
  if (!currentGroupId) return;
  try {
    const data = await api(`/groups/${currentGroupId}/messages?limit=60`);
    const newMsgs = data.messages || [];
    if (!newMsgs.length) return;

    const latestId = newMsgs[newMsgs.length - 1].id;
    if (latestId > lastMsgId) {
      // Find only truly new messages
      const fresh = newMsgs.filter(m => m.id > lastMsgId);
      messages = [...messages, ...fresh];
      lastMsgId = latestId;
      appendMessages(fresh);
    }
  } catch (_) { /* silent on poll errors */ }
}

/* ── Render all messages ─────────────────────────────────────── */
function renderMessages(scrollToBottom = false) {
  const area  = $('messages-area');
  const me    = getUser();
  let   html  = '';
  let   lastDate = '';

  messages.forEach(msg => {
    const msgDate = new Date(msg.created_at).toDateString();
    if (msgDate !== lastDate) {
      html += `<div class="date-sep"><span class="date-sep-inner">${dateLabel(msg.created_at)}</span></div>`;
      lastDate = msgDate;
    }
    html += msgBubbleHtml(msg, msg.user_id === me.id);
  });

  area.innerHTML = html || `<div class="empty"><div class="empty-icon anim-float">💬</div>
    <p class="empty-title">No messages yet</p>
    <p class="empty-desc">Be the first to say something!</p></div>`;

  if (scrollToBottom) scrollDown();
}

/* ── Append new messages without full re-render ──────────────── */
function appendMessages(newMsgs) {
  const area = $('messages-area');
  const me   = getUser();

  // Remove empty state if present
  const empty = area.querySelector('.empty');
  if (empty) empty.remove();

  newMsgs.forEach(msg => {
    const div = document.createElement('div');
    div.innerHTML = msgBubbleHtml(msg, msg.user_id === me.id);
    area.appendChild(div.firstElementChild);
  });

  if (isAtBottom) scrollDown();
}

/* ── Message bubble HTML ─────────────────────────────────────── */
function msgBubbleHtml(msg, isOwn) {
  const cls = isOwn ? 'own' : '';
  return `
  <div class="msg-row ${cls}">
    ${!isOwn ? avatarHtml(msg.username, msg.avatar_color, 'xs') : ''}
    <div>
      ${!isOwn ? `<div class="msg-meta">
        <span class="msg-name">${escHtml(msg.username)}</span>
        <span class="msg-time">${clockTime(msg.created_at)}</span>
      </div>` : ''}
      <div class="msg-bubble">${escHtml(msg.content)}</div>
      ${isOwn ? `<div class="msg-meta" style="justify-content:flex-end;margin-top:4px">
        <span class="msg-time">${clockTime(msg.created_at)}</span>
      </div>` : ''}
    </div>
  </div>`;
}

/* ── Send message ────────────────────────────────────────────── */
async function sendMessage() {
  const inp     = $('msg-input');
  const content = inp.value.trim();
  if (!content) return;

  inp.value = '';
  inp.style.height = '';

  const sendBtn = $('send-btn');
  sendBtn.disabled = true;

  try {
    const { message } = await api(`/groups/${currentGroupId}/messages`, {
      method: 'POST',
      body  : { content },
    });

    const me = getUser();
    messages.push(message);
    if (message.id > lastMsgId) lastMsgId = message.id;
    appendMessages([message]);

  } catch (err) {
    toast(err.message, 'error');
    inp.value = content; // restore on failure
  } finally {
    sendBtn.disabled = false;
    inp.focus();
  }
}

/* ── Sidebar ─────────────────────────────────────────────────── */
async function loadSidebar() {
  try {
    const { groups } = await api('/groups/mine');
    const list = $('sidebar-list');
    if (!groups.length) {
      list.innerHTML = `<p class="txt-xs txt-muted" style="padding:12px 11px">No groups yet.</p>`;
      return;
    }
    const emojis = ['💬','🎯','🚀','⚡','🌊','🔥','💡','🎮','📚','🎵'];
    list.innerHTML = groups.map(g => `
      <div class="sidebar-item ${g.id == currentGroupId ? 'active' : ''}"
           onclick="switchGroup(${g.id}, '${escHtml(g.name).replace(/'/g,"\\'")}')">
        <div class="si-icon">${emojis[g.id % emojis.length]}</div>
        <div style="min-width:0">
          <div class="si-name truncate">${escHtml(g.name)}</div>
          <div class="si-count">${g.member_count} members</div>
        </div>
      </div>
    `).join('');
  } catch (_) {}
}

function switchGroup(gid, name) {
  if (gid == currentGroupId) return;
  clearInterval(pollTimer);
  window.location.href = `chat.html?gid=${gid}`;
}

/* ── Members panel ───────────────────────────────────────────── */
function renderMembers() {
  const list = $('members-list');
  $('members-count').textContent = `${membersList.length} members`;

  list.innerHTML = membersList.map(m => `
    <div class="member-item">
      ${avatarHtml(m.username, m.avatar_color, 'xs')}
      <div style="min-width:0">
        <div class="member-name truncate">${escHtml(m.username)}</div>
        <div class="member-role">${m.role}</div>
      </div>
      <div class="online-dot" style="margin-left:auto"></div>
    </div>
  `).join('');
}

function toggleMembersPanel() {
  $('members-panel').classList.toggle('hidden');
}

/* ── Scroll helpers ──────────────────────────────────────────── */
function scrollDown() {
  const area = $('messages-area');
  area.scrollTop = area.scrollHeight;
}

function checkScroll() {
  const area = $('messages-area');
  isAtBottom = area.scrollHeight - area.scrollTop - area.clientHeight < 60;
}

function autoResizeInput() {
  const el = $('msg-input');
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 140) + 'px';
}

/* ── Cleanup on unload ───────────────────────────────────────── */
window.addEventListener('beforeunload', () => clearInterval(pollTimer));