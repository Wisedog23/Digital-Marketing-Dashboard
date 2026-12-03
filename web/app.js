/* Content Calendar: super admin > admin > user > client, on Supabase.
   Routes: #/ home · #/calendars · #/admins · #/users · #/announcements · #/c/<id>[/list|/approvals|/settings]
           #/join/<client link> · #/invite/<team invite> · #/super (enter the super admin code) */
(() => {
'use strict';
const CFG = window.CC_CONFIG || {};
const APP = CFG.appName || 'Content Calendar';
const FORMATS = ['Carousel', 'Single post', 'Reel'];
const STATUSES = ['Idea', 'Draft', 'Ready', 'Scheduled', 'Posted'];
const THEME_KEYS = ['dream', 'worry', 'skeptic', 'life'];
const ROLE_LABEL = {superadmin: 'Super admin', admin: 'Admin', user: 'User', client: 'Client', none: 'Guest'};
const IMG_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const a = String(s).split('-').map(Number); return new Date(a[0], (a[1] || 1) - 1, a[2] || 1); };
const nice = (s, o) => s ? parse(s).toLocaleDateString('en-US', o || {weekday: 'short', month: 'short', day: 'numeric'}) : '';
const fmtWhen = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}); };
const ago = iso => { if (!iso) return 'never'; const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
const initials = n => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const store = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const base = () => location.origin + location.pathname;
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3200); }
const errMsg = e => { const m = (e && (e.message || e.error_description)) || ''; return /row-level security|permission|only |admins only|can’t/i.test(m) ? 'You don’t have permission to do that.' : m ? 'Something went wrong: ' + m : 'Something went wrong. Try again.'; };

const IC = {
  dash: '<rect x="3.5" y="3.5" width="7" height="8" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="5" rx="1.5"/><rect x="13.5" y="11.5" width="7" height="9" rx="1.5"/><rect x="3.5" y="14.5" width="7" height="6" rx="1.5"/>',
  cal: '<path d="M4 6.5h16M8 3v4M16 3v4"/><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 11h2M14 11h2M8 15h2M14 15h2"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  check: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.8-5"/>',
  mega: '<path d="M4 10v4a1 1 0 0 0 1 1h2l6 4V5L7 9H5a1 1 0 0 0-1 1Z"/><path d="M17 9a4 4 0 0 1 0 6M19.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9.5" r="2.4"/><path d="M15.5 14.2A4.5 4.5 0 0 1 21 18.5"/>',
  shield: '<path d="M12 3 5 6v5.5c0 4.2 2.9 7.9 7 9.5 4.1-1.6 7-5.3 7-9.5V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  warn: '<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.2M12 17.2v.1"/>',
  down: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>'
};
const ico = k => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>';

// ---------------------------------------------------------------- state & api
const S = {user: null, name: '', realRole: 'none', role: 'none', stats: null, anns: [], team: null,
  ws: null, wsRole: null, posts: [], approvals: {}, comments: [], members: [], open: null, draft: null, dirty: false,
  view: read('cc-view') || 'calendar', month: null, f: {theme: 'all', format: 'all', status: 'all', review: 'all', q: ''},
  newInvite: null, wsChan: null, loadSeq: 0};
let sb;
const api = {
  media: p => p ? String(CFG.supabaseUrl).replace(/\/$/, '') + '/storage/v1/object/public/media/' + String(p).split('/').map(encodeURIComponent).join('/') : '',
  async rpc(fn, args) { const {data, error} = await sb.rpc(fn, args || {}); if (error) throw error; return data; },
  async q(p) { const {data, error} = await p; if (error) throw error; return data; }
};
const pvPath = v => typeof v === 'string' ? v : (v && (v.path || v.id)) || '';
const isTeam = () => ['superadmin', 'admin', 'user'].includes(S.role);
const isAdminUp = () => S.role === 'superadmin' || S.role === 'admin';
const canEditWs = () => isTeam() && (S.wsRole === 'owner' || S.wsRole === 'admin');
const canApprove = () => S.wsRole === 'reviewer' || (isAdminUp() && S.wsRole === 'owner');
const canComment = () => !!S.wsRole && S.wsRole !== 'viewer';
const isApproved = p => !!(p && S.approvals[p.id]);
const themes = () => (S.ws && Array.isArray(S.ws.themes) && S.ws.themes.length ? S.ws.themes : [['Theme 1', 'dream'], ['Theme 2', 'worry'], ['Theme 3', 'skeptic'], ['Theme 4', 'life']]);
const tcls = t => (themes().find(x => x[0] === t) || ['', ''])[1];
const logoHTML = (ws, cl) => ws && ws.logo_path ? '<img class="' + (cl || 'logo') + '" src="' + esc(api.media(ws.logo_path)) + '" alt="">' : '<span class="' + (cl || 'logo') + ' ph" aria-hidden="true">' + esc(initials(ws && ws.name)) + '</span>';

// ---------------------------------------------------------------- boot
async function boot() {
  if (!window.supabase || !CFG.supabaseUrl || !CFG.supabaseAnonKey) { gate('Can’t start', 'The calendar couldn’t load its database connection. Check your internet connection and reload.'); return; }
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: false}});
  let session = null;
  try { session = (await sb.auth.getSession()).data.session; } catch (e) {}
  if (!session) {
    const r = await sb.auth.signInAnonymously();
    if (r.error) { gate('Can’t open the calendar', /anonymous/i.test(r.error.message || '') ? 'Anonymous sign-ins are turned off in Supabase. Turn on “Allow anonymous sign-ins” under Authentication › Sign In / Providers, then reload.' : esc(r.error.message || 'Check your connection and reload.')); return; }
    session = r.data.session;
  }
  S.user = session.user;
  S.name = read('cc-name') || '';
  if (!S.name) { renderName(); return; }
  await afterName();
}
async function afterName() {
  sb.rpc('hello', {my_name: S.name}).then(() => {}, () => {});
  await refreshAccess();
  subscribeAnns(); loadAnns();
  window.addEventListener('hashchange', route);
  route();
}
async function refreshAccess() {
  try { S.realRole = (await api.rpc('my_access')).role || 'none'; }
  catch (e) {
    try { S.realRole = (await api.rpc('is_admin')) ? 'admin' : 'none'; } catch (e2) { S.realRole = 'none'; }
    if (S.realRole === 'none') { try { const m = await api.q(sb.from('members').select('role').eq('user_id', S.user.id)); S.realRole = m.some(x => x.role === 'owner' || x.role === 'admin') ? 'user' : m.length ? 'client' : 'none'; } catch (e3) {} }
  }
  applyViewAs();
}
function applyViewAs() {
  const v = S.realRole === 'superadmin' ? (read('cc-viewas') || '') : '';
  S.role = (v === 'admin' || v === 'user') ? v : S.realRole;
}

// ---------------------------------------------------------------- gates (name, errors)
function gate(title, html) { $('#app').innerHTML = '<div class="center"><div class="card gate"><h1>' + esc(title) + '</h1><p class="hint">' + html + '</p></div></div>'; }
function renderName() {
  $('#app').innerHTML = '<div class="center"><form class="card gate" id="nameForm"><div class="brand" style="color:var(--ink);padding:0"><span class="mark">' + ico('cal') + '</span><b>' + esc(APP) + '</b></div>'
    + '<h1>What’s your name?</h1><p class="hint">Your name shows on comments, approvals and the team list.</p>'
    + '<div class="field"><label for="nm">Your name</label><input id="nm" autocomplete="name" maxlength="80" required></div>'
    + '<button class="btn primary" type="submit">Continue</button></form></div>';
  $('#nm').focus();
  $('#nameForm').addEventListener('submit', async e => {
    e.preventDefault(); const n = $('#nm').value.trim(); if (!n) return;
    store('cc-name', n); S.name = n; sb.rpc('set_my_name', {my_name: n}).then(() => {}, () => {});
    await afterName();
  });
}

