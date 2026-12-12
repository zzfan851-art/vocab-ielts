// 学习伙伴：发现 / 好友 / 消息 / 我的名片
// 依赖 Supabase：partner_profiles / friend_requests / friendships / messages / blocks / partner_reports
import { normalizeProfile, paintAvatar, displayName } from './profile.js';

const TABS = ['discover', 'friends', 'messages', 'profile'];
const REASONS = ['广告或营销', '骚扰或不当言论', '虚假信息', '涉及个人隐私', '其他'];
let deps = {};
let tab = 'discover';
let chatWith = null;
let loading = false;
let channel = null;
let channelClient = null;
let channelFor = null;
let presenceChannel = null;
let presenceClient = null;
let presenceUser = null;
let lastSeenTimer = null;
let search = '';
let chatViewState = null;
let pendingChatScroll = null;
const chatDrafts = new Map();
const chatScrollMemory = new Map();
const markReadInFlight = new Map();
const markReadRetries = new Map();
const state = { me: null, profiles: [], requests: [], friendships: [], messages: [], blocks: [], error: '', onlineIds: new Set(), onlineModes: new Map() };

function client() { return deps.getClient?.() || null; }
function me() { return deps.getUser?.() || null; }
function node(tag, cls, text) { const el = document.createElement(tag); if (cls) el.className = cls; if (text !== undefined) el.textContent = text; return el; }
function status(message) { deps.toast?.(message); }

export function setupPartners(options) {
  deps = options || {};
  document.querySelectorAll('[data-partner-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      tab = btn.dataset.partnerTab;
      document.querySelectorAll('[data-partner-tab]').forEach(b => b.classList.toggle('active', b === btn));
      renderPartners();
    });
  });
  renderPartners();
}

export function openPartnerInbox() {
  tab = 'messages';
  document.querySelectorAll('[data-partner-tab]').forEach(btn => btn.classList.toggle('active', btn.dataset.partnerTab === 'messages'));
  if (document.getElementById('view-partners')?.classList.contains('active')) renderPartners();
}

export function refreshPresenceMode() {
  if (!presenceChannel) return;
  try {
    presenceChannel.track({ user_id: me()?.id || null, mode: deps.getService?.() || '', online_at: Date.now() });
  } catch { /* 忽略 */ }
}

export function refreshPartners() {
  if (!deps.getClient) return;
  if (!me()) {
    state.me = null; state.profiles = []; state.requests = []; state.friendships = []; state.messages = []; state.blocks = [];
    chatWith = null;
    if (channel) { try { channel.unsubscribe(); } catch {} channel = null; channelClient = null; channelFor = null; }
    disconnectPresence();
    resetReadRetry();
    state.onlineIds = new Set(); state.onlineModes = new Map();
    if (document.getElementById('view-partners')?.classList.contains('active')) renderPartners();
    updateBadges();
    return;
  }
  if (document.getElementById('view-partners')?.classList.contains('active')) renderPartners();
  else { load().catch(() => {}); updateBadges(); }
}

function updateBadges() {
  const myId = me()?.id || null;
  const unread = myId ? state.messages.filter(m => m.recipient === myId && !m.read_at).length : 0;
  document.querySelectorAll('.partner-unread').forEach(el => { el.textContent = unread || ''; });
  setNum('partner-msg-count', unread || '');
  setNum('partner-friend-count', state.friendships.length || '');
  deps.onUnread?.(unread);
}
function setNum(id, value) { const el = document.getElementById(id); if (el) el.textContent = value; }

function guestView(container) {
  const wrap = node('div', 'partner-guest');
  const eyebrow = node('div', 'eyebrow', 'STUDY PARTNERS');
  const h = node('h2', undefined, '登录后开启「学习伙伴」');
  const p = node('p', undefined, '学习伙伴需要一个账号：登录后可以填写学习名片、发现同目标的考鸭、发送好友申请、和好友互相发消息。你的邮箱不会展示给其他人。');
  const btn = node('button', 'primary-button', '登录 / 注册');
  btn.type = 'button';
  btn.addEventListener('click', () => deps.openAccount?.());
  const rules = rulesCard();
  wrap.append(eyebrow, h, p, btn, rules);
  container.append(wrap);
}

function rulesCard() {
  const card = node('div', 'partner-rules');
  card.append(node('strong', undefined, '交友守则'));
  const ul = node('ul');
  ['不透露手机号、微信、住址等个人联系方式；', '不发布广告、营销或与学习无关的内容；', '遇到骚扰或不当言论，请使用「举报」或「屏蔽」；', '未成年人请在监护人同意和指导下使用；', '约定线下见面需谨慎，本平台不承担线下风险。'].forEach(text => { const li = node('li', undefined, text); ul.append(li); });
  card.append(ul);
  return card;
}

function avatarNode(profile, sizeClass = '') {
  const holder = node('div', 'partner-avatar ' + sizeClass);
  if (state.onlineIds.has(profile.user_id)) holder.classList.add('online');
  const name = profile.display_name || '雅思考生';
  paintAvatar(holder, { ...normalizeProfile(profile.avatar || {}), name }, name);
  return holder;
}
function profileOf(userId) { return state.profiles.find(p => p.user_id === userId) || { user_id: userId, display_name: '雅思考生' }; }
function friendIdOf(row) { const myId = me()?.id; return row.user_a === myId ? row.user_b : row.user_a; }
function friendRows() { return state.friendships.map(f => ({ ...f, user_id: friendIdOf(f) })); }
function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay ? d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
}
function bandText(band) { return band == null ? '' : `目标 Band ${Number(band).toFixed(1)}`; }
function examText(date) { return date ? `考试 ${String(date).slice(5, 10)}` : ''; }

function tag(profile) {
  const parts = [bandText(profile.target_band), examText(profile.exam_date)].filter(Boolean);
  if (!parts.length) return null;
  return node('small', 'partner-meta', parts.join(' · '));
}

function partnerCard(profile, options = {}) {
  const card = node('article', 'partner-card');
  const head = node('div', 'partner-card-head');
  head.append(avatarNode(profile));
  const nameBox = node('div', 'partner-name');
  nameBox.append(node('strong', undefined, profile.display_name || '雅思考生'));
  const meta = tag(profile);
  if (meta) nameBox.append(meta);
  if (options.kind === 'friend') {
    if (state.onlineIds.has(profile.user_id)) nameBox.append(node('small', 'partner-online-text', onlineLabel(profile.user_id)));
    else {
      const seen = relativeTime(profile.last_seen_at);
      if (seen) nameBox.append(node('small', 'partner-online-text offline', seen));
    }
  }
  head.append(nameBox);
  card.append(head);
  if (profile.bio) card.append(node('p', 'partner-bio', profile.bio));
  const actions = node('div', 'partner-actions');
  if (options.kind === 'discover') {
    if (options.friend) {
      const b = node('button', 'secondary-button', '已是好友'); b.type = 'button'; b.disabled = true; actions.append(b);
    } else if (options.requested) {
      const b = node('button', 'secondary-button', '已发送申请'); b.type = 'button'; b.disabled = true; actions.append(b);
    } else {
      const b = node('button', 'primary-button', '加好友'); b.type = 'button';
      b.addEventListener('click', async () => {
        b.disabled = true; b.textContent = '发送中…';
        try { await client().rpc('send_friend_request', { target: profile.user_id, msg: null }); status('好友申请已发送'); await renderPartners(); }
        catch (err) { b.disabled = false; b.textContent = '加好友'; status(err.message?.includes('already friends') ? '你们已经是好友了' : (err.message?.includes('blocked') ? '暂时无法添加该用户' : '发送失败：' + (err.message || '请稍后再试'))); }
      });
      actions.append(b);
    }
  } else if (options.kind === 'friend') {
    const chat = node('button', 'primary-button', '消息'); chat.type = 'button';
    chat.addEventListener('click', () => { tab = 'messages'; chatWith = profile.user_id; document.querySelectorAll('[data-partner-tab]').forEach(b => b.classList.toggle('active', b.dataset.partnerTab === 'messages')); renderPartners(); });
    actions.append(chat);
  }
  const report = node('button', 'text-button', '举报'); report.type = 'button';
  report.addEventListener('click', () => openReport(profile));
  const block = node('button', 'text-button danger-text', '屏蔽'); block.type = 'button';
  block.addEventListener('click', () => blockUser(profile));
  actions.append(report, block);
  card.append(actions);
  return card;
}