// ---------------------------------------------------------------- shell
function navLink(href, icon, label, active, badge) {
  return '<a href="' + href + '"' + (active ? ' aria-current="page"' : '') + '>' + ico(icon) + '<span class="nl">' + label + '</span>' + (badge ? badge : '') + '</a>';
}
function sidebar(active) {
  const r = S.role, ws = S.ws && location.hash.startsWith('#/c/') ? S.ws : null;
  const annN = visibleAnns().filter(a => a.active && !dismissed().includes(a.id)).length;
  const annBadge = annN ? '<span class="nb' + (visibleAnns().some(a => a.active && a.urgent && !dismissed().includes(a.id)) ? ' hot' : '') + '">' + annN + '</span>' : '';
  let h = '<div class="brand"><span class="mark">' + ico('cal') + '</span><b>' + esc(APP) + '</b></div>';
  if (ws) {
    const id = ws.id, pend = S.posts.filter(p => !isApproved(p)).length;
    h += '<a class="acct" href="#/">' + logoHTML(ws) + '<span class="t"><b>' + esc(ws.name) + '</b><small>' + (r === 'client' ? 'Your calendar' : '‹ All calendars') + '</small></span></a>'
      + '<nav class="nav" aria-label="Calendar"><p class="nav-h">This calendar</p>'
      + navLink('#/c/' + id, 'cal', 'Calendar', active === 'wcal') + navLink('#/c/' + id + '/list', 'list', 'All posts', active === 'wlist')
      + navLink('#/c/' + id + '/approvals', 'check', 'Approvals', active === 'wapp', pend && r !== 'client' ? '<span class="nb">' + pend + '</span>' : '')
      + (isTeam() && canEditWs() ? '<button data-share>' + ico('link') + '<span class="nl">Share with client</span></button>' : '')
      + (isAdminUp() ? navLink('#/c/' + id + '/settings', 'gear', 'Calendar settings', active === 'wset') : '')
      + (isTeam() ? '<p class="nav-h">Workspace</p>' + navLink('#/', 'dash', r === 'user' ? 'My calendars' : 'Dashboard', false) + navLink('#/announcements', 'mega', 'Announcements', false, annBadge) : '')
      + '</nav>';
  } else {
    h += '<nav class="nav" aria-label="Main">';
    if (r === 'superadmin' || r === 'admin') {
      h += '<p class="nav-h">Overview</p>' + navLink('#/', 'dash', 'Dashboard', active === 'home') + navLink('#/calendars', 'cal', 'Client calendars', active === 'cals')
        + '<p class="nav-h">People</p>' + (r === 'superadmin' ? navLink('#/admins', 'shield', 'Admins', active === 'admins') : '') + navLink('#/users', 'users', 'Users', active === 'users')
        + '<p class="nav-h">Communication</p>' + navLink('#/announcements', 'mega', 'Announcements', active === 'anns', annBadge);
    } else if (r === 'user') {
      h += navLink('#/', 'cal', 'My calendars', active === 'home') + navLink('#/announcements', 'mega', 'Announcements', active === 'anns', annBadge);
    } else {
      h += navLink('#/', 'cal', 'My calendars', active === 'home');
    }
    h += '</nav>';
  }
  h += '<div class="side-foot">'
    + (S.realRole === 'superadmin' ? '<label class="viewas">View as <select id="viewAs"><option value="">Super admin</option><option value="admin"' + (S.role === 'admin' ? ' selected' : '') + '>Admin</option><option value="user"' + (S.role === 'user' ? ' selected' : '') + '>User</option></select></label>' : '')
    + '<div class="me"><span class="av">' + esc(initials(S.name)) + '</span><span class="t"><b>' + esc(S.name) + '</b><span class="role ' + S.role + '">' + ROLE_LABEL[S.role] + '</span></span></div>'
    + '<div class="row-wrap" style="padding:0 6px"><button class="linkbtn" data-rename>Change name</button>' + (S.realRole !== 'superadmin' && S.realRole !== 'client' ? ' · <a class="linkbtn" href="#/super">Super admin sign-in</a>' : '') + '</div></div>';
  return h;
}
function shell(active, title, sub, actions, body) {
  const viewbar = S.realRole === 'superadmin' && S.role !== 'superadmin'
    ? '<div class="viewbar"><span class="grow">You’re viewing the app as <b>' + ROLE_LABEL[S.role] + '</b>. Changes you make still count as you.</span><button class="btn sm primary" data-viewas-off>Back to super admin</button></div>' : '';
  $('#app').innerHTML = '<div class="shell"><aside class="side" id="side">' + sidebar(active) + '</aside><div class="side-scrim" id="sideScrim" hidden></div>'
    + '<div class="main"><header class="topbar"><div class="tb"><button class="menu" id="menuBtn" aria-label="Open menu">' + ico('menu') + '</button>'
    + '<div class="t"><h1 tabindex="-1" id="pageTitle">' + esc(title) + '</h1>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div><div class="row-wrap">' + (actions || '') + '</div></div></header>'
    + '<div class="content">' + viewbar + '<div class="anns" id="anns"></div>' + body + '</div></div></div>';
  renderBanners();
  document.title = title + ' · ' + APP;
}
function denied() { shell('', 'Not available', '', '', '<div class="empty">This page isn’t available with your access. <a href="#/">Go home</a></div>'); }

// ---------------------------------------------------------------- announcements
const dismissed = () => { try { return JSON.parse(read('cc-dismissed') || '[]') || []; } catch (e) { return []; } };
function visibleAnns() {
  return S.anns.filter(a => S.role === 'superadmin' || (S.role === 'admin' && (a.audience === 'admins' || a.audience === 'users')) || (S.role === 'user' && a.audience === 'users'))
    .sort((a, b) => (b.urgent - a.urgent) || (a.created_at < b.created_at ? 1 : -1));
}
async function loadAnns() {
  if (!['superadmin', 'admin', 'user'].includes(S.realRole)) { S.anns = []; return; }
  try { S.anns = await api.q(sb.from('announcements').select('*').order('created_at', {ascending: false})); } catch (e) { S.anns = []; }
  renderBanners(); refreshSideBadges();
  if (location.hash.startsWith('#/announcements')) renderAnnList();
}
function subscribeAnns() {
  if (!['superadmin', 'admin', 'user'].includes(S.realRole)) return;
  sb.channel('anns').on('postgres_changes', {event: '*', schema: 'public', table: 'announcements'}, () => loadAnns()).subscribe();
}
function annCard(a, mode) {
  const link = a.link_url && /^https:\/\//i.test(a.link_url) ? ' <a class="al" href="' + esc(a.link_url) + '" target="_blank" rel="noopener noreferrer">' + esc(a.link_label || 'Open link') + '</a>' : '';
  return '<div class="ann' + (a.urgent ? ' urgent' : '') + (a.active === false ? ' off' : '') + '">' + ico(a.urgent ? 'warn' : 'mega') + '<div class="t">'
    + '<p class="h">' + (a.urgent ? '<span class="k">Urgent</span>' : '') + esc(a.title || 'Announcement') + '</p>'
    + (a.body ? '<p class="b">' + esc(a.body) + '</p>' : '') + (link ? '<p class="b">' + link + '</p>' : '')
    + '<p class="m">' + (a.audience === 'admins' ? 'To admins' : 'To users') + (a.created_at ? ' · ' + esc(fmtWhen(a.created_at)) : '') + (a.active === false ? ' · Hidden' : '') + '</p></div>'
    + (mode === 'banner' ? '<button class="x" data-dismiss="' + esc(a.id) + '" aria-label="Dismiss">×</button>' : '') + '</div>';
}
function renderBanners() {
  const el = $('#anns'); if (!el) return;
  if (!isTeam() || location.hash.startsWith('#/announcements')) { el.innerHTML = ''; return; }
  const d = dismissed(), list = visibleAnns().filter(a => a.active && !d.includes(a.id));
  el.innerHTML = list.slice(0, 3).map(a => annCard(a, 'banner')).join('') + (list.length > 3 ? '<a href="#/announcements">See all ' + list.length + ' announcements</a>' : '');
}
function refreshSideBadges() {
  const side = $('#side'); if (!side) return;
  const act = side.querySelector('[aria-current="page"]'), key = act ? act.getAttribute('href') : '';
  side.innerHTML = sidebar(keyFor(key));
}
const keyFor = href => ({'#/': 'home', '#/calendars': 'cals', '#/admins': 'admins', '#/users': 'users', '#/announcements': 'anns'})[href] || (href && /\/list$/.test(href) ? 'wlist' : href && /\/approvals$/.test(href) ? 'wapp' : href && /\/settings$/.test(href) ? 'wset' : href && href.startsWith('#/c/') ? 'wcal' : '');

function renderAnnouncements() {
  if (!isTeam()) { denied(); return; }
  const canPost = isAdminUp();
  const form = canPost ? '<form class="card" id="annForm"><h2>New announcement</h2>'
    + '<div class="field"><label for="a-title">Title</label><input id="a-title" maxlength="160" required placeholder="e.g. Week 3 captions due Friday"></div>'
    + '<div class="field"><label for="a-body">Message</label><textarea id="a-body" rows="4" maxlength="2000" placeholder="What does the team need to know?"></textarea></div>'
    + '<div class="grid2"><div class="field"><label for="a-url">Link <span>Optional, starts with https://</span></label><input id="a-url" type="url" maxlength="500" placeholder="https://"></div><div class="field"><label for="a-ll">Link text</label><input id="a-ll" maxlength="40" placeholder="Open folder"></div></div>'
    + '<div class="grid2"><div class="field"><label for="a-aud">Send to</label>' + (S.role === 'superadmin' ? '<select id="a-aud"><option value="admins">Admins</option><option value="users">Users</option></select>' : '<input id="a-aud" value="Users" disabled>') + '</div>'
    + '<label class="switch"><input type="checkbox" id="a-urg"><span class="track"></span><span><b>Urgent</b><small id="a-urg-s">Shows as a yellow banner</small></span></label></div>'
    + '<div class="row-end"><button class="btn primary" type="submit">Post announcement</button></div></form>' : '';
  const intro = S.role === 'superadmin' ? 'Post to your admins or to your users. Urgent announcements show as a red banner, others as yellow.' : S.role === 'admin' ? 'Post to your users. Announcements from the super admin show here too.' : 'Updates from your admins.';
  shell('anns', 'Announcements', intro, '', '<div class="cols">' + (form ? '<div class="col">' + form + '</div>' : '') + '<div class="col"><div class="card"><h2>Posted <span class="cnt" id="annCnt">0</span></h2><div class="annrow" id="annList"></div></div></div></div>');
  renderAnnList();
  if (canPost) {
    $('#a-urg').addEventListener('change', e => { $('#a-urg-s').textContent = e.target.checked ? 'Shows as a red banner' : 'Shows as a yellow banner'; });
    $('#annForm').addEventListener('submit', async e => {
      e.preventDefault();
      const url = $('#a-url').value.trim();
      if (url && !/^https:\/\//i.test(url)) { toast('Links must start with https://'); return; }
      const row = {title: $('#a-title').value.trim(), body: $('#a-body').value.trim(), link_url: url, link_label: $('#a-ll').value.trim(), urgent: $('#a-urg').checked,
        audience: S.role === 'superadmin' ? $('#a-aud').value : 'users', active: true};
      if (!row.title) return;
      const b = e.target.querySelector('[type=submit]'); b.disabled = true;
      try { await api.q(sb.from('announcements').insert(row)); e.target.reset(); $('#a-urg-s').textContent = 'Shows as a yellow banner'; toast('Announcement posted to ' + (row.audience === 'admins' ? 'admins.' : 'users.')); await loadAnns(); }
      catch (err) { toast(errMsg(err)); }
      b.disabled = false;
    });
  }
}
function renderAnnList() {
  const el = $('#annList'); if (!el) return;
  const list = visibleAnns(); $('#annCnt').textContent = list.length;
  const mine = a => S.role === 'superadmin' || (S.role === 'admin' && a.audience === 'users');
  el.innerHTML = list.length ? list.map(a => annCard(a, 'list') + (mine(a) ? '<div class="row-wrap"><label class="switch go"><input type="checkbox" data-ann-active="' + esc(a.id) + '"' + (a.active ? ' checked' : '') + '><span class="track"></span><span>' + (a.active ? 'Showing' : 'Hidden') + '</span></label><button class="btn sm danger" data-ann-del="' + esc(a.id) + '">Delete</button></div>' : '')).join('')
    : '<p class="hint">No announcements yet.</p>';
}

// ---------------------------------------------------------------- dashboard & calendars
async function loadStats() { try { S.stats = await api.rpc('calendar_stats'); } catch (e) { S.stats = null; S.statsErr = e; } }
function calTable(list) {
  if (!list.length) return '<div class="empty">' + (isAdminUp() ? 'No client calendars yet. Click <b>New calendar</b> to add one.' : 'No calendars yet. An admin will add you to one.') + '</div>';
  return '<div class="tablewrap"><table><thead><tr><th>Client</th><th class="num">Posts</th><th class="num hide-sm">Ready</th><th>Client approved</th><th class="num hide-sm">Designs</th><th class="hide-sm">Next post</th><th class="hide-sm">Last activity</th><th></th></tr></thead><tbody>'
    + list.map(c => { const pct = c.posts ? Math.round(c.approved / c.posts * 100) : 0;
      return '<tr><td><span class="client">' + logoHTML(c) + '<span>' + esc(c.name) + '<br><span class="hint">' + esc(c.title || '') + '</span></span></span></td>'
        + '<td class="num">' + c.posts + '</td><td class="num hide-sm">' + c.ready + '</td>'
        + '<td><div class="row-wrap" style="flex-wrap:nowrap"><div class="bar" style="flex:1"><i style="width:' + pct + '%"></i></div><span class="hint" style="white-space:nowrap">' + c.approved + ' of ' + c.posts + '</span></div></td>'
        + '<td class="num hide-sm">' + c.designs + '</td><td class="hide-sm">' + (c.next_date ? esc(nice(c.next_date)) : '<span class="hint">None</span>') + '</td>'
        + '<td class="hide-sm">' + esc(ago(c.last_activity)) + '</td><td class="num"><a class="btn sm" href="#/c/' + esc(c.id) + '">Open</a></td></tr>'; }).join('')
    + '</tbody></table></div>';
}
async function renderHome(which) {
  shell(which === 'cals' ? 'cals' : 'home', 'Loading…', '', '', '<p class="hint">Loading…</p>');
  await loadStats();
  const list = S.stats || [];
  if (S.role === 'client' && list.length === 1 && which !== 'cals') { location.replace('#/c/' + list[0].id); return; }
  const newBtn = isAdminUp() ? '<button class="btn primary" data-newcal>+ New calendar</button>' : '';
  if (isAdminUp() && which !== 'cals') {
    const T = list.reduce((a, c) => ({posts: a.posts + c.posts, approved: a.approved + c.approved, comments: a.comments + c.comments, ready: a.ready + c.ready}), {posts: 0, approved: 0, comments: 0, ready: 0});
    const behind = list.filter(c => c.posts && c.approved / c.posts < .5).length;
    const kpi = (k, v, n) => '<div class="kpi"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="n">' + n + '</div></div>';
    shell('home', S.role === 'superadmin' ? 'Super admin dashboard' : 'Admin dashboard', 'Every client calendar at a glance', newBtn,
      '<div class="kpis">' + kpi('Client calendars', list.length, behind + ' under half approved') + kpi('Posts planned', T.posts, T.ready + ' ready or later')
      + kpi('Client approved', T.approved, (T.posts ? Math.round(T.approved / T.posts * 100) : 0) + '% of all posts') + kpi('Waiting on clients', T.posts - T.approved, 'posts not yet approved')
      + kpi('Comments', T.comments, 'across all calendars') + '</div><h2 style="font-size:17px">Client calendars</h2>' + calTable(list));
  } else {
    shell(which === 'cals' ? 'cals' : 'home', which === 'cals' ? 'Client calendars' : 'My calendars', S.role === 'client' ? 'Calendars shared with you for approval' : isAdminUp() ? '' : 'The client calendars you work on', newBtn, calTable(list));
  }
}
function openNewCal() {
  modal('<form id="ncForm"><h2>New client calendar</h2>'
    + '<div class="field"><label for="nc-name">Client name</label><input id="nc-name" required maxlength="80" placeholder="e.g. Divine Longevity and Wellness"></div>'
    + '<div class="field"><label for="nc-title">Calendar title</label><input id="nc-title" maxlength="80" value="90-Day Content Calendar"></div>'
    + '<div class="field"><label for="nc-sub">Subtitle <span>Optional</span></label><input id="nc-sub" maxlength="120" placeholder="Platforms, dates or campaign line"></div>'
    + '<div class="row-end"><button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">Create calendar</button></div></form>');
  $('#nc-name').focus();
  $('#ncForm').addEventListener('submit', async e => {
    e.preventDefault();
    try { const id = await api.rpc('create_workspace', {ws: {name: $('#nc-name').value.trim(), title: $('#nc-title').value.trim(), subtitle: $('#nc-sub').value.trim(), my_name: S.name}}); closeModal(); location.hash = '#/c/' + id; }
    catch (err) { toast(errMsg(err)); }
  });
}

// ---------------------------------------------------------------- people: admins & users
async function loadTeam() { try { S.team = await api.rpc('team_overview'); } catch (e) { S.team = null; toast(errMsg(e)); } }
const inviteURL = t => base() + '#/invite/' + t;
function personRow(p, sub, btns) {
  return '<div class="pp"><span class="av">' + esc(initials(p.name)) + '</span><div class="nm">' + esc(p.name) + (p.is_me ? ' (you)' : '') + '<small>' + sub + '</small></div>' + (btns || '') + '</div>';
}
function inviteBox(inv) {
  return '<div class="inv"><div class="row-wrap"><b style="flex:1">' + esc(inv.label || (inv.kind === 'admin' ? 'New admin' : 'New user')) + '</b><span class="pill">' + (inv.kind === 'admin' ? 'Admin invite' : 'User invite') + '</span></div>'
    + (inv.calendars && inv.calendars.length ? '<div class="chips">' + inv.calendars.map(n => '<span class="pill">' + esc(n) + '</span>').join('') + '</div>' : '')
    + '<div class="linkbox"><input readonly value="' + esc(inviteURL(inv.token)) + '" aria-label="Invite link" id="inv-' + esc(inv.token) + '"><button class="btn sm primary" data-copy="#inv-' + esc(inv.token) + '">Copy</button><button class="btn sm danger" data-revoke="' + esc(inv.token) + '">Cancel</button></div>'
    + '<p class="hint">Made ' + esc(ago(inv.created_at)) + (inv.by ? ' by ' + esc(inv.by) : '') + '. Works once: whoever opens it first gets the access.</p></div>';
}
async function renderAdmins() {
  if (S.role !== 'superadmin') { denied(); return; }
  shell('admins', 'Admins', 'Only you, the super admin, can add or remove admins.', '', '<p class="hint">Loading…</p>');
  await loadTeam(); if (!S.team || location.hash !== '#/admins') return;
  const T = S.team, inv = T.invites.filter(i => i.kind === 'admin');
  shell('admins', 'Admins', 'Only you, the super admin, can add or remove admins.', '',
    '<div class="cols"><div class="col"><div class="card"><h2>Admins <span class="cnt">' + T.admins.length + '</span></h2><p class="hint">Admins see every client calendar, create calendars, add and remove users, and post announcements to users.</p><div class="ppl">'
    + (T.admins.length ? T.admins.map(a => personRow(a, 'Admin since ' + esc(nice(String(a.since).slice(0, 10), {month: 'short', day: 'numeric', year: 'numeric'})) + ' · seen ' + esc(ago(a.last_seen)), '<button class="btn sm danger" data-rm-admin="' + esc(a.id) + '" data-name="' + esc(a.name) + '">Remove</button>')).join('') : '<p class="hint">No admins yet. Add one on the right.</p>')
    + '</div></div><div class="card"><h2>Super admins <span class="cnt">' + T.supers.length + '</span></h2><div class="ppl">' + T.supers.map(s => personRow(s, 'Super admin · seen ' + esc(ago(s.last_seen)))).join('') + '</div>'
    + '<p class="hint">Each browser you use signs in once with your super admin code at <b>Super admin sign-in</b>.</p></div></div>'
    + '<div class="col"><form class="card" id="addAdmin"><h2>Add an admin</h2><p class="hint">You’ll get a one-time invite link. Send it to them; they open it, enter their name and become an admin.</p>'
    + '<div class="field"><label for="ad-name">Who is it for?</label><input id="ad-name" maxlength="80" placeholder="e.g. Maria (ops lead)"></div><div class="row-end"><button class="btn primary" type="submit">Create admin invite</button></div></form>'
    + '<div class="card"><h2>Waiting to be accepted <span class="cnt">' + inv.length + '</span></h2>' + (inv.length ? inv.map(inviteBox).join('') : '<p class="hint">No open admin invites.</p>') + '</div></div></div>');
  $('#addAdmin').addEventListener('submit', async e => {
    e.preventDefault();
    try { await api.rpc('create_invite', {kind: 'admin', label: $('#ad-name').value.trim(), calendars: []}); toast('Admin invite created. Copy the link and send it.'); renderAdmins(); }
    catch (err) { toast(errMsg(err)); }
  });
}
async function renderUsers() {
  if (!isAdminUp()) { denied(); return; }
  shell('users', 'Users', 'Your team members. Users work on the calendars you give them.', '', '<p class="hint">Loading…</p>');
  await loadTeam(); if (!S.team || location.hash !== '#/users') return;
  const T = S.team, inv = T.invites.filter(i => i.kind === 'user');
  const cals = T.calendars || [];
  shell('users', 'Users', 'Your team members. Users work on the calendars you give them.', '',
    '<div class="cols"><div class="col"><div class="card"><h2>Users <span class="cnt">' + T.users.length + '</span></h2><p class="hint">Users edit posts and upload designs on their calendars, and send the client link for approval. They can’t add people, create calendars or post announcements.</p><div class="ppl">'
    + (T.users.length ? T.users.map(u => personRow(u, (u.calendars.length ? u.calendars.map(c => esc(c.name)).join(', ') : 'No calendars yet') + ' · seen ' + esc(ago(u.last_seen)),
        '<button class="btn sm" data-edit-user="' + esc(u.id) + '">Calendars</button><button class="btn sm danger" data-rm-user="' + esc(u.id) + '" data-name="' + esc(u.name) + '">Remove</button>')).join('') : '<p class="hint">No users yet. Add one on the right.</p>')
    + '</div></div>' + (S.role === 'admin' ? '<div class="card"><h2>Admins <span class="cnt">' + (T.admins.length + T.supers.length) + '</span></h2><div class="ppl">' + T.supers.map(s => personRow(s, 'Super admin')).join('') + T.admins.map(a => personRow(a, 'Admin')).join('') + '</div><p class="hint">Only the super admin can add or remove admins.</p></div>' : '') + '</div>'
    + '<div class="col"><form class="card" id="addUser"><h2>Add a user</h2><p class="hint">Pick their calendars, then send them the one-time invite link.</p>'
    + '<div class="field"><label for="us-name">Who is it for?</label><input id="us-name" maxlength="80" placeholder="e.g. Aikyy (designer)"></div>'
    + '<div class="field"><span class="flabel">Calendars they can work on</span><div class="checks">' + (cals.length ? cals.map(c => '<label class="check"><input type="checkbox" name="uc" value="' + esc(c.id) + '"> ' + esc(c.name) + '</label>').join('') : '<p class="hint">Create a calendar first.</p>') + '</div></div>'
    + '<div class="row-end"><button class="btn primary" type="submit">Create user invite</button></div></form>'
    + '<div class="card"><h2>Waiting to be accepted <span class="cnt">' + inv.length + '</span></h2>' + (inv.length ? inv.map(inviteBox).join('') : '<p class="hint">No open user invites.</p>') + '</div></div></div>');
  $('#addUser').addEventListener('submit', async e => {
    e.preventDefault();
    const ids = Array.from(document.querySelectorAll('input[name=uc]:checked')).map(x => x.value);
    if (!ids.length) { toast('Pick at least one calendar.'); return; }
    try { await api.rpc('create_invite', {kind: 'user', label: $('#us-name').value.trim(), calendars: ids}); toast('User invite created. Copy the link and send it.'); renderUsers(); }
    catch (err) { toast(errMsg(err)); }
  });
}
function editUser(id) {
  const u = S.team.users.find(x => x.id === id); if (!u) return;
  const has = new Set(u.calendars.map(c => c.id));
  modal('<form id="euForm"><h2>' + esc(u.name) + '’s calendars</h2><div class="checks">' + S.team.calendars.map(c => '<label class="check"><input type="checkbox" name="ec" value="' + esc(c.id) + '"' + (has.has(c.id) ? ' checked' : '') + '> ' + esc(c.name) + '</label>').join('') + '</div>'
    + '<div class="row-end"><button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>');
  $('#euForm').addEventListener('submit', async e => {
    e.preventDefault();
    const ids = Array.from(document.querySelectorAll('input[name=ec]:checked')).map(x => x.value);
    try { await api.rpc('set_user_calendars', {uid: id, cals: ids}); closeModal(); toast('Calendars updated.'); renderUsers(); } catch (err) { toast(errMsg(err)); }
  });
}
function confirmBox(title, text, btn, fn) {
  modal('<h2>' + esc(title) + '</h2><p class="hint">' + text + '</p><div class="row-end"><button class="btn" data-mclose>Cancel</button><button class="btn danger solid" id="cfYes">' + esc(btn) + '</button></div>');
  $('#cfYes').addEventListener('click', async () => { $('#cfYes').disabled = true; try { await fn(); closeModal(); } catch (err) { toast(errMsg(err)); $('#cfYes').disabled = false; } });
}

// ---------------------------------------------------------------- invites, client links, super code
async function renderInvite(tok) {
  gate('Checking your invite…', '');
  let info = null; try { info = await api.rpc('invite_info', {t: tok}); } catch (e) {}
  if (!info) { gate('This invite doesn’t work', 'It may have been cancelled. Ask your admin for a new link. <a href="#/">Go home</a>'); return; }
  if (info.used) { const k = await api.rpc('accept_invite', {t: tok, my_name: S.name}).catch(() => null); if (k) { location.replace('#/'); return; } gate('This invite was already used', 'Invites work once. Ask your admin for a new link. <a href="#/">Go home</a>'); return; }
  const what = info.kind === 'admin' ? 'an <b>admin</b>: you’ll see every client calendar, add users and post announcements to users' : 'a <b>user</b>: you’ll work on the client calendars your admin picked';
  $('#app').innerHTML = '<div class="center"><div class="card gate"><h1>You’re invited</h1><p class="hint">' + esc(info.from) + ' invited you to join as ' + what + '.</p>'
    + (['superadmin', 'admin'].includes(S.realRole) ? '<p class="hint">You already have ' + ROLE_LABEL[S.realRole].toLowerCase() + ' access in this browser.</p>' : '')
    + '<p class="hint">Joining as <b>' + esc(S.name) + '</b>. <button class="linkbtn" data-rename>Not you?</button></p><button class="btn primary" id="accept">Accept invite</button></div></div>';
  $('#accept').addEventListener('click', async () => {
    $('#accept').disabled = true;
    try { const k = await api.rpc('accept_invite', {t: tok, my_name: S.name}); if (!k) throw new Error('This invite was already used.'); await refreshAccess(); subscribeAnns(); loadAnns(); toast('Welcome! You’re now ' + (k === 'admin' ? 'an admin.' : 'a user.')); location.replace('#/'); }
    catch (e) { toast(errMsg(e)); $('#accept').disabled = false; }
  });
}
async function renderJoin(tok) {
  gate('Opening the calendar…', '');
  let id = null; try { id = await api.rpc('join_workspace', {link: tok, my_name: S.name}); } catch (e) {}
  if (!id) { gate('This link doesn’t work', 'It may have been replaced with a new one. Ask for the latest link. <a href="#/">Go to your calendars</a>'); return; }
  await refreshAccess(); location.replace('#/c/' + id);
}
function renderSuper() {
  if (S.realRole === 'superadmin') { location.replace('#/'); return; }
  $('#app').innerHTML = '<div class="center"><form class="card gate" id="supForm"><h1>Super admin sign-in</h1><p class="hint">Enter your super admin code. You only need to do this once in each browser.</p>'
    + '<div class="field"><label for="sc">Super admin code</label><input id="sc" autocomplete="off" autocapitalize="characters" required placeholder="XXXX-XXXX-XXXX"></div>'
    + '<div class="row-end"><a class="btn" href="#/">Cancel</a><button class="btn primary" type="submit">Sign in</button></div></form></div>';
  $('#sc').focus();
  $('#supForm').addEventListener('submit', async e => {
    e.preventDefault(); const b = e.target.querySelector('[type=submit]'); b.disabled = true;
    try { const ok = await api.rpc('claim_super', {code: $('#sc').value}); if (!ok) { toast('That code isn’t right.'); b.disabled = false; return; } await refreshAccess(); subscribeAnns(); loadAnns(); toast('You’re signed in as super admin.'); location.replace('#/'); }
    catch (err) { toast(errMsg(err)); b.disabled = false; }
  });
}
async function openShare() {
  if (!S.ws) return;
  modal('<h2>Share with client</h2><p class="hint">Loading the client link…</p>');
  let tok; try { tok = await api.rpc('get_client_link', {ws: S.ws.id}); } catch (e) { closeModal(); toast(errMsg(e)); return; }
  const url = base() + '#/join/' + tok, pend = S.posts.filter(p => !isApproved(p)).length;
  const msg = 'Hi! Your ' + S.ws.name + ' content calendar is ready for review: ' + url + '\n\nOpen any post to see the caption and design, then click Approve or leave a comment. Approved posts lock so nothing changes after you sign off.';
  modal('<h2>Share with client</h2><p class="hint">Your client opens this link, enters their name, and can view, comment and approve. ' + pend + ' post' + (pend === 1 ? ' is' : 's are') + ' waiting for approval.</p>'
    + '<div class="field"><label for="sh-url">Client link</label><div class="linkbox"><input id="sh-url" readonly value="' + esc(url) + '"><button class="btn primary" data-copy="#sh-url">Copy link</button></div></div>'
    + '<div class="field"><label for="sh-msg">Message to send</label><textarea id="sh-msg" rows="5">' + esc(msg) + '</textarea></div>'
    + '<div class="row-end">' + (isAdminUp() ? '<button class="btn danger" id="shReset">Replace link</button>' : '') + '<button class="btn" data-copy="#sh-msg">Copy message</button><button class="btn primary" data-mclose>Done</button></div>'
    + (isAdminUp() ? '<p class="hint">Replace link makes a new link; the old one stops working for anyone who hasn’t opened it yet.</p>' : ''));
  const r = $('#shReset'); if (r) r.addEventListener('click', async () => { try { await api.rpc('reset_client_link', {ws: S.ws.id}); openShare(); toast('New client link made.'); } catch (e) { toast(errMsg(e)); } });
}

// ---------------------------------------------------------------- calendar
async function openCalendar(id, sub) {
  const fresh = !S.ws || S.ws.id !== id;
  if (fresh) {
    S.ws = null; S.posts = []; S.approvals = {}; S.comments = []; S.members = []; S.open = null; S.month = null;
    shell('wcal', 'Loading…', '', '', '<p class="hint">Loading calendar…</p>');
    const seq = ++S.loadSeq;
    try {
      const [ws, role] = await Promise.all([api.q(sb.from('workspaces').select('*').eq('id', id).maybeSingle()), api.rpc('ws_role', {ws: id})]);
      if (seq !== S.loadSeq) return;
      if (!ws) { shell('', 'Calendar not found', '', '', '<div class="empty">You don’t have access to this calendar, or it was deleted. <a href="#/">Go home</a></div>'); return; }
      S.ws = ws; S.wsRole = role; await loadWsData();
      subscribeWs(id);
    } catch (e) { shell('', 'Can’t open this calendar', '', '', '<div class="empty">' + esc(errMsg(e)) + ' <a href="#/">Go home</a></div>'); return; }
  }
  if (sub === 'settings') { renderSettings(); return; }
  if (sub === 'list') S.view = 'list'; else if (sub === 'approvals') S.view = 'approvals'; else S.view = 'calendar';
  renderCalendarPage();
}
async function loadWsData() {
  const id = S.ws.id;
  const [posts, apr, cms, mem] = await Promise.all([
    api.q(sb.from('posts').select('*').eq('workspace_id', id).order('date')),
    api.q(sb.from('approvals').select('*').eq('workspace_id', id)),
    api.q(sb.from('comments').select('*').eq('workspace_id', id).order('created_at')),
    api.q(sb.from('members').select('*').eq('workspace_id', id))]);
  S.posts = posts.map(p => Object.assign(p, {previews: Array.isArray(p.previews) ? p.previews : []}));
  S.approvals = {}; apr.forEach(a => { S.approvals[a.post_id] = a; });
  S.comments = cms; S.members = mem;
  if (!S.month) { const today = ymd(new Date()).slice(0, 7), up = S.posts.find(p => p.date >= ymd(new Date())); S.month = up ? up.date.slice(0, 7) : S.posts.length ? S.posts[0].date.slice(0, 7) : today; }
}
let wsTimer;
function subscribeWs(id) {
  if (S.wsChan) { sb.removeChannel(S.wsChan); S.wsChan = null; }
  const again = () => { clearTimeout(wsTimer); wsTimer = setTimeout(async () => { if (!S.ws || S.ws.id !== id || S.dirty) return; try { await loadWsData(); if (location.hash.startsWith('#/c/' + id) && !/settings$/.test(location.hash)) { renderMain(); if (S.open) renderReview(); refreshSideBadges(); } } catch (e) {} }, 400); };
  S.wsChan = sb.channel('ws-' + id);
  ['posts', 'approvals', 'comments'].forEach(t => S.wsChan.on('postgres_changes', {event: '*', schema: 'public', table: t, filter: 'workspace_id=eq.' + id}, again));
  S.wsChan.subscribe();
}
function filtered() {
  const q = S.f.q.trim().toLowerCase(), f = S.f;
  return S.posts.filter(p => (f.theme === 'all' || p.theme === f.theme) && (f.format === 'all' || p.format === f.format) && (f.status === 'all' || p.status === f.status)
    && (f.review === 'all' || (f.review === 'approved' ? isApproved(p) : f.review === 'pending' ? !isApproved(p) : S.comments.some(c => c.post_id === p.id && c.kind === 'comment')))
    && (!q || [p.title, p.hook, p.body, p.cta, p.hashtags, p.notes, p.creative].join(' ').toLowerCase().includes(q)));
}
const opts = (list, val, all) => (all ? '<option value="all">' + all + '</option>' : '') + list.map(v => '<option' + (v === val ? ' selected' : '') + '>' + esc(v) + '</option>').join('');
function renderCalendarPage() {
  const ws = S.ws, active = S.view === 'list' ? 'wlist' : S.view === 'approvals' ? 'wapp' : 'wcal';
  const acts = (canEditWs() ? '<button class="btn primary" data-addpost>+ Add post</button>' : '') + (isTeam() && canEditWs() ? '<button class="btn" data-share>' + ico('link') + 'Share with client</button>' : '') + (isTeam() ? '<button class="btn" data-csv title="Download as CSV">' + ico('down') + '<span class="hide-sm">CSV</span></button>' : '');
  shell(active, ws.name, (ws.title || '') + (ws.subtitle ? ' · ' + ws.subtitle : ''), acts,
    (S.wsRole === 'reviewer' ? '<div class="viewbar">Open any post to see its caption and design, then click <b>Approve</b> or leave a comment.</div>' : '')
    + '<div class="toolbar">' + (S.view !== 'approvals' ? '<div class="seg" role="group" aria-label="View"><button data-view="calendar" aria-pressed="' + (S.view === 'calendar') + '">Calendar</button><button data-view="list" aria-pressed="' + (S.view === 'list') + '">List</button></div>' : '')
    + '<select id="fTheme" aria-label="Theme">' + opts(themes().map(t => t[0]), S.f.theme, 'All themes') + '</select>'
    + '<select id="fFormat" aria-label="Format">' + opts(FORMATS, S.f.format, 'All formats') + '</select>'
    + '<select id="fStatus" aria-label="Status">' + opts(STATUSES, S.f.status, 'All statuses') + '</select>'
    + (S.view !== 'approvals' ? '<select id="fReview" aria-label="Client review"><option value="all">All reviews</option><option value="approved"' + (S.f.review === 'approved' ? ' selected' : '') + '>Approved</option><option value="pending"' + (S.f.review === 'pending' ? ' selected' : '') + '>Awaiting approval</option><option value="comments"' + (S.f.review === 'comments' ? ' selected' : '') + '>Has comments</option></select>' : '')
    + '<input id="fQ" class="search" type="search" placeholder="Search captions, hooks, notes" value="' + esc(S.f.q) + '" aria-label="Search posts"></div><div id="calMain"></div>');
  renderMain();
  ['fTheme', 'fFormat', 'fStatus', 'fReview'].forEach(k => { const el = $('#' + k); if (el) el.addEventListener('change', e => { S.f[k.slice(1).toLowerCase()] = e.target.value; renderMain(); }); });
  $('#fQ').addEventListener('input', e => { S.f.q = e.target.value; renderMain(); });
  if (S.open) renderDrawer();
}
function chip(p) {
  const ok = isApproved(p), n = S.comments.filter(c => c.post_id === p.id && c.kind === 'comment').length, img = p.previews[0] ? pvPath(p.previews[0]) : '';
  return '<button class="chip t-' + esc(tcls(p.theme)) + (ok ? ' approved' : '') + '" data-open="' + esc(p.id) + '">' + (img ? '<img src="' + esc(api.media(img)) + '" alt="" loading="lazy">' : '')
    + '<span class="f"><span>' + esc(p.format === 'Single post' ? 'Post' : p.format) + (p.post_time ? ' · ' + esc(p.post_time) : '') + '</span>' + (n ? '<span>' + n + '💬</span>' : '') + (ok ? '<span class="okdot">✓</span>' : '') + '</span>'
    + '<span class="tt">' + esc(p.title || 'Untitled post') + '</span></button>';
}
function renderMain() {
  const el = $('#calMain'); if (!el) return;
  if (S.view === 'approvals') {
    const wait = filtered().filter(p => !isApproved(p)), done = filtered().filter(isApproved);
    el.innerHTML = '<h2 style="font-size:16px">Waiting for the client <span class="cnt">' + wait.length + '</span></h2>' + (wait.length ? listHTML(wait) : '<div class="empty">Nothing waiting. Every post matching these filters is approved.</div>')
      + '<h2 style="font-size:16px;margin-top:12px">Approved <span class="cnt">' + done.length + '</span></h2>' + (done.length ? listHTML(done) : '<p class="hint">No approved posts yet.</p>');
    return;
  }
  if (S.view === 'list') { const l = filtered(); el.innerHTML = l.length ? listHTML(l) : '<div class="empty">No posts match these filters.</div>'; return; }
  const [y, m] = S.month.split('-').map(Number), first = new Date(y, m - 1, 1), off = (first.getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
  const weeks = Math.ceil((off + days) / 7), by = {}, today = ymd(new Date()), list = filtered();
  list.forEach(p => (by[p.date] = by[p.date] || []).push(p));
  let cells = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => '<div class="dow">' + d + '</div>').join('');
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(y, m - 1, 1 - off + i), ds = ymd(d);
    cells += '<div class="day' + (d.getMonth() === m - 1 ? '' : ' out') + (ds === today ? ' today' : '') + '"><div class="day-h"><span class="dn">' + d.getDate() + '</span>'
      + (canEditWs() ? '<button class="addday" data-addpost="' + ds + '" aria-label="Add a post on ' + esc(nice(ds)) + '">+</button>' : '') + '</div>' + (by[ds] || []).map(chip).join('') + '</div>';
  }
  const inMonth = list.filter(p => p.date.slice(0, 7) === S.month).length;
  el.innerHTML = '<div class="monthbar"><button class="iconbtn" data-month="-1" aria-label="Previous month">‹</button><h2>' + first.toLocaleDateString('en-US', {month: 'long', year: 'numeric'}) + '</h2><button class="iconbtn" data-month="1" aria-label="Next month">›</button><span class="hint">' + inMonth + ' post' + (inMonth === 1 ? '' : 's') + ' this month</span></div>'
    + '<div class="cal-scroll"><div class="cal">' + cells + '</div></div>';
}
function listHTML(list) {
  return '<div class="rows">' + list.map(p => { const img = p.previews[0] ? pvPath(p.previews[0]) : '';
    return '<button class="lrow" data-open="' + esc(p.id) + '"><span class="d">' + esc(nice(p.date, {month: 'short', day: 'numeric'})) + '<small>' + esc(parse(p.date).toLocaleDateString('en-US', {weekday: 'long'})) + (p.post_time ? ' · ' + esc(p.post_time) : '') + '</small></span>'
      + (img ? '<img class="thumb" src="' + esc(api.media(img)) + '" alt="" loading="lazy">' : '<span class="thumb">No design</span>')
      + '<span><span class="tt">' + esc(p.title || 'Untitled post') + '</span><span class="hk">' + esc(p.hook) + '</span></span>'
      + '<span class="meta"><span class="tag t-' + esc(tcls(p.theme)) + '"><i></i>' + esc(p.theme || 'No theme') + '</span><span class="pill">' + esc(p.format) + '</span><span class="pill">' + esc(p.status) + '</span>' + (isApproved(p) ? '<span class="pill ok">✓ Approved</span>' : '') + '</span></button>'; }).join('') + '</div>';
}