export async function renderPartners() {
  const body = document.getElementById('partner-body');
  if (!body) return;
  const user = me();
  if (!user) { body.replaceChildren(); guestView(body); updateBadges(); return; }
  if (loading) return;
  captureChatViewState();
  loading = true;
  body.replaceChildren(node('p', 'partner-loading', '正在加载学习伙伴…'));
  try {
    await load();
    state.error = '';
  } catch (err) {
    state.error = err.message || '加载失败';
  }
  loading = false;
  body.replaceChildren();
  if (state.error) {
    body.append(node('p', 'empty-state', '加载失败：' + state.error));
    const retry = node('button', 'secondary-button', '重新加载'); retry.type = 'button'; retry.addEventListener('click', renderPartners);
    body.append(retry);
    return;
  }
  if (tab === 'discover') renderDiscover(body);
  else if (tab === 'friends') renderFriends(body);
  else if (tab === 'messages') renderMessages(body);
  else renderProfile(body);
  restoreChatViewState();
  if (pendingChatScroll) {
    const box = document.querySelector('.partner-chat-messages');
    if (box && pendingChatScroll.friend === chatWith) {
      const saved = pendingChatScroll.saved;
      box.scrollTop = saved && !saved.atBottom ? saved.scrollTop : box.scrollHeight;
    }
    pendingChatScroll = null;
  }
  updateBadges();
}

async function load() {
  const c = client();
  const myId = me().id;
  const [profiles, requests, friendships, messages, blocks] = await Promise.all([
    c.from('partner_profiles').select('*').limit(300),
    c.from('friend_requests').select('*').order('created_at', { ascending: false }).limit(100),
    c.from('friendships').select('*'),
    c.from('messages').select('*').or(`sender.eq.${myId},recipient.eq.${myId}`).order('created_at', { ascending: false }).limit(300),
    c.from('blocks').select('*').eq('blocker', myId)
  ]);
  for (const result of [profiles, requests, friendships, messages, blocks]) if (result.error) throw result.error;
  state.me = myId;
  state.profiles = profiles.data || [];
  state.requests = (requests.data || []).filter(r => r.status === 'pending');
  state.friendships = friendships.data || [];
  state.messages = (messages.data || []).reverse();
  state.blocks = blocks.data || [];
  connectRealtime();
  connectPresence();
  touchLastSeen();
  if (chatWith && !friendRows().some(f => f.user_id === chatWith)) chatWith = null;
}

function blockedIds() { return new Set(state.blocks.map(b => b.blocked)); }

function renderDiscover(container) {
  const rules = rulesCard();
  const head = node('div', 'partner-filter');
  const input = document.createElement('input');
  input.type = 'search'; input.placeholder = '搜索昵称或介绍…'; input.value = search;
  input.setAttribute('aria-label', '搜索学习伙伴');
  head.append(input);
  container.append(head);
  const grid = node('div', 'partner-grid');
  const section = node('div', 'partner-section');
  section.append(node('h2', 'partner-section-title', '发现伙伴'), grid, rules);
  function paint() {
    const myId = me().id;
    const blocked = blockedIds();
    const friendIds = new Set(friendRows().map(f => f.user_id));
    const sent = new Set(state.requests.filter(r => r.from_user === myId).map(r => r.to_user));
    let list = state.profiles.filter(p => p.user_id !== myId && p.discoverable !== false && !blocked.has(p.user_id));
    if (search) list = list.filter(p => `${p.display_name || ''} ${p.bio || ''}`.toLowerCase().includes(search));
    grid.replaceChildren();
    if (!list.length) {
      const empty = node('div', 'empty-state partner-empty');
      empty.append(node('p', undefined, search ? '没有找到匹配的伙伴。' : '暂时还没有公开的学习名片。填写「我的名片」并开启公开，就会出现在这里。'));
      const go = node('button', 'secondary-button', '去填写名片'); go.type = 'button';
      go.addEventListener('click', () => { tab = 'profile'; document.querySelectorAll('[data-partner-tab]').forEach(b => b.classList.toggle('active', b.dataset.partnerTab === 'profile')); renderPartners(); });
      empty.append(go); grid.append(empty);
    } else {
      list.slice(0, 60).forEach(p => grid.append(partnerCard(p, { kind: 'discover', friend: friendIds.has(p.user_id), requested: sent.has(p.user_id) })));
    }
  }
  input.addEventListener('input', () => { search = input.value.trim().toLowerCase(); paint(); });
  paint();
  container.append(section);
}

function renderFriends(container) {
  const myId = me().id;
  const incoming = state.requests.filter(r => r.to_user === myId);
  const outgoing = state.requests.filter(r => r.from_user === myId);
  const wrap = node('div', 'partner-section');
  wrap.append(node('h2', 'partner-section-title', '好友申请'));
  if (!incoming.length) wrap.append(node('p', 'partner-empty-line', '暂无收到的好友申请。'));
  incoming.forEach(req => {
    const p = profileOf(req.from_user);
    const row = node('div', 'partner-request');
    row.append(avatarNode(p, 'small'));
    const copy = node('div', 'partner-name');
    copy.append(node('strong', undefined, p.display_name || '雅思考生'));
    if (req.message) copy.append(node('small', undefined, '“' + req.message + '”'));
    row.append(copy);
    const ops = node('div', 'partner-request-ops');
    const yes = node('button', 'primary-button', '接受'); yes.type = 'button';
    yes.addEventListener('click', async () => { yes.disabled = true; try { await client().rpc('accept_friend_request', { req_id: req.id }); status('已添加好友'); await renderPartners(); } catch (err) { yes.disabled = false; status('操作失败：' + (err.message || '请重试')); } });
    const no = node('button', 'secondary-button', '拒绝'); no.type = 'button';
    no.addEventListener('click', async () => { no.disabled = true; try { await client().rpc('decline_friend_request', { req_id: req.id }); await renderPartners(); } catch (err) { no.disabled = false; status('操作失败：' + (err.message || '请重试')); } });
    ops.append(yes, no); row.append(ops); wrap.append(row);
  });
  if (outgoing.length) {
    wrap.append(node('h3', 'partner-subtitle', '我发出的申请'));
    outgoing.forEach(req => { const p = profileOf(req.to_user); const row = node('div', 'partner-outgoing'); row.append(node('span', undefined, `${p.display_name || '雅思考生'}`), node('small', undefined, '等待对方接受')); wrap.append(row); });
  }
  const friends = friendRows();
  const onlineCount = friends.filter(f => state.onlineIds.has(f.user_id)).length;
  wrap.append(node('h2', 'partner-section-title', onlineCount ? `我的好友 · ${onlineCount} 人在线` : '我的好友'));
  if (!friends.length) wrap.append(node('p', 'partner-empty-line', '还没有好友，去「发现伙伴」发出第一个好友申请吧。'));
  else {
    const grid = node('div', 'partner-grid');
    friends.forEach(f => grid.append(partnerCard(profileOf(f.user_id), { kind: 'friend' })));
    wrap.append(grid);
  }
  container.append(wrap);
}

function lastMessageWith(friendId) {
  const myId = me().id;
  const list = state.messages.filter(m => (m.sender === myId && m.recipient === friendId) || (m.sender === friendId && m.recipient === myId));
  return list[list.length - 1] || null;
}
function unreadFrom(friendId) { const myId = me().id; return state.messages.filter(m => m.sender === friendId && m.recipient === myId && !m.read_at).length; }

function captureChatViewState() {
  const form = document.querySelector('.partner-chat-form');
  const input = form?.querySelector('input');
  if (!input || !chatWith) return;
  chatDrafts.set(chatWith, input.value);
  chatViewState = {
    friend: chatWith,
    draft: input.value,
    focused: document.activeElement === input,
    selectionStart: input.selectionStart,
    selectionEnd: input.selectionEnd
  };
}

function restoreChatViewState() {
  const saved = chatViewState;
  chatViewState = null;
  if (!saved || saved.friend !== chatWith) return;
  const input = document.querySelector('.partner-chat-form input');
  if (!input) return;
  if (saved.draft && input.value !== saved.draft) input.value = saved.draft;
  if (saved.focused) {
    input.focus({ preventScroll: true });
    if (saved.selectionStart != null) {
      const start = Math.min(saved.selectionStart, input.value.length);
      const end = Math.min(saved.selectionEnd ?? start, input.value.length);
      try { input.setSelectionRange(start, end); } catch { /* 输入类型不支持选区 */ }
    }
  }
}