// ---------- post drawer
const cur = () => S.posts.find(p => p.id === S.open);
const editable = p => canEditWs() && !isApproved(p);
function openPost(id) { S.open = id; S.draft = null; S.dirty = false; renderDrawer(); }
function closeDrawer() {
  if (S.dirty && !confirm('Discard your unsaved changes?')) return;
  S.open = null; S.draft = null; S.dirty = false; const d = $('#drawerWrap'); if (d) d.remove();
}
function renderDrawer() {
  const p = cur(); if (!p) { const d = $('#drawerWrap'); if (d) d.remove(); return; }
  if (!S.draft) S.draft = JSON.parse(JSON.stringify(p));
  const d = S.draft, can = editable(p), dis = can ? '' : ' disabled';
  const field = (id, label, val, rows, hint) => '<div class="field"><label for="' + id + '">' + label + (hint ? ' <span>' + hint + '</span>' : '') + '</label>' + (rows ? '<textarea id="' + id + '" rows="' + rows + '"' + dis + '>' + esc(val) + '</textarea>' : '<input id="' + id + '" value="' + esc(val) + '"' + dis + '>') + '</div>';
  let w = $('#drawerWrap'); if (!w) { w = document.createElement('div'); w.id = 'drawerWrap'; document.body.appendChild(w); }
  const cv = String(d.canva || '').trim(), cvOk = /^https:\/\/([a-z0-9-]+\.)*(canva\.com|canva\.link)(\/|$)/i.test(cv);
  w.innerHTML = '<div class="scrim" data-close></div><aside class="drawer" role="dialog" aria-label="Post"><div class="dr-h"><h2>' + esc(nice(d.date, {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'})) + '</h2><button class="btn sm" data-close>Close</button></div><div class="dr-b">'
    + '<section class="review' + (isApproved(p) ? ' ok' : '') + '" id="review"></section>'
    + '<div class="grid2"><div class="field"><label for="f-date">Date</label><input id="f-date" type="date" value="' + esc(d.date) + '"' + dis + '></div><div class="field"><label for="f-time">Time</label><input id="f-time" type="time" value="' + esc(d.post_time) + '"' + dis + '></div>'
    + '<div class="field"><label for="f-status">Status</label><select id="f-status"' + dis + '>' + opts(STATUSES, d.status) + '</select></div><div class="field"><label for="f-format">Format</label><select id="f-format"' + dis + '>' + opts(FORMATS, d.format) + '</select></div></div>'
    + '<div class="field"><label for="f-theme">Theme</label><select id="f-theme"' + dis + '>' + opts(themes().map(t => t[0]), d.theme) + '</select></div>'
    + '<section class="design"><h3>Design</h3>' + field('f-creative', 'Creative instructions', d.creative, 8, d.format === 'Carousel' ? 'Slide by slide' : d.format === 'Reel' ? 'Script and on-screen text' : 'Text on the graphic')
    + '<div class="field"><label for="f-canva">Canva link</label><div class="linkbox"><input id="f-canva" type="url" value="' + esc(cv) + '" placeholder="https://www.canva.com/design/…"' + dis + '>' + (cvOk ? '<a class="btn sm" href="' + esc(cv) + '" target="_blank" rel="noopener noreferrer">Open</a>' : '') + '</div></div>'
    + '<div class="field"><span class="flabel">Preview images <span>' + (d.previews.length ? d.previews.length + ' added' : 'None yet') + '</span></span><div id="pvWrap">' + previewsHTML(d, can) + '</div></div></section>'
    + field('f-title', 'Topic', d.title) + field('f-hook', 'Hook', d.hook, 3, (d.hook || '').length + ' characters') + field('f-body', 'Caption', d.body, 10) + field('f-cta', 'Call to action', d.cta, 2) + field('f-hashtags', 'Hashtags', d.hashtags) + field('f-notes', 'Notes', d.notes, 3, 'Visuals, sources, things to confirm')
    + '</div><div class="dr-f"><button class="btn" data-copypost>Copy post text</button>' + (can ? '<button class="btn danger" data-delpost>Delete</button>' : '') + '<span class="grow"></span>'
    + (can ? '<button class="btn primary" data-savepost' + (S.dirty ? '' : ' disabled') + '>Save changes</button>' : '') + '</div></aside>';
  renderReview();
  const dr = w.querySelector('.drawer');
  const map = {'f-date': 'date', 'f-time': 'post_time', 'f-status': 'status', 'f-format': 'format', 'f-theme': 'theme', 'f-creative': 'creative', 'f-canva': 'canva', 'f-title': 'title', 'f-hook': 'hook', 'f-body': 'body', 'f-cta': 'cta', 'f-hashtags': 'hashtags', 'f-notes': 'notes'};
  dr.addEventListener('input', e => { const k = map[e.target.id]; if (!k || !can) return; S.draft[k] = e.target.value; markDirty(); });
  dr.addEventListener('change', e => { if (e.target.id === 'f-files') { const fs = Array.from(e.target.files || []); e.target.value = ''; upload(fs); } });
  dr.addEventListener('dragover', e => { if (!can) return; e.preventDefault(); const z = $('#drop'); if (z) z.classList.add('over'); });
  dr.addEventListener('drop', e => { if (!can) return; e.preventDefault(); const z = $('#drop'); if (z) z.classList.remove('over'); upload(Array.from(e.dataTransfer.files || [])); });
}
function markDirty() { S.dirty = true; const b = document.querySelector('[data-savepost]'); if (b) b.disabled = false; }
function previewsHTML(d, can) {
  return (d.previews.length ? '<div class="previews">' + d.previews.map((v, i) => '<div class="pv"><img src="' + esc(api.media(pvPath(v))) + '" alt="Design ' + (i + 1) + '" data-lb="' + i + '" loading="lazy">' + (can ? '<button class="rm" data-rmpv="' + i + '" aria-label="Remove image ' + (i + 1) + '">×</button>' : '') + '</div>').join('') + '</div>' : '')
    + (can ? '<div class="drop" id="drop" style="margin-top:8px">Drop images here or <label for="f-files">choose files</label>' + (d.format === 'Carousel' ? '. Add every slide; the first is the cover.' : '.') + '<input id="f-files" type="file" accept="' + IMG_TYPES.join(',') + '" multiple></div>' : (d.previews.length ? '' : '<p class="hint">No design uploaded yet.</p>'));
}
async function upload(files) {
  files = files.filter(f => IMG_TYPES.includes(f.type)); if (!files.length || !S.draft) { toast('Add PNG, JPG, WebP or GIF images.'); return; }
  const z = $('#drop');
  for (let i = 0; i < files.length; i++) {
    const f = files[i]; if (f.size > 20 * 1024 * 1024) { toast('One image is over 20 MB.'); continue; }
    if (z) z.firstChild.textContent = 'Uploading ' + (i + 1) + ' of ' + files.length + '…';
    const path = S.ws.id + '/' + uuid() + '.' + (f.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
    const {error} = await sb.storage.from('media').upload(path, f, {contentType: f.type, upsert: false});
    if (error) { toast(errMsg(error)); break; }
    S.draft.previews.push(path); markDirty();
  }
  $('#pvWrap').innerHTML = previewsHTML(S.draft, true);
  toast('Images added. Click Save changes to keep them.');
}
async function savePost() {
  const d = S.draft, p = cur(); if (!d || !p || !editable(p)) return;
  if (!d.date) { toast('Pick a date.'); return; }
  const row = {}; ['date', 'post_time', 'status', 'format', 'theme', 'creative', 'canva', 'title', 'hook', 'body', 'cta', 'hashtags', 'notes', 'previews'].forEach(k => { row[k] = d[k]; });
  const b = document.querySelector('[data-savepost]'); if (b) b.disabled = true;
  try { const out = await api.q(sb.from('posts').update(row).eq('id', p.id).select().single()); Object.assign(p, out, {previews: Array.isArray(out.previews) ? out.previews : []}); S.draft = null; S.dirty = false; toast('Saved.'); renderMain(); renderDrawer(); }
  catch (e) { toast(errMsg(e)); if (b) b.disabled = false; }
}
async function addPost(date) {
  if (!canEditWs()) return;
  const t = themes();
  const row = {workspace_id: S.ws.id, date: date || (S.month === ymd(new Date()).slice(0, 7) ? ymd(new Date()) : S.month + '-01'), format: 'Single post', theme: (t[0] || [''])[0], status: 'Idea',
    post_time: S.ws.default_post_time || '', cta: S.ws.default_cta || '', hashtags: S.ws.default_hashtags || '', previews: []};
  try { const out = await api.q(sb.from('posts').insert(row).select().single()); out.previews = []; S.posts.push(out); S.posts.sort((a, b) => a.date < b.date ? -1 : 1); S.month = out.date.slice(0, 7); renderMain(); openPost(out.id); }
  catch (e) { toast(errMsg(e)); }
}
function renderReview() {
  const el = $('#review'), p = cur(); if (!el || !p) return;
  const a = S.approvals[p.id], list = S.comments.filter(c => c.post_id === p.id);
  el.className = 'review' + (a ? ' ok' : '');
  el.innerHTML = '<div class="rv-head"><span><b>' + (a ? '✓ Approved' : 'Client review') + '</b><br><span class="hint">' + (a ? 'Approved ' + esc(fmtWhen(a.approved_at)) + '. Locked, so nothing changes.' : 'Waiting for the client to approve') + '</span></span>'
    + (!a && canApprove() ? '<button class="btn ok" data-approve>✓ Approve</button>' : '') + (a && isAdminUp() && canEditWs() ? '<button class="btn sm" data-reopen>Reopen for edits</button>' : '') + '</div>'
    + '<div class="thread">' + (list.length ? list.map(c => c.kind !== 'comment' ? '<div class="ev">' + (c.kind === 'approved' ? '✓ ' : '↺ ') + '<b>' + esc(c.author_name) + '</b> ' + (c.kind === 'approved' ? 'approved this post' : 'reopened this post') + ' · ' + esc(fmtWhen(c.created_at)) + '</div>'
      : '<div class="cm"><div class="mt"><b>' + esc(c.author_name) + '</b><span>' + esc(fmtWhen(c.created_at)) + '</span>' + (c.user_id === S.user.id || canEditWs() ? '<button class="linkbtn" data-rmc="' + esc(c.id) + '">Delete</button>' : '') + '</div><p>' + esc(c.body) + '</p></div>').join('') : '<p class="hint">No comments yet.</p>') + '</div>'
    + (canComment() ? '<form id="cForm" class="field"><label for="c-body">Add a comment</label><textarea id="c-body" rows="2" maxlength="4000" placeholder="e.g. Can we use a warmer photo on slide 1?"></textarea><div class="row-end"><button class="btn sm primary" type="submit">Post comment</button></div></form>' : '');
  const f = $('#cForm'); if (f) f.addEventListener('submit', async e => {
    e.preventDefault(); const body = $('#c-body').value.trim(); if (!body) return;
    try { await api.q(sb.from('comments').insert({post_id: p.id, workspace_id: S.ws.id, kind: 'comment', body, author_name: S.name})); await reloadReview(); } catch (err) { toast(errMsg(err)); }
  });
}
async function reloadReview() {
  const id = S.ws.id;
  const [apr, cms] = await Promise.all([api.q(sb.from('approvals').select('*').eq('workspace_id', id)), api.q(sb.from('comments').select('*').eq('workspace_id', id).order('created_at'))]);
  S.approvals = {}; apr.forEach(a => { S.approvals[a.post_id] = a; }); S.comments = cms;
  renderMain(); if (S.open) { S.draft = null; S.dirty = false; renderDrawer(); } refreshSideBadges();
}
async function approve() {
  const p = cur(); if (!p) return;
  if (S.dirty) { toast('Save your changes before approving.'); return; }
  try { await api.q(sb.from('approvals').insert({post_id: p.id, workspace_id: S.ws.id})); await api.q(sb.from('comments').insert({post_id: p.id, workspace_id: S.ws.id, kind: 'approved', body: '', author_name: S.name})); toast('Approved. This post is now locked.'); await reloadReview(); }
  catch (e) { toast(errMsg(e)); }
}
async function reopen() {
  const p = cur(); if (!p) return;
  try { await api.q(sb.from('approvals').delete().eq('post_id', p.id)); await api.q(sb.from('comments').insert({post_id: p.id, workspace_id: S.ws.id, kind: 'reopened', body: '', author_name: S.name})); toast('Reopened. The client will need to approve it again.'); await reloadReview(); }
  catch (e) { toast(errMsg(e)); }
}
function exportCSV() {
  const cols = ['date', 'post_time', 'format', 'theme', 'status', 'title', 'hook', 'body', 'cta', 'hashtags', 'creative', 'canva', 'notes'];
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const csv = '﻿' + [cols.concat(['approved']).join(',')].concat(S.posts.map(p => cols.map(c => q(p[c])).concat([isApproved(p) ? 'yes' : 'no']).join(','))).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv'})); a.download = (S.ws.name || 'calendar').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-content-calendar.csv';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

// ---------- calendar settings (admins)
function renderSettings() {
  if (!isAdminUp()) { denied(); return; }
  const w = S.ws, t = themes();
  shell('wset', 'Calendar settings', w.name, '',
    '<div class="cols"><div class="col"><form class="card" id="setForm"><h2>Client details</h2>'
    + '<div class="field"><span class="flabel">Logo</span><div class="row-wrap">' + logoHTML(w) + '<label class="btn sm" for="s-logo">Upload logo</label><input id="s-logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden>' + (w.logo_path ? '<button type="button" class="btn sm danger" id="s-logo-rm">Remove</button>' : '') + '</div></div>'
    + '<div class="grid2"><div class="field"><label for="s-name">Client name</label><input id="s-name" maxlength="80" value="' + esc(w.name) + '"></div><div class="field"><label for="s-short">Short name</label><input id="s-short" maxlength="40" value="' + esc(w.short_name) + '"></div></div>'
    + '<div class="field"><label for="s-title">Calendar title</label><input id="s-title" maxlength="80" value="' + esc(w.title) + '"></div>'
    + '<div class="field"><label for="s-sub">Subtitle</label><input id="s-sub" maxlength="160" value="' + esc(w.subtitle) + '"></div>'
    + '<div class="field"><label for="s-cta">Default call to action</label><input id="s-cta" value="' + esc(w.default_cta) + '"></div>'
    + '<div class="field"><label for="s-tags">Default hashtags</label><input id="s-tags" value="' + esc(w.default_hashtags) + '"></div>'
    + '<div class="grid2"><div class="field"><label for="s-tz">Time zone</label><input id="s-tz" value="' + esc(w.time_zone) + '"></div><div class="field"><label for="s-time">Default post time</label><input id="s-time" type="time" value="' + esc(w.default_post_time) + '"></div></div>'
    + '<div class="field"><span class="flabel">Content themes</span><div class="grid2">' + THEME_KEYS.map((k, i) => '<input class="t-' + k + '" data-theme-i="' + i + '" maxlength="40" value="' + esc((t[i] || [''])[0]) + '" aria-label="Theme ' + (i + 1) + '" style="border-left:5px solid var(--c)">').join('') + '</div></div>'
    + '<div class="row-end"><button class="btn primary" type="submit">Save settings</button></div></form></div>'
    + '<div class="col"><div class="card"><h2>People with access <span class="cnt">' + S.members.length + '</span></h2><div class="ppl">'
    + S.members.map(m => personRow({name: m.display_name || 'Unnamed', is_me: m.user_id === S.user.id}, ({owner: 'Created this calendar', admin: 'User · can edit', reviewer: 'Client · can approve', viewer: 'Can view'})[m.role] || m.role,
        m.role !== 'owner' && m.user_id !== S.user.id ? '<button class="btn sm danger" data-rm-member="' + esc(m.user_id) + '" data-name="' + esc(m.display_name || 'this person') + '">Remove</button>' : '')).join('')
    + '</div><p class="hint">Users are given calendars on the <a href="#/users">Users</a> page. Clients join through the client link.</p><div class="row-end"><button class="btn" data-share>' + ico('link') + 'Client link</button></div></div>'
    + '<div class="card"><h2>Delete calendar</h2><p class="hint">Deletes every post, comment and approval in this calendar. This can’t be undone.</p><div class="row-end"><button class="btn danger" id="delCal">Delete this calendar</button></div></div></div></div>');
  $('#setForm').addEventListener('submit', async e => {
    e.preventDefault();
    const th = THEME_KEYS.map((k, i) => [($('[data-theme-i="' + i + '"]').value || '').trim() || 'Theme ' + (i + 1), k]);
    const row = {name: $('#s-name').value.trim() || w.name, short_name: $('#s-short').value.trim(), title: $('#s-title').value.trim(), subtitle: $('#s-sub').value.trim(), default_cta: $('#s-cta').value, default_hashtags: $('#s-tags').value,
      time_zone: $('#s-tz').value.trim() || 'Asia/Manila', default_post_time: $('#s-time').value || '09:00', themes: th};
    try {
      const old = themes();
      S.ws = await api.q(sb.from('workspaces').update(row).eq('id', w.id).select().single());
      for (let i = 0; i < 4; i++) if (old[i] && old[i][0] !== th[i][0]) await api.q(sb.from('posts').update({theme: th[i][0]}).eq('workspace_id', w.id).eq('theme', old[i][0]));
      await loadWsData(); toast('Settings saved.'); renderSettings();
    } catch (err) { toast(errMsg(err)); }
  });
  $('#s-logo').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const path = w.id + '/logo-' + uuid() + '.' + (f.name.split('.').pop() || 'png').toLowerCase();
    const {error} = await sb.storage.from('media').upload(path, f, {contentType: f.type}); if (error) { toast(errMsg(error)); return; }
    try { S.ws = await api.q(sb.from('workspaces').update({logo_path: path}).eq('id', w.id).select().single()); toast('Logo updated.'); renderSettings(); } catch (err) { toast(errMsg(err)); }
  });
  const rm = $('#s-logo-rm'); if (rm) rm.addEventListener('click', async () => { try { S.ws = await api.q(sb.from('workspaces').update({logo_path: ''}).eq('id', w.id).select().single()); renderSettings(); } catch (err) { toast(errMsg(err)); } });
  $('#delCal').addEventListener('click', () => {
    modal('<h2>Delete ' + esc(w.name) + '?</h2><p class="hint">This deletes ' + S.posts.length + ' posts with their comments and approvals. Type the client name to confirm.</p><input id="delName" aria-label="Client name" placeholder="' + esc(w.name) + '"><div class="row-end"><button class="btn" data-mclose>Cancel</button><button class="btn danger solid" id="delGo" disabled>Delete calendar</button></div>');
    $('#delName').addEventListener('input', e => { $('#delGo').disabled = e.target.value.trim() !== w.name.trim(); });
    $('#delGo').addEventListener('click', async () => {
      try {
        const gone = await api.q(sb.from('workspaces').delete().eq('id', w.id).select('id'));
        if (!gone.length) throw new Error('permission');
        closeModal(); S.ws = null; toast('Calendar deleted.'); location.hash = '#/';
      } catch (err) { toast(errMsg(err)); }
    });
  });
}

// ---------------------------------------------------------------- modal & lightbox
function modal(html) { closeModal(); const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.innerHTML = '<div class="box">' + html + '</div>'; document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m) closeModal(); }); }
function closeModal() { const m = $('#modal'); if (m) m.remove(); }
function lightbox(src) { const l = document.createElement('div'); l.className = 'lightbox'; l.id = 'lb'; l.innerHTML = '<img src="' + esc(src) + '" alt="Design preview"><button class="btn" data-lbclose>Close</button>'; document.body.appendChild(l); }