function renderMessages(container) {
  const friends = friendRows();
  const wrap = node('div', 'partner-chat' + (chatWith ? ' has-chat' : ''));
  const listPane = node('div', 'partner-chat-list');
  listPane.append(node('h2', 'partner-section-title', '消息'));
  if (!friends.length) {
    listPane.append(node('p', 'partner-empty-line', '添加好友后就可以开始聊天了。'));
  } else {
    friends.sort((a, b) => String(lastMessageWith(b.user_id)?.created_at || '').localeCompare(String(lastMessageWith(a.user_id)?.created_at || '')));
    friends.forEach(f => {
      const p = profileOf(f.user_id); const last = lastMessageWith(f.user_id); const unread = unreadFrom(f.user_id);
      const row = node('button', 'partner-conversation' + (chatWith === f.user_id ? ' active' : ''));
      row.type = 'button';
      row.append(avatarNode(p, 'small'));
      const copy = node('div', 'partner-name');
      copy.append(node('strong', undefined, p.display_name || '雅思考生'));
      copy.append(node('small', undefined, last ? (last.sender === me().id ? `我：${last.body} · ${last.read_at ? '已读' : '未读'}` : last.body) : '开始聊天'));
      if (state.onlineIds.has(f.user_id)) copy.append(node('small', 'partner-online-text', onlineLabel(f.user_id)));
      else { const seen = relativeTime(p.last_seen_at); if (seen) copy.append(node('small', 'partner-online-text offline', seen)); }
      row.append(copy);
      if (unread) row.append(node('span', 'partner-badge', String(unread)));
      row.addEventListener('click', () => { chatWith = f.user_id; markRead(f.user_id); renderPartners(); });
      listPane.append(row);
    });
  }
  wrap.append(listPane);
  const chatPane = node('div', 'partner-chat-pane');
  const friend = friends.find(f => f.user_id === chatWith);
  if (!friend) {
    chatPane.append(node('p', 'partner-empty-line', '选择一位好友开始聊天。'));
  } else {
    const p = profileOf(friend.user_id);
    const head = node('div', 'partner-chat-head');
    const back = node('button', 'text-button partner-back', '← 返回'); back.type = 'button';
    back.addEventListener('click', () => { chatWith = null; renderPartners(); });
    const who = node('div', 'partner-name');
    who.append(node('strong', undefined, p.display_name || '雅思考生'));
    head.append(back, who); chatPane.append(head);
    const box = node('div', 'partner-chat-messages');
    const msgs = state.messages.filter(m => (m.sender === me().id && m.recipient === friend.user_id) || (m.sender === friend.user_id && m.recipient === me().id)).slice(-100);
    if (!msgs.length) box.append(node('p', 'partner-empty-line', '打个招呼吧，可以聊聊今天的学习计划。'));
    msgs.forEach(m => {
      const bubble = node('div', 'partner-bubble' + (m.sender === me().id ? ' mine' : ''));
      bubble.append(node('span', undefined, m.body));
      const meta = node('small', undefined, shortDate(m.created_at));
      if (m.sender === me().id) meta.textContent = `${shortDate(m.created_at)} · ${m.read_at ? '已读' : '未读'}`;
      bubble.append(meta);
      box.append(bubble);
    });
    chatPane.append(box);
    const rememberScroll = () => {
      chatScrollMemory.set(friend.user_id, { scrollTop: box.scrollTop, atBottom: box.scrollTop + box.clientHeight >= box.scrollHeight - 24 });
    };
    box.addEventListener('scroll', rememberScroll, { passive: true });
    pendingChatScroll = { friend: friend.user_id, saved: chatScrollMemory.get(friend.user_id) };
    const form = node('form', 'partner-chat-form');
    const input = document.createElement('input');
    input.type = 'text'; input.maxLength = 800; input.placeholder = '输入消息（最多 800 字）'; input.setAttribute('aria-label', '消息内容');
    input.value = chatDrafts.get(friend.user_id) || '';
    input.addEventListener('input', () => {
      if (input.value) chatDrafts.set(friend.user_id, input.value);
      else chatDrafts.delete(friend.user_id);
    });
    const send = node('button', 'primary-button', '发送'); send.type = 'submit';
    form.append(input, send);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const body = input.value.trim(); if (!body) return;
      send.disabled = true;
      try {
        const { data, error } = await client().from('messages').insert({ sender: me().id, recipient: friend.user_id, body }).select().single();
        if (error) throw error;
        if (data && !state.messages.some(m => m.id === data.id)) state.messages.push(data);
        chatDrafts.delete(friend.user_id);
        input.value = ''; renderPartners();
      } catch (err) { send.disabled = false; status('发送失败：' + (err.message || '请稍后再试')); }
    });
    chatPane.append(form);
    markRead(friend.user_id);
  }
  wrap.append(chatPane);
  container.append(wrap);
}

function clearReadRetry(friendId) {
  const retry = markReadRetries.get(friendId);
  if (retry?.timer) clearTimeout(retry.timer);
  markReadRetries.delete(friendId);
}

function resetReadRetry() {
  for (const friendId of markReadRetries.keys()) clearReadRetry(friendId);
  markReadInFlight.clear();
}

async function markRead(friendId) {
  const myId = me()?.id; if (!myId) return;
  const hasUnread = () => state.messages.some(m => m.sender === friendId && m.recipient === myId && !m.read_at);
  if (!hasUnread()) { clearReadRetry(friendId); return; }
  if (markReadInFlight.get(friendId)) return;
  if (markReadRetries.get(friendId)?.timer) return;
  markReadInFlight.set(friendId, true);
  const now = new Date().toISOString();
  try {
    const { error } = await client().from('messages').update({ read_at: now }).eq('recipient', myId).eq('sender', friendId).is('read_at', null);
    if (error) throw error;
    // 写入成功后才清除本地未读，避免数据库失败时错误地“已读”。
    state.messages = state.messages.map(m => (m.sender === friendId && m.recipient === myId && !m.read_at ? { ...m, read_at: now } : m));
    clearReadRetry(friendId);
    updateBadges();
    if (!loading && document.getElementById('view-partners')?.classList.contains('active')) renderPartners();
  } catch (err) {
    const attempt = (markReadRetries.get(friendId)?.attempts || 0) + 1;
    if (attempt <= 3) {
      const timer = setTimeout(() => {
        const current = markReadRetries.get(friendId);
        if (current) current.timer = null;
        markRead(friendId);
      }, 1500 * attempt);
      markReadRetries.set(friendId, { attempts: attempt, timer });
    } else {
      markReadRetries.delete(friendId);
      status('已读状态同步失败，请稍后重试');
    }
  } finally {
    markReadInFlight.delete(friendId);
  }
}

function renderProfile(container) {
  const myId = me().id;
  const own = state.profiles.find(p => p.user_id === myId) || {};
  const appProfile = deps.getProfile?.() || {};
  const wrap = node('div', 'partner-section');
  wrap.append(node('h2', 'partner-section-title', '我的名片'));
  const card = node('div', 'partner-profile-card');
  const avatar = avatarNode({ ...own, display_name: own.display_name || appProfile.name || displayName(appProfile, me().email), avatar: appProfile }, 'large');
  card.append(avatar);
  card.append(node('p', 'partner-empty-line', '头像与「账号资料」共用，可在右上角账号面板修改。'));
  card.append(node('p', 'partner-online-self', '在线状态：已开启，雅思 / 四级互通，好友可以看到你是否在线。'));
  const form = node('form', 'partner-form');
  const nameLabel = node('label', undefined, '昵称');
  const nameInput = document.createElement('input'); nameInput.maxLength = 20; nameInput.value = own.display_name || appProfile.name || ''; nameInput.placeholder = '例如：雅思冲 7 的小王';
  nameLabel.append(nameInput);
  const bioLabel = node('label', undefined, '一句话介绍');
  const bioInput = document.createElement('textarea'); bioInput.maxLength = 160; bioInput.rows = 3; bioInput.value = own.bio || ''; bioInput.placeholder = '目标、备考阶段、想找什么样的学习伙伴…';
  bioLabel.append(bioInput);
  const bandLabel = node('label', undefined, '目标分数');
  const bandInput = document.createElement('input'); bandInput.type = 'number'; bandInput.min = '0'; bandInput.max = '9'; bandInput.step = '0.5'; bandInput.value = own.target_band ?? '';
  bandLabel.append(bandInput);
  const dateLabel = node('label', undefined, '考试日期');
  const dateInput = document.createElement('input'); dateInput.type = 'date'; dateInput.value = own.exam_date || '';
  dateLabel.append(dateInput);
  const discoverLabel = node('label', 'partner-check');
  const discoverInput = document.createElement('input'); discoverInput.type = 'checkbox'; discoverInput.checked = own.discoverable !== false;
  discoverLabel.append(discoverInput, document.createTextNode(' 在「发现伙伴」公开展示我的名片'));
  const save = node('button', 'primary-button', '保存名片'); save.type = 'submit';
  form.append(nameLabel, bioLabel, bandLabel, dateLabel, discoverLabel, save);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    save.disabled = true; save.textContent = '保存中…';
    try {
      const row = {
        user_id: myId,
        display_name: (nameInput.value.trim() || appProfile.name || '雅思考生').slice(0, 20),
        bio: bioInput.value.trim().slice(0, 160) || null,
        target_band: bandInput.value === '' ? null : Math.min(9, Math.max(0, Number(bandInput.value))),
        exam_date: dateInput.value || null,
        discoverable: discoverInput.checked,
        avatar: appProfile,
        updated_at: new Date().toISOString()
      };
      const { error } = await client().from('partner_profiles').upsert(row);
      if (error) throw error;
      status('名片已保存');
      await renderPartners();
    } catch (err) { save.disabled = false; save.textContent = '保存名片'; status('保存失败：' + (err.message || '请稍后再试')); }
  });
  card.append(form);
  wrap.append(card);
  const safety = rulesCard();
  wrap.append(safety);
  if (state.blocks.length) {
    wrap.append(node('h3', 'partner-subtitle', '已屏蔽的用户'));
    state.blocks.forEach(b => {
      const p = profileOf(b.blocked);
      const row = node('div', 'partner-outgoing');
      row.append(node('span', undefined, p.display_name || '用户'));
      const un = node('button', 'text-button', '解除屏蔽'); un.type = 'button';
      un.addEventListener('click', async () => {
        try { await client().from('blocks').delete().eq('blocker', me().id).eq('blocked', b.blocked); status('已解除屏蔽'); await renderPartners(); }
        catch (err) { status('操作失败：' + (err.message || '请重试')); }
      });
      row.append(un); wrap.append(row);
    });
  }
  container.append(wrap);
}