// ---------------------------------------------------------------- router & events
function route() {
  closeModal(); const lb = $('#lb'); if (lb) lb.remove();
  const h = location.hash || '#/';
  let m;
  if ((m = h.match(/^#\/join\/([0-9a-f-]{36})/i))) return renderJoin(m[1]);
  if ((m = h.match(/^#\/invite\/([0-9a-f-]{36})/i))) return renderInvite(m[1]);
  if (h === '#/super') return renderSuper();
  if ((m = h.match(/^#\/c\/([0-9a-f-]{36})(?:\/(list|approvals|settings))?/i))) return openCalendar(m[1], m[2]);
  if (S.wsChan) { sb.removeChannel(S.wsChan); S.wsChan = null; }
  S.ws = null; S.open = null; const dw = $('#drawerWrap'); if (dw) dw.remove();
  if (h === '#/admins') return renderAdmins();
  if (h === '#/users') return renderUsers();
  if (h === '#/announcements') return renderAnnouncements();
  if (h === '#/calendars') return renderHome('cals');
  return renderHome();
}
document.addEventListener('click', e => {
  const t = e.target.closest('button, img[data-lb]'); if (!t) return;
  const d = t.dataset;
  if (t.id === 'menuBtn') { $('#side').classList.add('open'); $('#sideScrim').hidden = false; return; }
  if (t.id === 'sideScrim') return;
  if ('share' in d) { const s = $('#side'); if (s) s.classList.remove('open'); openShare(); }
  else if ('newcal' in d) openNewCal();
  else if ('mclose' in d) closeModal();
  else if (d.copy) { const el = $(d.copy); if (!el) return; let pr; try { pr = navigator.clipboard.writeText(el.value); } catch (er) { pr = Promise.reject(er); } pr.then(() => toast('Copied.'), () => { el.focus(); el.select(); toast('Copying is blocked here. The text is selected so you can copy it.'); }); }
  else if (d.revoke) confirmBox('Cancel this invite?', 'The link will stop working.', 'Cancel invite', async () => { await api.rpc('revoke_invite', {t: d.revoke}); toast('Invite cancelled.'); location.hash === '#/admins' ? renderAdmins() : renderUsers(); });
  else if (d.rmAdmin) confirmBox('Remove ' + d.name + ' as admin?', esc(d.name) + ' will lose admin access right away. They keep any calendars they created.', 'Remove admin', async () => { await api.rpc('remove_admin', {uid: d.rmAdmin}); toast('Admin removed.'); renderAdmins(); });
  else if (d.rmUser) confirmBox('Remove ' + d.name + '?', esc(d.name) + ' will lose access to all their calendars right away. Their posts and comments stay.', 'Remove user', async () => { await api.rpc('remove_user', {uid: d.rmUser}); toast('User removed.'); renderUsers(); });
  else if (d.editUser) editUser(d.editUser);
  else if (d.rmMember) confirmBox('Remove ' + d.name + ' from this calendar?', 'They won’t be able to open it anymore.', 'Remove', async () => { await api.q(sb.from('members').delete().eq('workspace_id', S.ws.id).eq('user_id', d.rmMember)); await loadWsData(); renderSettings(); });
  else if (d.dismiss) { const x = dismissed(); x.push(d.dismiss); store('cc-dismissed', JSON.stringify(x.slice(-300))); renderBanners(); refreshSideBadges(); }
  else if (d.annDel) confirmBox('Delete this announcement?', 'It disappears for everyone.', 'Delete', async () => { await api.q(sb.from('announcements').delete().eq('id', d.annDel)); await loadAnns(); });
  else if ('viewasOff' in d) { store('cc-viewas', null); applyViewAs(); route(); }
  else if ('rename' in d) { store('cc-name', null); S.name = ''; renderName(); }
  else if (d.view) { location.hash = '#/c/' + S.ws.id + (d.view === 'list' ? '/list' : ''); }
  else if (d.month) { const [y, mo] = S.month.split('-').map(Number); S.month = ymd(new Date(y, mo - 1 + Number(d.month), 1)).slice(0, 7); renderMain(); }
  else if (d.open) openPost(d.open);
  else if (d.addpost !== undefined) addPost(d.addpost || null);
  else if ('close' in d) closeDrawer();
  else if ('savepost' in d) savePost();
  else if ('approve' in d) approve();
  else if ('reopen' in d) reopen();
  else if (d.rmc) confirmBox('Delete this comment?', '', 'Delete', async () => { await api.q(sb.from('comments').delete().eq('id', d.rmc)); await reloadReview(); });
  else if (d.rmpv) { S.draft.previews.splice(Number(d.rmpv), 1); markDirty(); $('#pvWrap').innerHTML = previewsHTML(S.draft, true); }
  else if (d.lb) lightbox(api.media(pvPath(S.draft.previews[Number(d.lb)])));
  else if ('lbclose' in d) $('#lb').remove();
  else if ('copypost' in d) { const p = S.draft || cur(); const txt = [p.hook, p.body, p.cta, p.hashtags].filter(Boolean).join('\n\n'); try { navigator.clipboard.writeText(txt).then(() => toast('Copied the hook, caption, CTA and hashtags.'), () => toast('Copying is blocked here.')); } catch (er) { toast('Copying is blocked here.'); } }
  else if ('delpost' in d) confirmBox('Delete this post?', 'This can’t be undone.', 'Delete post', async () => { const id = S.open; await api.q(sb.from('posts').delete().eq('id', id)); S.posts = S.posts.filter(p => p.id !== id); S.dirty = false; closeDrawer(); renderMain(); toast('Post deleted.'); });
  else if ('csv' in d) exportCSV();
});
document.addEventListener('click', e => { if (e.target.id === 'sideScrim') { $('#side').classList.remove('open'); e.target.hidden = true; } });
document.addEventListener('change', e => {
  if (e.target.id === 'viewAs') { store('cc-viewas', e.target.value || null); applyViewAs(); toast(e.target.value ? 'Now viewing as ' + ROLE_LABEL[e.target.value] + '.' : 'Back to super admin.'); route(); }
  else if (e.target.dataset.annActive) { const on = e.target.checked; api.q(sb.from('announcements').update({active: on}).eq('id', e.target.dataset.annActive)).then(loadAnns, err => { toast(errMsg(err)); loadAnns(); }); }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if ($('#lb')) $('#lb').remove(); else if ($('#modal')) closeModal(); else if ($('#drawerWrap')) closeDrawer();
  else if ($('#side') && $('#side').classList.contains('open')) { $('#side').classList.remove('open'); $('#sideScrim').hidden = true; }
});
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && S.open) { e.preventDefault(); savePost(); } });

boot();
})();