async function blockUser(profile) {
  if (!window.confirm(`屏蔽 ${profile.display_name || '该用户'}？屏蔽后你们互相不再出现在推荐中，也无法发消息。`)) return;
  try {
    const { error } = await client().from('blocks').insert({ blocker: me().id, blocked: profile.user_id });
    if (error && error.code !== '23505') throw error;
    try { await client().rpc('remove_friend', { other: profile.user_id }); } catch { /* 不是好友时忽略 */ }
    status('已屏蔽该用户');
    await renderPartners();
  } catch (err) { status('屏蔽失败：' + (err.message || '请稍后再试')); }
}

function openReport(profile) {
  const overlay = node('div', 'modal-backdrop partner-report-backdrop');
  overlay.setAttribute('aria-hidden', 'false');
  const modal = node('section', 'partner-report-modal');
  const head = node('div', 'partner-report-head');
  head.append(node('h2', undefined, '举报 ' + (profile.display_name || '该用户')));
  const close = node('button', 'text-button', '关闭'); close.type = 'button';
  close.addEventListener('click', () => overlay.remove());
  head.append(close); modal.append(head);
  const form = node('form', 'partner-form');
  const reasonLabel = node('label', undefined, '举报原因');
  const reason = document.createElement('select');
  REASONS.forEach(r => { const o = document.createElement('option'); o.value = r; o.textContent = r; reason.append(o); });
  reasonLabel.append(reason);
  const detailLabel = node('label', undefined, '补充说明（选填）');
  const detail = document.createElement('textarea'); detail.rows = 3; detail.maxLength = 500; detail.placeholder = '请描述发生了什么，方便我们处理…';
  detailLabel.append(detail);
  const alsoBlock = node('label', 'partner-check');
  const blockCheck = document.createElement('input'); blockCheck.type = 'checkbox';
  alsoBlock.append(blockCheck, document.createTextNode(' 同时屏蔽该用户'));
  const submit = node('button', 'primary-button', '提交举报'); submit.type = 'submit';
  form.append(reasonLabel, detailLabel, alsoBlock, submit);
  form.addEventListener('submit', async e => {
    e.preventDefault(); submit.disabled = true;
    try {
      const { error } = await client().from('partner_reports').insert({ reporter: me().id, reported: profile.user_id, reason: reason.value, detail: detail.value.trim().slice(0, 500) || null });
      if (error) throw error;
      if (blockCheck.checked) await client().from('blocks').insert({ blocker: me().id, blocked: profile.user_id }).then(() => {});
      status('举报已提交，我们会尽快处理'); overlay.remove(); await renderPartners();
    } catch (err) { submit.disabled = false; status('举报提交失败：' + (err.message || '请重试')); }
  });
  modal.append(form);
  overlay.append(modal);
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
  document.body.append(overlay);
}

function disconnectPresence() {
  if (presenceChannel) { try { presenceChannel.unsubscribe(); } catch { /* 忽略 */ } }
  presenceChannel = null; presenceClient = null; presenceUser = null;
  if (lastSeenTimer) { clearInterval(lastSeenTimer); lastSeenTimer = null; }
  state.onlineIds = new Set();
}

function touchLastSeen() {
  const c = client(); const myId = me()?.id;
  if (!c || !myId) return;
  const now = new Date().toISOString();
  try {
    c.from('partner_profiles').update({ last_seen_at: now }).eq('user_id', myId).then(() => {}, () => {});
  } catch { /* 忽略 */ }
  state.profiles = state.profiles.map(p => (p.user_id === myId ? { ...p, last_seen_at: now } : p));
  if (!lastSeenTimer) lastSeenTimer = setInterval(touchLastSeen, 60000);
}

export function pickLatestPresence(list) {
  if (!Array.isArray(list) || !list.length) return null;
  return list.reduce((latest, meta) => {
    const time = Number(meta?.online_at) || 0;
    const latestTime = Number(latest?.online_at) || 0;
    return !latest || time >= latestTime ? meta : latest;
  }, null);
}

function connectPresence() {
  const c = client(); const myId = me()?.id;
  if (!c || !myId) return;
  if (presenceChannel && presenceClient === c && presenceUser === myId) return;
  disconnectPresence();
  presenceClient = c; presenceUser = myId;
  try {
    presenceChannel = c.channel('online-partners', { config: { presence: { key: myId } } });
    const updateOnline = () => {
      try {
        const map = presenceChannel.presenceState() || {};
        state.onlineIds = new Set(Object.keys(map));
        state.onlineModes = new Map();
        for (const [id, list] of Object.entries(map)) {
          const latest = pickLatestPresence(list);
          state.onlineModes.set(id, latest?.mode || '');
        }
      } catch { state.onlineIds = new Set(); state.onlineModes = new Map(); }
      const typing = document.activeElement?.closest?.('.partner-chat-form');
      if (document.getElementById('view-partners')?.classList.contains('active') && !typing) renderPartners();
      else updateBadges();
    };
    presenceChannel.on('presence', { event: 'sync' }, updateOnline);
    presenceChannel.on('presence', { event: 'join' }, updateOnline);
    presenceChannel.on('presence', { event: 'leave' }, updateOnline);
    presenceChannel.subscribe(status => {
      if (status === 'SUBSCRIBED') {
        try { presenceChannel.track({ user_id: myId, mode: deps.getService?.() || '', online_at: Date.now() }); } catch { /* 忽略 */ }
        const myIdNow = myId;
        const now = new Date().toISOString();
        try { c.from('partner_profiles').update({ last_seen_at: now }).eq('user_id', myIdNow).then(() => {}, () => {}); } catch { /* 忽略 */ }
      }
    });
  } catch { /* Realtime 不可用时静默降级 */ }
}

function serviceLabel(mode) { return mode === 'cet4' ? '四级' : mode === 'ielts' ? '雅思' : ''; }
function onlineLabel(userId) {
  if (state.onlineIds.has(userId)) {
    const mode = serviceLabel(state.onlineModes.get(userId));
    return mode ? `● 在线 · ${mode}` : '● 在线';
  }
  return '';
}
function relativeTime(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 0) return '';
  const minutes = Math.floor(diff / 60000);
  if (minutes < 2) return '刚刚在线';
  if (minutes < 60) return `${minutes} 分钟前在线`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前在线`;
  return `${Math.floor(hours / 24)} 天前在线`;
}

function connectRealtime() {
  const c = client(); const myId = me()?.id;
  if (!c || !myId) return;
  if (channel && channelClient === c && channelFor === myId) return;
  channel?.unsubscribe?.();
  channelClient = c;
  channelFor = myId;
  channel = c.channel('partner-messages-' + myId);
  channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient=eq.${myId}` }, payload => {
    const row = payload?.new;
    if (!row || state.messages.some(m => m.id === row.id)) return;
    state.messages.push(row);
    if (chatWith === row.sender) markRead(row.sender);
    if (document.getElementById('view-partners')?.classList.contains('active')) renderPartners(); else updateBadges();
  });
  channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `sender=eq.${myId}` }, payload => {
    const row = payload?.new;
    if (!row) return;
    const index = state.messages.findIndex(m => m.id === row.id);
    if (index >= 0) state.messages[index] = row;
    else state.messages.push(row);
    if (document.getElementById('view-partners')?.classList.contains('active')) renderPartners(); else updateBadges();
  });
  channel.subscribe();
}
