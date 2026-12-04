/* Content Calendar: super admin > admin > user > client, on Supabase.
   Routes: #/ home · #/calendars · #/admins · #/users · #/announcements · #/c/<id>[/list|/approvals|/settings]
           #/join/<client link> · #/invite/<team invite> · #/super (enter the super admin code) */
(() => {
'use strict';
const CFG = window.CC_CONFIG || {};
const APP = CFG.appName || 'Content Calendar';
const FORMATS = ['Carousel', 'Single post', 'Reel'];
const STATUSES = ['Idea', 'Draft', 'Ready', 'Scheduled', 'Posted'];
const THEME_KEYS = ['dream', 'worry', 'skeptic', 'life', 'five'];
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
  down: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
  timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.5h5M12 2.5v3"/>',
  folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5Z"/>',
  plan: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9.5h16M8 3v4M16 3v4M8 13.5l1.8 1.8L13 12"/>'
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
  const lk = location.hash.match(/^#\/login\/([0-9a-f-]{36})$/i);
  if (lk) { signInWithLink(lk[1], session); return; }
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
// Personal sign-in links (#/login/<key>): there are no passwords, so the link is how a person opens their account in a new browser.
async function signInWithLink(key, session) {
  const go = async () => {
    gate('Signing you in…', 'One moment.');
    try {
      const {data, error} = await sb.rpc('login_with_key', {k: key});
      if (error) throw error;
      if (!data || !data.email) { gate('This sign-in link doesn’t work anymore', 'It may have been replaced with a new one. Ask your admin for your current link.'); return; }
      const r = await sb.auth.signInWithPassword({email: data.email, password: data.password});
      if (r.error) throw r.error;
      if (data.name) { try { localStorage.setItem('cc-name', data.name); } catch (e) {} }
      try { sessionStorage.removeItem('cc-as'); } catch (e) {}
      history.replaceState(null, '', base() + '#/'); location.reload();
    } catch (e) { gate('Couldn’t sign you in', esc(e.message || 'Check your connection and try the link again.')); }
  };
  if (session && read('cc-name')) {
    $('#app').innerHTML = '<div class="center"><div class="card gate"><h1>Switch this browser to another account?</h1><p class="hint">This browser is signed in as <b>' + esc(read('cc-name')) + '</b>. Opening this sign-in link switches it to the linked account. To come back, open your own sign-in link.</p><div class="row-end"><button class="btn" id="lkNo">Stay as ' + esc(read('cc-name')) + '</button><button class="btn primary" id="lkYes">Switch account</button></div></div></div>';
    $('#lkNo').onclick = () => { history.replaceState(null, '', base() + '#/'); location.reload(); };
    $('#lkYes').onclick = go;
  } else go();
}
const loginURL = k => base() + '#/login/' + k;
async function showLoginLink(uid, name) {
  const self = uid === S.user.id;
  let k; try { k = await api.rpc('get_login_link', {uid}); } catch (e) { toast(errMsg(e)); return; }
  const draw = () => {
    modal('<h2>' + (self ? 'Your sign-in link' : esc(name) + '’s sign-in link') + '</h2><p class="hint">' + (self ? 'Open this link on another browser or your phone to use your account there.' : 'Send this to ' + esc(name) + '. Opening it signs that browser in as them, with no password.') + ' Keep it private: anyone with the link can use the account.</p>'
      + '<div class="field"><label for="lk-url">Sign-in link</label><div class="linkbox"><input id="lk-url" readonly value="' + esc(loginURL(k)) + '"><button class="btn primary" data-copy="#lk-url">Copy</button></div></div>'
      + '<p class="hint">If the link was shared with the wrong person, make a new one. The old link stops working; browsers already signed in stay signed in.</p>'
      + '<div class="row-end"><button class="btn danger" id="lkReset">Make a new link</button><button class="btn primary" data-mclose>Done</button></div>');
    $('#lkReset').onclick = () => confirmBox('Make a new sign-in link?', 'The current link will stop working.', 'Make new link', async () => {
      try { k = await api.rpc('reset_login_link', {uid}); toast('New link made. Send it again.'); setTimeout(draw, 50); } catch (e) { toast(errMsg(e)); } });
  };
  draw();
}
async function afterName() {
  sb.rpc('hello', {my_name: S.name}).then(() => {}, () => {});
  await refreshAccess();
  subscribeAnns(); loadAnns();
  window.addEventListener('hashchange', route);
  route();
}
const ALL_ON = {planner: true, focus: true, sops: true, community: true};
const has = f => !(S.features && S.features[f] === false);
async function refreshAccess() {
  try { const a = await api.rpc('my_access'); S.realRole = a.role || 'none'; S.myFeatures = Object.assign({}, ALL_ON, a.features || {}); S.business = a.business || {}; S.limit = a.limit || null; S.clients = a.clients || 0; }
  catch (e) {
    try { S.realRole = (await api.rpc('is_admin')) ? 'admin' : 'none'; } catch (e2) { S.realRole = 'none'; }
    if (S.realRole === 'none') { try { const m = await api.q(sb.from('members').select('role').eq('user_id', S.user.id)); S.realRole = m.some(x => x.role === 'owner' || x.role === 'admin') ? 'user' : m.length ? 'client' : 'none'; } catch (e3) {} }
  }
  applyViewAs();
}
// View as: the super admin can preview as any admin or user (or a generic admin/user view);
// an admin can preview as a specific user. Nobody can view as a super admin, and users can't switch at all.
function applyViewAs() {
  S.as = null; let v = '';
  if (S.realRole === 'superadmin' || S.realRole === 'admin') {
    try { S.as = JSON.parse(sessionStorage.getItem('cc-as') || 'null'); } catch (e) { S.as = null; }
    if (S.as && (!S.as.id || !['admin', 'user'].includes(S.as.role) || (S.as.role === 'admin' && S.realRole !== 'superadmin'))) { S.as = null; try { sessionStorage.removeItem('cc-as'); } catch (e) {} }
    if (!S.as && S.realRole === 'superadmin') v = read('cc-viewas') || '';
  }
  S.role = S.as ? S.as.role : (v === 'admin' || v === 'user') ? v : S.realRole;
  S.features = S.as ? Object.assign({}, ALL_ON, S.as.features || {}) : (S.myFeatures || ALL_ON);
  S.preview = !!S.as || S.role !== S.realRole;
}
function endViewAs() { try { sessionStorage.removeItem('cc-as'); } catch (e) {} store('cc-viewas', null); applyViewAs(); }
async function viewAsPerson(uid) {
  try {
    const p = await api.rpc('admin_view_user', {uid});
    try { sessionStorage.setItem('cc-as', JSON.stringify({id: p.id, role: p.role, name: p.name, features: p.features})); } catch (e) {}
    store('cc-viewas', null); applyViewAs(); closeModal(); toast('Now viewing as ' + p.name + '.'); location.hash = '#/'; route();
  } catch (e) { toast(errMsg(e)); }
}
async function openPersonPicker() {
  modal('<h2>View as a specific person</h2><p class="hint">Loading…</p>');
  await loadTeam(); if (!S.team) { closeModal(); return; }
  const T = S.team, row = (p, role) => '<div class="pp"><span class="av">' + esc(initials(p.name)) + '</span><div class="nm">' + esc(p.name) + '<small>' + role + '</small></div><button class="btn sm primary" data-viewas-person="' + esc(p.id) + '">View as</button></div>';
  modal('<h2>View as a specific person</h2><p class="hint">See the app the way they see it: their menu, features and client calendars. Their private planner, focus timer and SOPs stay private.</p><div class="ppl">'
    + (S.realRole === 'superadmin' ? T.admins.map(a => row(a, 'Admin')).join('') : '') + T.users.map(u => row(u, 'User')).join('')
    + ((S.realRole === 'superadmin' ? T.admins.length : 0) + T.users.length ? '' : '<p class="hint">No one to view as yet.</p>') + '</div><div class="row-end"><button class="btn" data-mclose>Close</button></div>');
}
function previewNote(what) {
  return '<div class="card"><div class="empty-c">' + capy('thinking', 'mid') + '<h2>' + esc(what) + ' is private</h2><p class="hint">' + (S.as ? esc(S.as.name) + '’s ' : 'Each user’s ') + esc(what.toLowerCase()) + ' belongs to them, so it isn’t shown in this preview. They see their own items here.</p><button class="btn primary" data-viewas-off>Back to my view</button></div></div>';
}
function featureOff(what) {
  return '<div class="card"><div class="empty-c">' + capy('tired', 'mid') + '<h2>' + esc(what) + ' is turned off</h2><p class="hint">' + (S.preview ? 'This feature is switched off for this person.' : 'Your admin has switched this feature off for your account. Ask them if you need it.') + '</p><a class="btn" href="#/">Back to dashboard</a></div></div>';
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
  const annN = visibleAnns().filter(a => a.active).length;
  const annBadge = annN ? '<span class="nb' + (visibleAnns().some(a => a.active && a.urgent) ? ' hot' : '') + '">' + annN + '</span>' : '';
  let h = '<div class="brand"><img class="capy mark" src="capy/happy.webp" alt=""><b>' + esc(APP) + '</b></div>';
  if (ws) {
    const id = ws.id, pend = S.posts.filter(p => !isApproved(p)).length;
    h += '<a class="acct" href="#/">' + logoHTML(ws) + '<span class="t"><b>' + esc(ws.name) + '</b><small>' + (r === 'client' ? 'Your calendar' : '‹ All calendars') + '</small></span></a>'
      + '<nav class="nav" aria-label="Calendar"><p class="nav-h">This calendar</p>'
      + navLink('#/c/' + id, 'cal', 'Calendar', active === 'wcal') + navLink('#/c/' + id + '/list', 'list', 'All posts', active === 'wlist')
      + navLink('#/c/' + id + '/approvals', 'check', 'Approvals', active === 'wapp', pend && r !== 'client' ? '<span class="nb">' + pend + '</span>' : '')
      + (isTeam() && canEditWs() ? '<button data-share>' + ico('link') + '<span class="nl">Share with client</span></button>' : '')
      + (canEditWs() ? navLink('#/c/' + id + '/settings', 'gear', 'Calendar settings', active === 'wset') : '')
      + (r === 'user' ? '<p class="nav-h">My workspace</p>' + navLink('#/', 'dash', 'Dashboard', false) + userNav('') + navLink('#/calendars', 'cal', 'Content planner', false) + (has('community') ? navLink('#/community', 'globe', 'Community <span class="beta">Beta</span>', false) : '') + navLink('#/announcements', 'mega', 'Announcements', false, annBadge)
        : isTeam() ? '<p class="nav-h">Workspace</p>' + navLink('#/', 'dash', 'Dashboard', false) + navLink('#/announcements', 'mega', 'Announcements', false, annBadge) : '')
      + '</nav>';
  } else {
    h += '<nav class="nav" aria-label="Main">';
    if (r === 'superadmin') {
      h += '<p class="nav-h">Command center</p>' + navLink('#/', 'dash', 'Overview', active === 'home')
        + '<p class="nav-h">People</p>' + navLink('#/admins', 'shield', 'Admins', active === 'admins')
        + '<p class="nav-h">Communication</p>' + navLink('#/announcements', 'mega', 'Announcements', active === 'anns', annBadge);
    } else if (r === 'admin') {
      h += '<p class="nav-h">Overview</p>' + navLink('#/', 'dash', 'Dashboard', active === 'home') + navLink('#/calendars', 'cal', 'Client calendars', active === 'cals')
        + '<p class="nav-h">People</p>' + (r === 'superadmin' ? navLink('#/admins', 'shield', 'Admins', active === 'admins') : '') + navLink('#/users', 'users', 'Users', active === 'users')
        + '<p class="nav-h">Communication</p>' + navLink('#/announcements', 'mega', 'Announcements', active === 'anns', annBadge)
        + '<p class="nav-h">Community</p>' + navLink('#/community', 'globe', 'Community <span class="beta">Beta</span>', active === 'community') + navLink('#/community-admin', 'gear', 'Community admin', active === 'cadmin', S.pendingBiz ? '<span class="nb hot">' + S.pendingBiz + '</span>' : '')
        + '<p class="nav-h">My tools</p>' + navLink('#/notepad', 'note', 'Notepad', active === 'notepad');
    } else if (r === 'user') {
      h += '<p class="nav-h">My workspace</p>' + navLink('#/', 'dash', 'Dashboard', active === 'home') + userNav(active)
        + '<p class="nav-h">Clients</p>' + navLink('#/calendars', 'cal', 'Content planner', active === 'cals') + (has('community') ? navLink('#/community', 'globe', 'Community <span class="beta">Beta</span>', active === 'community') : '') + navLink('#/announcements', 'mega', 'Announcements', active === 'anns', annBadge);
    } else {
      h += navLink('#/', 'cal', 'My calendars', active === 'home');
    }
    h += '</nav>';
  }
  h += '<div class="side-foot">'
    + (S.realRole === 'superadmin' || S.realRole === 'admin' ? '<label class="viewas">View as <select id="viewAs">'
        + (S.realRole === 'superadmin' ? '<option value="">Super admin (you)</option><option value="admin"' + (!S.as && S.role === 'admin' ? ' selected' : '') + '>Any admin</option><option value="user"' + (!S.as && S.role === 'user' ? ' selected' : '') + '>Any user</option>' : '<option value="">Admin (you)</option>')
        + (S.as ? '<option value="person" selected>' + esc(S.as.name) + '</option>' : '') + '<option value="pick">A specific person…</option></select></label>' : '')
    + '<div class="me"><span class="av">' + esc(initials(S.name)) + '</span><span class="t"><b>' + esc(S.name) + '</b><span class="role ' + S.role + '">' + ROLE_LABEL[S.role] + '</span></span></div>'
    + '<div class="row-wrap" style="padding:0 6px"><button class="linkbtn" data-rename>Change name</button>' + ((S.realRole === 'user' || S.realRole === 'admin' || S.realRole === 'superadmin') && !S.preview ? '<button class="linkbtn" data-mylink>My sign-in link</button>' : '') + '</div></div>';
  return h;
}
function userNav(active) {
  return (has('planner') ? navLink('#/planner', 'plan', 'Planner', active === 'planner') : '') + (has('focus') ? navLink('#/focus', 'timer', 'Focus timer', active === 'focus') : '') + (has('sops') ? navLink('#/sops', 'folder', 'SOP library', active === 'sops') : '') + navLink('#/notepad', 'note', 'Notepad', active === 'notepad');
}
function shell(active, title, sub, actions, body) {
  const viewbar = S.preview
    ? '<div class="viewbar"><span class="grow">You’re viewing the app as <b>' + (S.as ? esc(S.as.name) + ' (' + ROLE_LABEL[S.as.role] + ')' : 'any ' + ROLE_LABEL[S.role].toLowerCase()) + '</b>. Changes you make still count as you.</span><button class="btn sm primary" data-viewas-off>Back to my view</button></div>' : '';
  $('#app').innerHTML = '<div id="ticker" class="ticker" hidden></div><div class="shell"><aside class="side" id="side">' + sidebar(active) + '</aside><div class="side-scrim" id="sideScrim" hidden></div>'
    + '<div class="main"><header class="topbar"><div class="tb"><button class="menu" id="menuBtn" aria-label="Open menu">' + ico('menu') + '</button>'
    + '<div class="t"><h1 tabindex="-1" id="pageTitle">' + esc(title) + '</h1>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div><div class="row-wrap">' + (S.role === 'user' && has('focus') && !S.preview ? '<a class="pomochip" id="pomoChip" href="#/focus" hidden><img src="capy/focusing.webp" alt=""><span></span></a>' : '') + (actions || '') + '</div></div></header>'
    + '<div class="content">' + viewbar + body + '</div></div></div>';
  renderTicker();
  document.title = title + ' · ' + APP;
  if (S.role === 'user') pomoPaint();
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
  renderTicker(); refreshSideBadges();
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
function renderTicker() {
  const el = $('#ticker'); if (!el) return;
  const list = isTeam() ? visibleAnns().filter(a => a.active) : [];
  const sig = list.map(a => a.id + (a.updated_at || '')).join('|');
  let off = ''; try { off = sessionStorage.getItem('cc-tk-off') || ''; } catch (e) {}
  const show = !!list.length && off !== sig;
  el.hidden = !show; document.documentElement.style.setProperty('--tk', show ? '40px' : '0px');
  if (!show) { el.innerHTML = ''; return; }
  const urgent = list.some(a => a.urgent);
  el.className = 'ticker' + (urgent ? ' urgent' : ''); el.dataset.sig = sig;
  const item = (a, hid) => '<a class="tk-item" href="#/announcements"' + (hid ? ' tabindex="-1"' : '') + '>' + (a.urgent ? '<span class="tk-tag u">Urgent</span>' : urgent ? '<span class="tk-tag">Notice</span>' : '') + '<b>' + esc(a.title) + '</b>' + (a.body ? '<span class="tk-b"> ' + esc(String(a.body).replace(/\s+/g, ' ').slice(0, 220)) + '</span>' : '') + '</a>';
  const seq = hid => list.map(a => item(a, hid)).join('<span class="tk-sep" aria-hidden="true">✦</span>') + '<span class="tk-sep" aria-hidden="true">✦</span>';
  const len = list.reduce((n, a) => n + (a.title || '').length + Math.min(220, (a.body || '').length), 0);
  el.innerHTML = '<span class="tk-label">' + ico(urgent ? 'warn' : 'mega') + '<span class="hide-sm">' + (urgent ? 'Urgent' : 'Announcements') + '</span></span>'
    + '<div class="tk-view"><div class="tk-track" style="--dur:' + Math.max(16, Math.round(len * 0.2)) + 's"><span class="tk-run">' + seq(false) + '</span><span class="tk-run" aria-hidden="true">' + seq(true) + '</span></div></div>'
    + '<button class="tk-x" data-tk-off aria-label="Hide the announcements banner">×</button>';
}
function refreshSideBadges() {
  const side = $('#side'); if (!side) return;
  const act = side.querySelector('[aria-current="page"]'), key = act ? act.getAttribute('href') : '';
  side.innerHTML = sidebar(keyFor(key));
}
const keyFor = href => ({'#/': 'home', '#/calendars': 'cals', '#/admins': 'admins', '#/users': 'users', '#/announcements': 'anns', '#/planner': 'planner', '#/focus': 'focus', '#/sops': 'sops', '#/notepad': 'notepad'})[href] || (href && /\/list$/.test(href) ? 'wlist' : href && /\/approvals$/.test(href) ? 'wapp' : href && /\/settings$/.test(href) ? 'wset' : href && href.startsWith('#/c/') ? 'wcal' : '');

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
  const intro = S.role === 'superadmin' ? 'Post to your admins (or to every user). Urgent announcements show as a red banner, others as yellow.' : S.role === 'admin' ? 'Post to your users. Announcements from the super admin show here too.' : 'Updates from your admins.';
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
  const mine = a => S.realRole === 'superadmin' || (S.role === 'admin' && a.audience === 'users' && a.created_by === S.user.id);
  el.innerHTML = list.length ? list.map(a => annCard(a, 'list') + (mine(a) ? '<div class="row-wrap"><label class="switch go"><input type="checkbox" data-ann-active="' + esc(a.id) + '"' + (a.active ? ' checked' : '') + '><span class="track"></span><span>' + (a.active ? 'Showing' : 'Hidden') + '</span></label><button class="btn sm danger" data-ann-del="' + esc(a.id) + '">Delete</button></div>' : '')).join('')
    : '<p class="hint">No announcements yet.</p>';
}

// ---------------------------------------------------------------- dashboard & calendars
async function loadStats() {
  try { S.stats = S.as ? (await api.rpc('admin_view_user', {uid: S.as.id})).calendars : await api.rpc('calendar_stats'); } catch (e) { S.stats = null; S.statsErr = e; }
  if (S.realRole === 'superadmin' || S.realRole === 'admin') { try { S.pendingBiz = ((await api.rpc('community_admin_overview')).requests || []).filter(r => r.status === 'pending').length; } catch (e) {} }
}
const CLIENT_CAP = 20;
function newCalBtn() {
  if (!isTeam() || S.preview) return '';
  if (S.role === 'user') return S.clients >= CLIENT_CAP ? '<span class="pill warn">' + CLIENT_CAP + ' of ' + CLIENT_CAP + ' clients</span>' : '<span class="hint">' + S.clients + ' of ' + CLIENT_CAP + ' clients</span><button class="btn primary" data-newcal>+ New calendar</button>';
  return '<button class="btn primary" data-newcal>+ New calendar</button>';
}
// Delete a client calendar after typing its name (admins, from the calendar list).
function confirmDeleteCal(id, name, posts) {
  modal('<h2>Delete ' + esc(name) + '?</h2><p class="hint">This deletes the calendar with its ' + posts + ' post' + (posts == 1 ? '' : 's') + ', comments, approvals and client link. This can’t be undone. Type the client name to confirm.</p><input id="delName" aria-label="Client name" placeholder="' + esc(name) + '"><div class="row-end"><button class="btn" data-mclose>Cancel</button><button class="btn danger solid" id="delGo" disabled>Delete calendar</button></div>');
  $('#delName').addEventListener('input', e => { $('#delGo').disabled = e.target.value.trim() !== String(name).trim(); });
  $('#delGo').addEventListener('click', async () => {
    $('#delGo').disabled = true;
    try {
      const gone = await api.q(sb.from('workspaces').delete().eq('id', id).select('id'));
      if (!gone.length) throw new Error('You can’t delete this calendar.');
      closeModal(); toast(name + ' deleted.'); route();
    } catch (err) { toast(err.message && !err.code ? err.message : errMsg(err)); $('#delGo').disabled = false; }
  });
}
// Only the admin a calendar belongs to (or the super admin) can delete it. The database enforces this too.
const canDeleteWs = () => !S.preview && S.ws && (S.realRole === 'superadmin' || (S.realRole === 'admin' && S.ws.admin_id === S.user.id));
function calTable(list) {
  if (!list.length) return '<div class="empty">' + (isTeam() ? 'No client calendars yet. Click <b>New calendar</b> to add one.' : 'No calendars yet.') + '</div>';
  return '<div class="tablewrap"><table><thead><tr><th>Client</th><th class="num">Posts</th><th class="num hide-sm">Ready</th><th>Client approved</th><th class="num hide-sm">Designs</th><th class="hide-sm">Next post</th><th class="hide-sm">Last activity</th><th></th></tr></thead><tbody>'
    + list.map(c => { const pct = c.posts ? Math.round(c.approved / c.posts * 100) : 0;
      return '<tr><td><span class="client">' + logoHTML(c) + '<span>' + esc(c.name) + '<br><span class="hint">' + esc(c.title || '') + '</span></span></span></td>'
        + '<td class="num">' + c.posts + '</td><td class="num hide-sm">' + c.ready + '</td>'
        + '<td><div class="row-wrap" style="flex-wrap:nowrap"><div class="bar" style="flex:1"><i style="width:' + pct + '%"></i></div><span class="hint" style="white-space:nowrap">' + c.approved + ' of ' + c.posts + '</span></div></td>'
        + '<td class="num hide-sm">' + c.designs + '</td><td class="hide-sm">' + (c.next_date ? esc(nice(c.next_date)) : '<span class="hint">None</span>') + '</td>'
        + '<td class="hide-sm">' + esc(ago(c.last_activity)) + '</td><td class="num"><div class="row-wrap" style="flex-wrap:nowrap;justify-content:flex-end"><a class="btn sm" href="#/c/' + esc(c.id) + '">Open</a>' + (isAdminUp() && !S.preview && c.my_role === 'owner' ? '<button class="btn sm danger" data-del-cal="' + esc(c.id) + '" data-name="' + esc(c.name) + '" data-posts="' + (c.posts || 0) + '">Delete</button>' : '') + '</div></td></tr>'; }).join('')
    + '</tbody></table></div>';
}
async function renderHome(which) {
  shell(which === 'cals' ? 'cals' : 'home', 'Loading…', '', '', '<p class="hint">Loading…</p>');
  await loadStats();
  const list = S.stats || [];
  if (S.role === 'client' && list.length === 1 && which !== 'cals') { location.replace('#/c/' + list[0].id); return; }
  const newBtn = newCalBtn();
  if (isAdminUp() && which !== 'cals') {
    const T = list.reduce((a, c) => ({posts: a.posts + c.posts, approved: a.approved + c.approved, comments: a.comments + c.comments, ready: a.ready + c.ready}), {posts: 0, approved: 0, comments: 0, ready: 0});
    const behind = list.filter(c => c.posts && c.approved / c.posts < .5).length;
    const kpi = (k, v, n) => '<div class="kpi"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="n">' + n + '</div></div>';
    shell('home', S.role === 'superadmin' ? 'Super admin dashboard' : 'Admin dashboard', 'Every client calendar at a glance', newBtn,
      '<div class="kpis">' + kpi('Client calendars', list.length, behind + ' under half approved') + kpi('Posts planned', T.posts, T.ready + ' ready or later')
      + kpi('Client approved', T.approved, (T.posts ? Math.round(T.approved / T.posts * 100) : 0) + '% of all posts') + kpi('Waiting on clients', T.posts - T.approved, 'posts not yet approved')
      + kpi('Comments', T.comments, 'across all calendars') + '</div>'
      + (S.pendingBiz && !S.preview ? '<div class="viewbar"><span class="grow"><b>' + S.pendingBiz + ' business access request' + (S.pendingBiz === 1 ? '' : 's') + '</b> waiting for review.</span><a class="btn sm primary" href="#/community-admin">Review</a></div>' : '')
      + '<div id="corkSlot"></div><h2 style="font-size:17px">Client calendars</h2>' + calTable(list));
    if (S.role === 'admin') EXT.home.forEach(f => f());
  } else {
    shell(which === 'cals' ? 'cals' : 'home', S.role === 'user' ? 'Content planner' : which === 'cals' ? 'Client calendars' : 'My calendars', S.role === 'client' ? 'Calendars shared with you for approval' : isAdminUp() ? '' : 'The client calendars you work on', newBtn, calTable(list));
  }
}
// ---------------------------------------------------------------- super admin command center
function superElsewhere() {
  shell('home', 'Handled by your admins', '', '', '<div class="card"><div class="empty-c">' + capy('thinking', 'mid') + '<h2>Client work is run by your admins</h2><p class="hint">The command center covers admins, their user limits and announcements. To look at calendars, users or Community the way an admin does, choose <b>Any admin</b> or a specific admin under <b>View as</b>.</p><a class="btn primary" href="#/">Back to command center</a></div></div>');
}
async function renderCommand() {
  shell('home', 'Command center', 'Your admins, their user limits and announcements', '', '<p class="hint">Loading…</p>');
  await loadTeam(); if (!S.team || !(location.hash === '#/' || location.hash === '') || S.role !== 'superadmin') return;
  const T = S.team, A = T.admins, inv = T.invites.filter(i => i.kind === 'admin');
  const seats = A.reduce((a, x) => a + (x.max_users || 0), 0), used = A.reduce((a, x) => a + (x.used || 0), 0);
  const full = A.filter(x => x.used >= x.max_users).length;
  const toAdmins = (S.anns || []).filter(a => a.audience === 'admins');
  const live = toAdmins.filter(a => a.active !== false);
  const kpi = (k, v, n) => '<div class="kpi"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="n">' + n + '</div></div>';
  const bar = (u, m) => '<span class="seat"><span style="width:' + (m ? Math.min(100, Math.round(u / m * 100)) : 100) + '%"' + (u >= m ? ' class="full"' : '') + '></span></span>';
  shell('home', 'Command center', 'Your admins, their user limits and announcements', '<a class="btn" href="#/announcements">New announcement</a><a class="btn primary" href="#/admins">+ Add admin</a>',
    '<div class="kpis">' + kpi('Admins', A.length, 'No limit · ' + inv.length + ' invite' + (inv.length === 1 ? '' : 's') + ' waiting') + kpi('Users', T.users.length, 'across all admins')
    + kpi('User seats used', used + ' of ' + seats, full ? full + ' admin' + (full === 1 ? ' is' : 's are') + ' at their limit' : 'Room to grow') + kpi('Live announcements', live.length, 'to admins') + '</div>'
    + '<div class="cols"><div class="col"><div class="card"><div class="ch"><h2>Admins <span class="cnt">' + A.length + '</span></h2><a class="linkbtn" href="#/admins">Manage</a></div>'
    + (A.length ? '<div class="ppl">' + A.map(a => personRow(a, '<span class="seatcell">' + bar(a.used, a.max_users) + '<span>' + a.used + ' of ' + a.max_users + ' users · ' + (a.calendars || 0) + ' calendars</span></span>Seen ' + esc(ago(a.last_seen)),
        '<button class="btn sm primary" data-login="' + esc(a.id) + '" data-name="' + esc(a.name) + '">Sign-in link</button><button class="btn sm" data-limit="' + esc(a.id) + '" data-name="' + esc(a.name) + '" data-max="' + a.max_users + '">User limit</button><button class="btn sm" data-viewas-person="' + esc(a.id) + '">View as</button>')).join('') + '</div>'
      : '<div class="empty-c small">' + capy('happy', 'mini') + '<p>No admins yet. Add your first admin to start handing out work.</p><a class="btn primary" href="#/admins">+ Add admin</a></div>')
    + '</div></div><div class="col"><div class="card"><div class="ch"><h2>Announcements to admins <span class="cnt">' + toAdmins.length + '</span></h2><a class="linkbtn" href="#/announcements">All announcements</a></div>'
    + (toAdmins.length ? '<div class="ppl">' + toAdmins.slice(0, 5).map(a => '<div class="pp"><span class="pill ' + (a.urgent ? 'bad' : 'warn') + '">' + (a.urgent ? 'Urgent' : 'Notice') + '</span><div class="nm">' + esc(a.title) + '<small>' + esc(fmtWhen(a.created_at)) + (a.active === false ? ' · Hidden' : '') + '</small></div></div>').join('') + '</div>'
      : '<p class="hint">Nothing posted to admins yet.</p>') + '<div class="row-end"><a class="btn primary" href="#/announcements">Post to admins</a></div></div></div></div>');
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
    try { const id = await api.rpc('create_workspace', {ws: {name: $('#nc-name').value.trim(), title: $('#nc-title').value.trim(), subtitle: $('#nc-sub').value.trim(), my_name: S.name}}); closeModal(); S.clients++; location.hash = '#/c/' + id; }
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
  return '<div class="inv"><div class="row-wrap"><b style="flex:1">' + esc(inv.label || (inv.kind === 'admin' ? 'New admin' : 'New user')) + '</b><span class="pill' + (inv.business ? ' ok' : '') + '">' + (inv.kind === 'admin' ? 'Admin invite' : inv.business ? 'Business user' : 'Regular user') + '</span></div>'
    + (inv.kind === 'user' && inv.features ? (() => { const off = FEATS.filter(f => inv.features[f[0]] === false).map(f => f[1]); return off.length ? '<p class="hint">Off: ' + esc(off.join(', ')) + '</p>' : ''; })() : '')
    + (inv.template ? '<p class="hint">New calendar: <b>' + esc(inv.template.name || 'My first client') + '</b>' + (inv.template.from ? ' (from a template)' : ' (standard template)') + '</p>' : '')
    + (inv.calendars && inv.calendars.length ? '<div class="chips">' + inv.calendars.map(n => '<span class="pill">' + esc(n) + '</span>').join('') + '</div>' : '')
    + '<div class="linkbox"><input readonly value="' + esc(inviteURL(inv.token)) + '" aria-label="Invite link" id="inv-' + esc(inv.token) + '"><button class="btn sm primary" data-copy="#inv-' + esc(inv.token) + '">Copy</button><button class="btn sm danger" data-revoke="' + esc(inv.token) + '">Cancel</button></div>'
    + '<p class="hint">Made ' + esc(ago(inv.created_at)) + (inv.by ? ' by ' + esc(inv.by) : '') + '. Works once: whoever opens it first gets the access.</p></div>';
}
const adminPick = (kind, id, cur, admins) => '<select class="apick" data-' + kind + '="' + esc(id) + '" aria-label="Admin"><option value="">Unassigned</option>' + admins.map(a => '<option value="' + esc(a.id) + '"' + (a.id === cur ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select>';
document.addEventListener('change', async e => {
  const t = e.target; if (!t.classList || !t.classList.contains('apick')) return;
  const adm = t.value || null;
  try {
    if (t.dataset.assignUser) await api.rpc('assign_user_admin', {uid: t.dataset.assignUser, adm});
    else if (t.dataset.assignCal) await api.rpc('assign_calendar_admin', {ws: t.dataset.assignCal, adm});
    toast(adm ? 'Moved to ' + t.options[t.selectedIndex].text + '.' : 'Now unassigned.'); renderAdmins();
  } catch (err) { toast(errMsg(err)); renderAdmins(); }
});
async function renderAdmins() {
  if (S.role !== 'superadmin') { denied(); return; }
  shell('admins', 'Admins', 'Only you, the super admin, can add or remove admins.', '', '<p class="hint">Loading…</p>');
  await loadTeam(); if (!S.team || location.hash !== '#/admins') return;
  const T = S.team, inv = T.invites.filter(i => i.kind === 'admin');
  shell('admins', 'Admins', 'Only you, the super admin, can add or remove admins.', '',
    '<div class="cols"><div class="col"><div class="card"><h2>Admins <span class="cnt">' + T.admins.length + '</span></h2><p class="hint">You can add as many admins as you need. Each admin is a separate account: they only see their own client calendars, their own users and their own announcements. You set how many users each admin can add with <b>User limit</b>.</p><div class="ppl">'
    + (T.admins.length ? T.admins.map(a => personRow(a, a.used + ' of ' + a.max_users + ' users · ' + (a.calendars || 0) + ' client calendar' + (a.calendars === 1 ? '' : 's') + ' · seen ' + esc(ago(a.last_seen)),
        '<button class="btn sm primary" data-login="' + esc(a.id) + '" data-name="' + esc(a.name) + '">Sign-in link</button><button class="btn sm" data-limit="' + esc(a.id) + '" data-name="' + esc(a.name) + '" data-max="' + a.max_users + '">User limit</button><button class="btn sm" data-viewas-person="' + esc(a.id) + '">View as</button><button class="btn sm danger" data-rm-admin="' + esc(a.id) + '" data-name="' + esc(a.name) + '">Remove</button>')).join('') : '<p class="hint">No admins yet. Send an admin invite (on the right), make someone below an admin, or use <b>View as › Any admin</b> to look around.</p>')
    + '</div></div><div class="card"><h2>Super admins <span class="cnt">' + T.supers.length + '</span></h2><div class="ppl">' + T.supers.map(s => personRow(s, 'Super admin · seen ' + esc(ago(s.last_seen)))).join('') + '</div>'
    + '<p class="hint">To use super admin in another browser, copy <b>My sign-in link</b> at the bottom of the sidebar, or open this site with <b>#/super</b> at the end of the address and enter your super admin code.</p></div>'
    + '<div class="card"><h2>Users by admin <span class="cnt">' + T.users.length + '</span></h2><p class="hint">Each admin only sees their own users. Choose who each person belongs to; the unassigned calendars they work on move with them.</p><div class="ppl">'
    + (T.users.length ? T.users.map(u => personRow(u, (u.business ? 'Business user' : 'User') + ' · ' + u.calendars.length + ' calendar' + (u.calendars.length === 1 ? '' : 's') + (u.calendars.length ? ': ' + u.calendars.slice(0, 2).map(c => esc(c.name)).join(', ') + (u.calendars.length > 2 ? '…' : '') : '') + ' · seen ' + esc(ago(u.last_seen)),
        adminPick('assign-user', u.id, u.admin_id, T.admins) + '<button class="btn sm primary" data-login="' + esc(u.id) + '" data-name="' + esc(u.name) + '">Sign-in link</button>')).join('') : '<p class="hint">No users yet.</p>')
    + '</div></div>'
    + '<div class="card"><h2>Client calendars by admin <span class="cnt">' + T.calendars.length + '</span></h2><p class="hint">Each admin only sees the client calendars that belong to them. Unassigned ones are only visible to you and the people already working on them.</p><div class="ppl">'
    + (T.calendars.length ? T.calendars.map(c => '<div class="pp"><div class="nm">' + esc(c.name) + '<small>' + (c.admin_id ? 'Belongs to ' + esc((T.admins.find(a => a.id === c.admin_id) || {}).name || 'an admin') : 'Unassigned') + '</small></div>' + adminPick('assign-cal', c.id, c.admin_id, T.admins) + '</div>').join('') : '<p class="hint">No client calendars yet.</p>')
    + '</div></div></div>'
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
  await Promise.all([loadTeam(), refreshAccess()]); if (!S.team || location.hash !== '#/users') return;
  const T = S.team, inv = T.invites.filter(i => i.kind === 'user');
  const cals = T.calendars || [];
  shell('users', 'Users', 'Your team members. Users work on the calendars you give them.', '',
    '<div class="cols"><div class="col"><div class="card"><h2>Users <span class="cnt">' + T.users.length + '</span></h2><p class="hint">Users work on up to ' + CLIENT_CAP + ' client calendars each: they add and delete clients, edit posts, upload designs and send the client link for approval. Use <b>Edit access</b> to change a user’s account type and tools.</p><div class="ppl">'
    + (T.users.length ? T.users.map(u => { const off = FEATS.filter(f => u.features && u.features[f[0]] === false).map(f => f[1]);
        return personRow(u, u.calendars.length + ' of ' + CLIENT_CAP + ' clients' + (u.calendars.length ? ': ' + u.calendars.slice(0, 3).map(c => esc(c.name)).join(', ') + (u.calendars.length > 3 ? '…' : '') : '') + ' · seen ' + esc(ago(u.last_seen))
          + (off.length ? '<br><span class="pill warn">Off: ' + esc(off.join(', ')) + '</span>' : '') + ' ' + (u.business ? '<span class="pill ok">Business user</span>' : '<span class="pill">Regular user</span>'),
          '<button class="btn sm primary" data-login="' + esc(u.id) + '" data-name="' + esc(u.name) + '">Sign-in link</button><button class="btn sm" data-features="' + esc(u.id) + '">Edit access</button><button class="btn sm" data-edit-user="' + esc(u.id) + '">Calendars</button><button class="btn sm" data-viewas-person="' + esc(u.id) + '">View as</button><button class="btn sm danger" data-rm-user="' + esc(u.id) + '" data-name="' + esc(u.name) + '">Remove</button>'); }).join('') : '<p class="hint">No users yet. Add one on the right.</p>')
    + '</div></div>' + (S.role === 'admin' ? '<div class="card"><h2>Admins <span class="cnt">' + (T.admins.length + T.supers.length) + '</span></h2><div class="ppl">' + T.supers.map(s => personRow(s, 'Super admin')).join('') + T.admins.map(a => personRow(a, 'Admin')).join('') + '</div><p class="hint">Only the super admin can add or remove admins.</p></div>' : '') + '</div>'
    + '<div class="col"><form class="card" id="addUser"><h2>Add a user</h2><p class="hint">Choose the account type and tools, then send them the one-time invite link. Calendars are optional; users can add their own clients later.</p>'
    + (S.limit ? '<p class="' + (S.limit.used >= S.limit.max ? 'pill warn' : 'hint') + '">You’ve added ' + S.limit.used + ' of ' + S.limit.max + ' users' + (S.limit.used >= S.limit.max ? '. Ask the super admin to raise your limit.' : '.') + '</p>' : '')
    + '<div class="field"><label for="us-name">Who is it for?</label><input id="us-name" maxlength="80" placeholder="e.g. Aikyy (designer)"></div>'
    + '<div class="field"><span class="flabel">Account type</span><div class="types">' + typeOpt('ut', 'regular', true) + typeOpt('ut', 'business', false) + '</div></div>'
    + '<div class="field"><span class="flabel">Features</span><div class="checks">' + FEATS.map(([k, l]) => '<label class="check"><input type="checkbox" name="uf-new" value="' + k + '" checked> ' + l + '</label>').join('') + '</div></div>'
    + '<div class="field"><span class="flabel">Content calendars</span>'
    + (cals.length ? '<p class="hint">Give them existing client calendars, start them with a new calendar from a template, or both.</p><div class="checks">' + cals.map(c => '<label class="check"><input type="checkbox" name="uc" value="' + esc(c.id) + '"> ' + esc(c.name) + '</label>').join('') + '</div>' : '<p class="hint">There are no client calendars yet, so start them with one from a template.</p>')
    + '<div><label class="check tplcheck"><input type="checkbox" id="us-tpl"' + (cals.length ? '' : ' checked') + '> <span>Add a new calendar from a template</span></label></div>'
    + '<div class="tplbox" id="tplBox"' + (cals.length ? ' hidden' : '') + '><div class="grid2"><div class="field"><label for="us-tname">Client name</label><input id="us-tname" maxlength="80" placeholder="My first client"></div>'
    + '<div class="field"><label for="us-tfrom">Template</label><select id="us-tfrom"><option value="">Standard 90-day calendar</option>' + cals.map(c => '<option value="' + esc(c.id) + '">Same setup as ' + esc(c.name) + '</option>').join('') + '</select></div></div>'
    + '<p class="hint">The new calendar starts empty. A template copies the title, themes, CTA, hashtags and posting time, not the posts.</p></div></div>'
    + '<div class="row-end"><button class="btn primary" type="submit"' + (S.limit && S.limit.used >= S.limit.max ? ' disabled' : '') + '>Create user invite</button></div></form>'
    + '<div class="card"><h2>Waiting to be accepted <span class="cnt">' + inv.length + '</span></h2>' + (inv.length ? inv.map(inviteBox).join('') : '<p class="hint">No open user invites.</p>') + '</div></div></div>');
  wireTypes($('#addUser'), 'ut', 'uf-new');
  $('#us-tpl').addEventListener('change', e => { $('#tplBox').hidden = !e.target.checked; if (e.target.checked) $('#us-tname').focus(); });
  $('#addUser').addEventListener('submit', async e => {
    e.preventDefault();
    const ids = Array.from(document.querySelectorAll('input[name=uc]:checked')).map(x => x.value);
    const feats = {}; document.querySelectorAll('input[name=uf-new]').forEach(x => { feats[x.value] = x.checked; });
    const biz = (document.querySelector('input[name=ut]:checked') || {}).value === 'business';
    const tpl = $('#us-tpl').checked ? {name: $('#us-tname').value.trim(), from: $('#us-tfrom').value || null} : null;
    if (!ids.length && !tpl) { toast('Pick a calendar, or add a new one from a template.'); return; }
    if (ids.length + (tpl ? 1 : 0) > CLIENT_CAP) { toast('A user can work on up to ' + CLIENT_CAP + ' client calendars.'); return; }
    try { await api.rpc('create_invite', {kind: 'user', label: $('#us-name').value.trim(), calendars: ids, features: feats, business: biz, template: tpl}); await refreshAccess(); toast('User invite created. Copy the link and send it.'); renderUsers(); }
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
    if (ids.length > CLIENT_CAP) { toast('A user can work on up to ' + CLIENT_CAP + ' client calendars.'); return; }
    try { await api.rpc('set_user_calendars', {uid: id, cals: ids}); closeModal(); toast('Calendars updated.'); renderUsers(); } catch (err) { toast(errMsg(err)); }
  });
}
const FEATS = [['planner', 'Planner'], ['focus', 'Focus timer'], ['sops', 'SOP library'], ['community', 'Community']];
const typeOpt = (name, v, on) => '<label class="type"><input type="radio" name="' + name + '" value="' + v + '"' + (on ? ' checked' : '') + '><span><b>' + (v === 'business' ? 'Business user' : 'Regular user') + '</b><small>' + (v === 'business' ? 'Gets a business profile in Local Finds and can post products, services and courses. Community is always on.' : 'Uses the tools you pick below. Can request business access later.') + '</small></span></label>';
// Business users always keep Community: tick it and lock it while Business is chosen.
function wireTypes(root, typeName, featName) {
  const sync = () => { const biz = (root.querySelector('input[name=' + typeName + ']:checked') || {}).value === 'business';
    const c = root.querySelector('input[name=' + featName + '][value=community]'); if (!c) return;
    if (biz) c.checked = true; c.disabled = biz; c.closest('label').title = biz ? 'Business users always have Community.' : ''; };
  root.addEventListener('change', e => { if (e.target.name === typeName) sync(); }); sync();
}
function editFeatures(id) {
  const u = S.team.users.find(x => x.id === id); if (!u) return;
  modal('<form id="ufForm"><h2>' + esc(u.name) + '’s access</h2>'
    + '<div class="field"><span class="flabel">Account type</span><div class="types">' + typeOpt('et', 'regular', !u.business) + typeOpt('et', 'business', !!u.business) + '</div></div>'
    + '<div class="field"><span class="flabel">Features</span><p class="hint">Turning a tool off hides it right away. Their saved items are kept and come back if you turn it on again.</p>'
    + FEATS.map(([k, l]) => '<label class="switch go"><input type="checkbox" name="uf" value="' + k + '"' + (!u.features || u.features[k] !== false ? ' checked' : '') + '><span class="track"></span><span><b>' + l + '</b></span></label>').join('') + '</div>'
    + (u.business ? '<p class="hint">Switching to Regular hides their business, posts and courses from Community. Switching back shows them again.</p>' : '')
    + '<div class="row-end"><button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>');
  const f = $('#ufForm'); wireTypes(f, 'et', 'uf');
  f.addEventListener('submit', async e => {
    e.preventDefault(); const feats = {}; f.querySelectorAll('input[name=uf]').forEach(x => { feats[x.value] = x.checked; });
    const biz = (f.querySelector('input[name=et]:checked') || {}).value === 'business';
    try {
      await api.rpc('set_user_features', {uid: id, feats});
      if (biz !== !!u.business) await api.rpc('set_user_business', {uid: id, on_: biz});
      closeModal(); toast('Access updated.'); renderUsers();
    } catch (err) { toast(errMsg(err)); }
  });
}
function editLimit(id, name, max) {
  modal('<form id="alForm"><h2>' + esc(name) + '’s user limit</h2><p class="hint">How many users ' + esc(name) + ' can add, counting open invites.</p><div class="field"><label for="al-n">Maximum users</label><input id="al-n" type="number" min="0" max="1000" required value="' + esc(max) + '"></div>'
    + '<div class="row-end"><button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">Save limit</button></div></form>');
  $('#alForm').addEventListener('submit', async e => {
    e.preventDefault();
    try { await api.rpc('set_admin_limit', {uid: id, n: Math.round(Number($('#al-n').value))}); closeModal(); toast('Limit saved.'); route(); } catch (err) { toast(errMsg(err)); }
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
  const fresh = S.realRole !== 'none';
  const what = info.kind === 'admin' ? 'an <b>admin</b>. You’ll start with your own empty account: no client calendars, no users and an empty planner' : 'a <b>user</b> on ' + esc(info.from) + '’s team';
  $('#app').innerHTML = '<div class="center"><div class="card gate"><h1>You’re invited</h1><p class="hint">' + esc(info.from) + ' invited you to join as ' + what + '.</p>'
    + (fresh ? '<p class="hint">This browser is signed in as <b>' + esc(S.name || 'someone') + '</b>. Accepting creates a <b>new account</b> here; ' + esc(S.name || 'that account') + ' isn’t changed. To go back to it later, open its sign-in link. Using a private window keeps both open.</p>' : '')
    + '<div class="field"><label for="inv-name">Your name</label><input id="inv-name" maxlength="80" value="' + (fresh ? '' : esc(S.name)) + '" placeholder="e.g. Maria Santos"></div>'
    + '<button class="btn primary" id="accept">' + (fresh ? 'Create new account and join' : 'Accept invite') + '</button></div></div>';
  $('#accept').addEventListener('click', async () => {
    const name = $('#inv-name').value.trim(); if (!name) { toast('Enter your name.'); return; }
    $('#accept').disabled = true;
    try {
      if (fresh) {
        await sb.auth.signOut({scope: 'local'});
        const r = await sb.auth.signInAnonymously(); if (r.error) throw r.error;
        S.user = r.data.session.user;
      }
      const k = await api.rpc('accept_invite', {t: tok, my_name: name}); if (!k) throw new Error('This invite was already used.');
      try { localStorage.setItem('cc-name', name); sessionStorage.removeItem('cc-as'); localStorage.removeItem('cc-viewas'); } catch (e) {}
      history.replaceState(null, '', base() + '#/'); location.reload();
    } catch (e) { toast(e.message && !e.code ? e.message : errMsg(e)); $('#accept').disabled = false; }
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
  if (!canEditWs()) { denied(); return; }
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
    + '<div class="field"><span class="flabel">Content themes</span><div class="grid2">' + THEME_KEYS.map((k, i) => '<input class="t-' + k + '" data-theme-i="' + i + '" maxlength="40" value="' + esc((t[i] || [''])[0]) + '"' + (i === 4 ? ' placeholder="Theme 5 (optional)"' : '') + ' aria-label="Theme ' + (i + 1) + '" style="border-left:5px solid var(--c)">').join('') + '</div></div>'
    + '<div class="row-end"><button class="btn primary" type="submit">Save settings</button></div></form></div>'
    + '<div class="col"><div class="card"><h2>People with access <span class="cnt">' + S.members.length + '</span></h2><div class="ppl">'
    + S.members.map(m => personRow({name: m.display_name || 'Unnamed', is_me: m.user_id === S.user.id}, ({owner: 'Created this calendar', admin: 'User · can edit', reviewer: 'Client · can approve', viewer: 'Can view'})[m.role] || m.role,
        m.user_id !== S.user.id && !S.preview && (isAdminUp() || m.role === 'reviewer' || m.role === 'viewer') ? '<button class="btn sm danger" data-rm-member="' + esc(m.user_id) + '" data-name="' + esc(m.display_name || 'this person') + '">Remove</button>' : '')).join('')
    + '</div><p class="hint">' + (isAdminUp() ? 'Users are given calendars on the <a href="#/users">Users</a> page. ' : '') + 'Clients join through the client link.</p><div class="row-end"><button class="btn" data-share>' + ico('link') + 'Client link</button></div></div>'
    + (canDeleteWs() ? '<div class="card"><h2>Delete calendar</h2><p class="hint">Deletes every post, comment and approval in this calendar. This can’t be undone.</p><div class="row-end"><button class="btn danger" id="delCal">Delete this calendar</button></div></div>' : '') + '</div></div>');
  $('#setForm').addEventListener('submit', async e => {
    e.preventDefault();
    const th = THEME_KEYS.map((k, i) => [($('[data-theme-i="' + i + '"]').value || '').trim() || (i < 4 ? 'Theme ' + (i + 1) : ''), k]).filter(x => x[0]);
    const row = {name: $('#s-name').value.trim() || w.name, short_name: $('#s-short').value.trim(), title: $('#s-title').value.trim(), subtitle: $('#s-sub').value.trim(), default_cta: $('#s-cta').value, default_hashtags: $('#s-tags').value,
      time_zone: $('#s-tz').value.trim() || 'Asia/Manila', default_post_time: $('#s-time').value || '09:00', themes: th};
    try {
      const old = themes();
      S.ws = await api.q(sb.from('workspaces').update(row).eq('id', w.id).select().single());
      for (let i = 0; i < th.length; i++) if (old[i] && old[i][0] !== th[i][0]) await api.q(sb.from('posts').update({theme: th[i][0]}).eq('workspace_id', w.id).eq('theme', old[i][0]));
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
  if ($('#delCal')) $('#delCal').addEventListener('click', () => {
    modal('<h2>Delete ' + esc(w.name) + '?</h2><p class="hint">This deletes ' + S.posts.length + ' posts with their comments and approvals. Type the client name to confirm.</p><input id="delName" aria-label="Client name" placeholder="' + esc(w.name) + '"><div class="row-end"><button class="btn" data-mclose>Cancel</button><button class="btn danger solid" id="delGo" disabled>Delete calendar</button></div>');
    $('#delName').addEventListener('input', e => { $('#delGo').disabled = e.target.value.trim() !== w.name.trim(); });
    $('#delGo').addEventListener('click', async () => {
      try {
        const gone = await api.q(sb.from('workspaces').delete().eq('id', w.id).select('id'));
        if (!gone.length) throw new Error('permission');
        closeModal(); S.ws = null; if (S.clients) S.clients--; toast('Calendar deleted.'); location.hash = '#/';
      } catch (err) { toast(errMsg(err)); }
    });
  });
}

// ---------------------------------------------------------------- capybara art (the user's own sticker set)
const CAPY_MSG = {ready: 'Ready to focus!', start: 'Focus time!', focusing: 'Working on it…', deep: 'Stay focused!', pause: 'Need a quick break?', short: 'Relax a bit…', long: 'Rest and recharge!', reward: 'Nice work! Here’s a carrot 🥕', streak: 'Great streak!', goal: 'You did it today! 🎉'};
const capy = (name, cls, alt) => '<img class="capy ' + (cls || '') + '" src="capy/' + name + '.webp" alt="' + esc(alt || '') + '" draggable="false">';
const COLORS = ['capy', 'yuzu', 'leaf', 'sky', 'rose'];
const COLOR_LABEL = {capy: 'Caramel', yuzu: 'Yuzu', leaf: 'Leaf', sky: 'Sky', rose: 'Rose'};
const safeURL = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const userOnly = () => S.role === 'user';

// ---------------------------------------------------------------- Pomodoro engine (runs in the background on every page)
const POMO_KEY = 'capy-pomo';
const P = Object.assign({mode: 'focus', focus: 25, short: 5, long: 15, goal: 8, auto: false, running: false, endAt: 0, left: 25 * 60, round: 0, label: '', startedAt: null, last: ''},
  (() => { try { return JSON.parse(read(POMO_KEY) || '{}') || {}; } catch (e) { return {}; } })());
const F = {today: 0, minutes: 0, week: [], loaded: false};
const pomoSave = () => store(POMO_KEY, JSON.stringify(P));
const modeMin = m => Math.max(1, Math.min(180, Number(P[m]) || ({focus: 25, short: 5, long: 15})[m]));
const pomoLeft = () => P.running ? Math.max(0, Math.round((P.endAt - Date.now()) / 1000)) : P.left;
const mmss = s => pad(Math.floor(s / 60)) + ':' + pad(s % 60);
function pomoPose() {
  const left = pomoLeft(), total = modeMin(P.mode) * 60;
  if (!P.running && P.last && left === total) return P.last;
  if (P.mode === 'short') return P.running ? 'short' : left < total ? 'pause' : 'short';
  if (P.mode === 'long') return P.running ? 'long' : left < total ? 'pause' : 'long';
  if (!P.running) return left < total ? 'pause' : F.today >= P.goal ? 'goal' : 'ready';
  const gone = total - left;
  return gone < 120 ? 'start' : left <= 300 ? 'deep' : 'focusing';
}
function pomoStart() { if (P.running) return; if (P.left <= 0) P.left = modeMin(P.mode) * 60; P.running = true; P.endAt = Date.now() + P.left * 1000; P.startedAt = P.startedAt || new Date().toISOString(); P.last = ''; pomoSave(); pomoPaint(); }
function pomoPause() { if (!P.running) return; P.left = pomoLeft(); P.running = false; pomoSave(); pomoPaint(); }
function pomoReset() { P.running = false; P.left = modeMin(P.mode) * 60; P.startedAt = null; P.last = ''; pomoSave(); pomoPaint(); }
function pomoMode(m) { P.mode = m; P.running = false; P.left = modeMin(m) * 60; P.startedAt = null; P.last = ''; pomoSave(); pomoPaint(); if (location.hash === '#/focus') renderFocus(); }
function chime() {
  try { const A = window.AudioContext || window.webkitAudioContext; const ctx = new A(); [0, .22, .44].forEach((t, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = [660, 880, 990][i]; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(.0001, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(.25, ctx.currentTime + t + .02); g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + t + .35); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + .4); }); } catch (e) {}
}
function pomoDone(skipped) {
  const was = P.mode, mins = modeMin(was);
  if (!skipped) chime();
  if (was === 'focus' && !skipped) {
    P.round += 1; F.today += 1; F.minutes += mins;
    sb.from('pomodoro_sessions').insert({minutes: mins, label: String(P.label || '').slice(0, 120), started_at: P.startedAt || new Date().toISOString()}).then(() => loadFocusStats());
    P.last = F.today >= P.goal ? 'goal' : P.round % 4 === 0 ? 'streak' : 'reward';
    toast(P.last === 'goal' ? 'Daily goal reached. You did it today!' : P.last === 'streak' ? 'Four in a row. Time for a long break!' : 'Focus session done. Here’s a carrot 🥕');
  } else if (!skipped) { toast('Break over. Ready to focus?'); P.last = ''; }
  else P.last = '';
  const next = was === 'focus' ? (P.round > 0 && P.round % 4 === 0 && !skipped ? 'long' : 'short') : 'focus';
  P.mode = next; P.left = modeMin(next) * 60; P.startedAt = null; P.running = false;
  pomoSave();
  if (P.auto && !skipped) pomoStart();
  if (location.hash === '#/focus') renderFocus(); else pomoPaint();
}
function pomoPaint() {
  const left = pomoLeft(), total = modeMin(P.mode) * 60, pose = pomoPose();
  document.querySelectorAll('[data-pomo-time]').forEach(el => { el.textContent = mmss(left); });
  document.querySelectorAll('[data-pomo-go]').forEach(el => { el.textContent = P.running ? 'Pause' : left < total ? 'Resume' : 'Start'; });
  document.querySelectorAll('[data-pomo-pose]').forEach(el => { if (el.dataset.pose !== pose) { el.dataset.pose = pose; el.src = 'capy/' + pose + '.webp'; } });
  document.querySelectorAll('[data-pomo-msg]').forEach(el => { el.textContent = CAPY_MSG[pose]; });
  const ring = $('#pomoRing'); if (ring) ring.style.setProperty('--p', String(1 - left / total));
  const chip = $('#pomoChip');
  if (chip) { const show = userOnly() && (P.running || left < total) && location.hash !== '#/focus'; chip.hidden = !show; if (show) chip.lastChild.textContent = (P.running ? '' : 'Paused · ') + mmss(left); }
  if (userOnly() && P.running) document.title = mmss(left) + ' · ' + (P.mode === 'focus' ? 'Focus' : 'Break');
}
setInterval(() => { if (P.running && pomoLeft() <= 0) pomoDone(false); else if (P.running || $('#pomoChip')) pomoPaint(); }, 1000);
async function loadFocusStats() {
  const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - 6);
  try {
    const rows = await api.q(sb.from('pomodoro_sessions').select('started_at,minutes').gte('started_at', since.toISOString()).order('started_at'));
    const days = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push({d: ymd(d), n: 0, m: 0}); }
    rows.forEach(r => { const k = ymd(new Date(r.started_at)), x = days.find(y => y.d === k); if (x) { x.n++; x.m += r.minutes; } });
    F.week = days; F.today = days[6].n; F.minutes = days[6].m; F.loaded = true;
  } catch (e) { F.loaded = true; }
  if (location.hash === '#/focus') paintFocusStats();
  const h = $('#homeFocusN'); if (h) h.textContent = F.today + ' of ' + P.goal;
}

function renderFocus() {
  if (!userOnly()) { denied(); return; }
  if (!has('focus')) { shell('focus', 'Focus timer', '', '', featureOff('Focus timer')); return; }
  if (S.preview) { shell('focus', 'Focus timer', '', '', previewNote('Focus timer')); return; }
  const tab = (m, l) => '<button data-pomo-mode="' + m + '" aria-pressed="' + (P.mode === m) + '">' + l + '</button>';
  const pose = pomoPose();
  shell('focus', 'Focus timer', 'Work in focused sprints with short breaks in between', '',
    '<div class="focusgrid"><section class="card timer"><div class="seg" role="group" aria-label="Timer mode">' + tab('focus', 'Focus') + tab('short', 'Short break') + tab('long', 'Long break') + '</div>'
    + '<div class="ring" id="pomoRing" style="--p:' + (1 - pomoLeft() / (modeMin(P.mode) * 60)) + '"><div class="ring-in"><img class="capy pose" data-pomo-pose data-pose="' + pose + '" src="capy/' + pose + '.webp" alt="">'
    + '<div class="tbig" data-pomo-time aria-live="off">' + mmss(pomoLeft()) + '</div><div class="tmsg" data-pomo-msg>' + CAPY_MSG[pose] + '</div></div></div>'
    + '<div class="field" style="width:min(420px,100%)"><label for="pomoLabel">What are you working on?</label><input id="pomoLabel" maxlength="120" value="' + esc(P.label) + '" placeholder="e.g. NJ Furniture captions, week 2"></div>'
    + '<div class="row-wrap" style="justify-content:center"><button class="btn primary lg" data-pomo-go>Start</button><button class="btn" data-pomo-reset>Reset</button><button class="btn" data-pomo-skip>Skip</button></div>'
    + '<div class="dots" aria-label="Round ' + ((P.round % 4) + 1) + ' of 4">' + [0, 1, 2, 3].map(i => '<i class="' + (i < P.round % 4 ? 'on' : '') + '"></i>').join('') + '<span class="hint">Long break after 4 focus sessions</span></div></section>'
    + '<div class="col"><section class="card"><h2>Today</h2><div class="kpis two"><div class="kpi"><div class="k">Focus sessions</div><div class="v" id="fsN">' + F.today + '</div><div class="n">Goal: ' + P.goal + ' a day</div></div><div class="kpi"><div class="k">Minutes focused</div><div class="v" id="fsM">' + F.minutes + '</div><div class="n">Today</div></div></div>'
    + '<div class="goalbar"><i id="fsG" style="width:' + Math.min(100, Math.round(F.today / P.goal * 100)) + '%"></i></div><h3>Last 7 days</h3><div class="weekbars" id="fsW"></div></section>'
    + '<form class="card" id="pomoSet"><h2>Settings</h2><div class="grid3"><div class="field"><label for="ps-f">Focus (min)</label><input id="ps-f" type="number" min="1" max="180" value="' + modeMin('focus') + '"></div><div class="field"><label for="ps-s">Short break</label><input id="ps-s" type="number" min="1" max="60" value="' + modeMin('short') + '"></div><div class="field"><label for="ps-l">Long break</label><input id="ps-l" type="number" min="1" max="90" value="' + modeMin('long') + '"></div></div>'
    + '<div class="grid2"><div class="field"><label for="ps-g">Daily goal (sessions)</label><input id="ps-g" type="number" min="1" max="24" value="' + P.goal + '"></div><label class="switch go"><input type="checkbox" id="ps-a"' + (P.auto ? ' checked' : '') + '><span class="track"></span><span><b>Auto-start next</b><small>Breaks and focus roll on by themselves</small></span></label></div>'
    + '<div class="row-end"><button class="btn" type="submit">Save settings</button></div></form></div></div>');
  pomoPaint(); paintFocusStats();
  $('#pomoLabel').addEventListener('input', e => { P.label = e.target.value; pomoSave(); });
  $('#pomoSet').addEventListener('submit', e => {
    e.preventDefault();
    const n = (id, lo, hi, d) => Math.max(lo, Math.min(hi, Math.round(Number($(id).value) || d)));
    P.focus = n('#ps-f', 1, 180, 25); P.short = n('#ps-s', 1, 60, 5); P.long = n('#ps-l', 1, 90, 15); P.goal = n('#ps-g', 1, 24, 8); P.auto = $('#ps-a').checked;
    if (!P.running) P.left = modeMin(P.mode) * 60;
    pomoSave(); toast('Timer settings saved.'); renderFocus();
  });
  if (!F.loaded) loadFocusStats();
}
function paintFocusStats() {
  const w = $('#fsW'); if (!w) return;
  $('#fsN').textContent = F.today; $('#fsM').textContent = F.minutes; $('#fsG').style.width = Math.min(100, Math.round(F.today / P.goal * 100)) + '%';
  const max = Math.max(P.goal, ...F.week.map(x => x.n), 1);
  w.innerHTML = F.week.map(x => '<div class="wb"><span class="wv">' + x.n + '</span><span class="wbar"><i style="height:' + Math.round(x.n / max * 100) + '%"></i></span><span class="wl">' + esc(parse(x.d).toLocaleDateString('en-US', {weekday: 'short'})) + '</span></div>').join('');
}

// ---------------------------------------------------------------- day planner
const PL = {items: [], loaded: false, month: ymd(new Date()).slice(0, 7), sel: ymd(new Date())};
async function loadPlanner() {
  try { PL.items = await api.q(sb.from('planner_items').select('*').order('date').order('time')); } catch (e) { PL.items = []; toast(errMsg(e)); }
  PL.loaded = true;
}
const byTime = (a, b) => (a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : 0;
const itemsOn = d => PL.items.filter(i => i.date === d).sort(byTime);
function planItem(i, compact) {
  return '<div class="pitem c-' + esc(i.color) + (i.done ? ' done' : '') + '"><label class="pchk"><input type="checkbox" data-pl-done="' + esc(i.id) + '"' + (i.done ? ' checked' : '') + ' aria-label="Mark ' + esc(i.title) + ' done"></label>'
    + '<button class="pbody" data-pl-edit="' + esc(i.id) + '"><span class="ptime">' + esc(i.time || 'Any time') + '</span><span class="ptitle">' + esc(i.title) + '</span>' + (!compact && i.notes ? '<span class="pnote">' + esc(i.notes) + '</span>' : '') + '</button></div>';
}
async function renderPlanner() {
  if (!userOnly()) { denied(); return; }
  if (!has('planner')) { shell('planner', 'Planner', '', '', featureOff('Planner')); return; }
  if (S.preview) { shell('planner', 'Planner', '', '', previewNote('Planner')); return; }
  if (!PL.loaded) { shell('planner', 'Planner', '', '', '<p class="hint">Loading…</p>'); await loadPlanner(); if (location.hash !== '#/planner') return; }
  const [y, m] = PL.month.split('-').map(Number), first = new Date(y, m - 1, 1), off = (first.getDay() + 6) % 7, weeks = Math.ceil((off + new Date(y, m, 0).getDate()) / 7), today = ymd(new Date());
  let cells = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => '<div class="dow">' + d + '</div>').join('');
  for (let k = 0; k < weeks * 7; k++) {
    const d = new Date(y, m - 1, 1 - off + k), ds = ymd(d), list = itemsOn(ds);
    cells += '<button class="pday' + (d.getMonth() === m - 1 ? '' : ' out') + (ds === today ? ' today' : '') + (ds === PL.sel ? ' sel' : '') + '" data-pl-day="' + ds + '" aria-label="' + esc(nice(ds)) + ', ' + list.length + ' plans"><span class="dn">' + d.getDate() + '</span>'
      + list.slice(0, 3).map(i => '<span class="pdot c-' + esc(i.color) + (i.done ? ' done' : '') + '">' + esc(i.title) + '</span>').join('') + (list.length > 3 ? '<span class="more">+' + (list.length - 3) + ' more</span>' : '') + '</button>';
  }
  const sel = itemsOn(PL.sel), open = sel.filter(i => !i.done).length;
  shell('planner', 'Planner', 'Plan your days, then tick things off', '<button class="btn" data-pl-today>Today</button>',
    '<div class="plangrid"><section><div class="monthbar"><button class="iconbtn" data-pl-month="-1" aria-label="Previous month">‹</button><h2>' + first.toLocaleDateString('en-US', {month: 'long', year: 'numeric'}) + '</h2><button class="iconbtn" data-pl-month="1" aria-label="Next month">›</button></div>'
    + '<div class="cal-scroll"><div class="cal pcal">' + cells + '</div></div></section>'
    + '<aside class="card dayside"><div class="dayhead">' + capy(sel.length && !open ? 'cheer' : sel.length ? 'thinking' : 'surprised', 'mini') + '<div><h2>' + esc(nice(PL.sel, {weekday: 'long', month: 'long', day: 'numeric'})) + '</h2><p class="hint">' + (sel.length ? (open ? open + ' to do · ' + (sel.length - open) + ' done' : 'All done. Nice!') : 'Nothing planned yet.') + '</p></div></div>'
    + '<div class="plist">' + sel.map(i => planItem(i)).join('') + '</div>'
    + '<form id="plAdd" class="padd"><div class="field"><label for="pl-title">Add to this day</label><input id="pl-title" maxlength="160" required placeholder="e.g. Send NJ Furniture captions for approval"></div>'
    + '<div class="grid2"><div class="field"><label for="pl-time">Time <span>Optional</span></label><input id="pl-time" type="time"></div><div class="field"><label for="pl-color">Color</label><select id="pl-color">' + COLORS.map(c => '<option value="' + c + '">' + COLOR_LABEL[c] + '</option>').join('') + '</select></div></div>'
    + '<div class="row-end"><button class="btn primary" type="submit">Add plan</button></div></form></aside></div>');
  $('#plAdd').addEventListener('submit', async e => {
    e.preventDefault(); const t = $('#pl-title').value.trim(); if (!t) return;
    try { const r = await api.q(sb.from('planner_items').insert({date: PL.sel, time: $('#pl-time').value || '', title: t, color: $('#pl-color').value}).select().single()); PL.items.push(r); renderPlanner(); setTimeout(() => { const f = $('#pl-title'); if (f) f.focus(); }, 0); }
    catch (err) { toast(errMsg(err)); }
  });
}
async function togglePlan(id, done) {
  const i = PL.items.find(x => x.id === id); if (!i) return; i.done = done;
  try { await api.q(sb.from('planner_items').update({done}).eq('id', id)); } catch (e) { i.done = !done; toast(errMsg(e)); }
  if (location.hash === '#/planner') renderPlanner(); else if (location.hash === '#/' || location.hash === '') renderUserHome();
}
function editPlan(id) {
  const i = PL.items.find(x => x.id === id); if (!i) return;
  modal('<form id="peForm"><h2>Edit plan</h2><div class="field"><label for="pe-t">Title</label><input id="pe-t" maxlength="160" required value="' + esc(i.title) + '"></div>'
    + '<div class="grid3"><div class="field"><label for="pe-d">Date</label><input id="pe-d" type="date" required value="' + esc(i.date) + '"></div><div class="field"><label for="pe-h">Time</label><input id="pe-h" type="time" value="' + esc(i.time) + '"></div><div class="field"><label for="pe-c">Color</label><select id="pe-c">' + COLORS.map(c => '<option value="' + c + '"' + (c === i.color ? ' selected' : '') + '>' + COLOR_LABEL[c] + '</option>').join('') + '</select></div></div>'
    + '<div class="field"><label for="pe-n">Notes</label><textarea id="pe-n" rows="3" maxlength="2000">' + esc(i.notes) + '</textarea></div>'
    + '<div class="row-end"><button type="button" class="btn danger" id="peDel">Delete</button><span style="flex:1"></span><button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>');
  $('#peForm').addEventListener('submit', async e => {
    e.preventDefault();
    const row = {title: $('#pe-t').value.trim(), date: $('#pe-d').value, time: $('#pe-h').value || '', color: $('#pe-c').value, notes: $('#pe-n').value};
    try { Object.assign(i, await api.q(sb.from('planner_items').update(row).eq('id', id).select().single())); closeModal(); PL.sel = i.date; PL.month = i.date.slice(0, 7); location.hash === '#/planner' ? renderPlanner() : renderUserHome(); } catch (err) { toast(errMsg(err)); }
  });
  $('#peDel').addEventListener('click', async () => {
    try { await api.q(sb.from('planner_items').delete().eq('id', id)); PL.items = PL.items.filter(x => x.id !== id); closeModal(); location.hash === '#/planner' ? renderPlanner() : renderUserHome(); } catch (err) { toast(errMsg(err)); }
  });
}

// ---------------------------------------------------------------- SOP library
const SOP = {folders: [], links: [], loaded: false, sel: null, q: ''};
async function loadSops() {
  try {
    const [f, l] = await Promise.all([api.q(sb.from('sop_folders').select('*').order('name')), api.q(sb.from('sop_links').select('*').order('name'))]);
    SOP.folders = f; SOP.links = l;
  } catch (e) { toast(errMsg(e)); }
  SOP.loaded = true;
  if (!SOP.sel || !SOP.folders.some(x => x.id === SOP.sel)) SOP.sel = SOP.folders[0] ? SOP.folders[0].id : null;
}
const openBtn = (url, label, cls) => safeURL(url) ? '<a class="btn ' + (cls || '') + '" href="' + esc(safeURL(url)) + '" target="_blank" rel="noopener noreferrer">' + (label || 'Open') + ' ↗</a>' : '';
function linkRow(l, showFolder) {
  const f = SOP.folders.find(x => x.id === l.folder_id);
  return '<div class="sop"><span class="favi">' + esc((hostOf(l.url)[0] || '•').toUpperCase()) + '</span><div class="sop-t"><b>' + esc(l.name) + '</b><span class="hint">' + esc(hostOf(l.url)) + (showFolder && f ? ' · ' + esc(f.name) : '') + '</span></div>'
    + '<div class="row-wrap">' + openBtn(l.url, 'Open', 'primary sm') + '<button class="btn sm" data-sop-copy="' + esc(l.id) + '">Copy link</button><button class="btn sm" data-sop-edit="' + esc(l.id) + '">Edit</button></div></div>';
}
async function renderSops() {
  if (!userOnly()) { denied(); return; }
  if (!has('sops')) { shell('sops', 'SOP library', '', '', featureOff('SOP library')); return; }
  if (S.preview) { shell('sops', 'SOP library', '', '', previewNote('SOP library')); return; }
  if (!SOP.loaded) { shell('sops', 'SOP library', '', '', '<p class="hint">Loading…</p>'); await loadSops(); if (location.hash !== '#/sops') return; }
  const q = SOP.q.trim().toLowerCase(), f = SOP.folders.find(x => x.id === SOP.sel);
  const hits = q ? SOP.links.filter(l => (l.name + ' ' + l.url).toLowerCase().includes(q)) : [];
  const inFolder = f ? SOP.links.filter(l => l.folder_id === f.id) : [];
  const right = q ? '<section class="card"><h2>Results for “' + esc(SOP.q) + '” <span class="cnt">' + hits.length + '</span></h2>' + (hits.length ? hits.map(l => linkRow(l, true)).join('') : '<div class="empty-c">' + capy('thinking', 'mini') + '<p>No SOPs match that search.</p></div>') + '</section>'
    : !f ? '<section class="card"><div class="empty-c">' + capy('love', 'mid') + '<h2>Keep every SOP in one place</h2><p class="hint">Make a folder for each area of your work, like Onboarding, Content or Finance. Save each SOP’s name and link inside it, plus the link to your own folder in Google Drive or Notion.</p><button class="btn primary" data-sop-newfolder>+ New folder</button></div></section>'
    : '<section class="card"><div class="fhead c-' + esc(f.color) + '"><span class="fic"></span><div class="sop-t"><h2>' + esc(f.name) + '</h2><span class="hint">' + inFolder.length + ' SOP' + (inFolder.length === 1 ? '' : 's') + (f.link_url ? ' · ' + esc(hostOf(f.link_url)) : '') + '</span></div><div class="row-wrap">' + openBtn(f.link_url, 'Open folder', 'primary') + '<button class="btn" data-sop-editfolder="' + esc(f.id) + '">Edit folder</button></div></div>'
      + (inFolder.length ? inFolder.map(l => linkRow(l)).join('') : '<div class="empty-c">' + capy('thinking', 'mini') + '<p>No SOPs in this folder yet. Add the first one below.</p></div>')
      + '<form id="sopAdd" class="sop-add"><div class="field"><label for="sl-name">SOP name</label><input id="sl-name" maxlength="120" required placeholder="e.g. Client onboarding checklist"></div><div class="field"><label for="sl-url">Link</label><input id="sl-url" type="url" maxlength="1000" required placeholder="https://docs.google.com/…"></div><button class="btn primary" type="submit">Save SOP</button></form></section>';
  shell('sops', 'SOP library', 'Your standard operating procedures, sorted into folders', '<button class="btn primary" data-sop-newfolder>+ New folder</button>',
    '<input id="sopQ" class="search" type="search" placeholder="Search all SOPs by name or link" value="' + esc(SOP.q) + '" aria-label="Search SOPs">'
    + '<div class="sopgrid"><nav class="card folders" aria-label="Folders"><h2>Folders <span class="cnt">' + SOP.folders.length + '</span></h2>'
    + (SOP.folders.length ? SOP.folders.map(x => '<button class="folder c-' + esc(x.color) + '" data-sop-folder="' + esc(x.id) + '"' + (x.id === SOP.sel && !q ? ' aria-current="true"' : '') + '><span class="fic"></span><span class="fn">' + esc(x.name) + '</span><span class="cnt">' + SOP.links.filter(l => l.folder_id === x.id).length + '</span></button>').join('') : '<p class="hint">No folders yet.</p>')
    + '</nav><div>' + right + '</div></div>');
  $('#sopQ').addEventListener('input', e => { SOP.q = e.target.value; const pos = e.target.selectionStart; renderSops().then(() => { const s = $('#sopQ'); if (s) { s.focus(); s.setSelectionRange(pos, pos); } }); });
  const add = $('#sopAdd'); if (add) add.addEventListener('submit', async e => {
    e.preventDefault(); const url = $('#sl-url').value.trim();
    if (!safeURL(url)) { toast('Links must start with https:// or http://'); return; }
    try { const r = await api.q(sb.from('sop_links').insert({folder_id: SOP.sel, name: $('#sl-name').value.trim(), url}).select().single()); SOP.links.push(r); SOP.links.sort((a, b) => a.name.localeCompare(b.name)); toast('SOP saved.'); renderSops(); }
    catch (err) { toast(errMsg(err)); }
  });
}
function folderForm(f) {
  modal('<form id="sfForm"><h2>' + (f ? 'Edit folder' : 'New folder') + '</h2><div class="field"><label for="sf-name">Folder name</label><input id="sf-name" maxlength="80" required value="' + esc(f ? f.name : '') + '" placeholder="e.g. Client onboarding"></div>'
    + '<div class="field"><label for="sf-link">Link to your own folder <span>Optional: Google Drive, Notion, Dropbox…</span></label><input id="sf-link" type="url" maxlength="1000" value="' + esc(f ? f.link_url : '') + '" placeholder="https://drive.google.com/drive/folders/…"></div>'
    + '<div class="field"><span class="flabel">Color</span><div class="swatches">' + COLORS.map(c => '<label class="sw c-' + c + '"><input type="radio" name="sf-color" value="' + c + '"' + ((f ? f.color : 'capy') === c ? ' checked' : '') + '><span>' + COLOR_LABEL[c] + '</span></label>').join('') + '</div></div>'
    + '<div class="row-end">' + (f ? '<button type="button" class="btn danger" id="sfDel">Delete folder</button><span style="flex:1"></span>' : '') + '<button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">' + (f ? 'Save' : 'Create folder') + '</button></div></form>');
  $('#sf-name').focus();
  $('#sfForm').addEventListener('submit', async e => {
    e.preventDefault(); const link = $('#sf-link').value.trim();
    if (link && !safeURL(link)) { toast('Links must start with https:// or http://'); return; }
    const row = {name: $('#sf-name').value.trim(), link_url: link, color: (document.querySelector('input[name=sf-color]:checked') || {}).value || 'capy'};
    try {
      if (f) Object.assign(f, await api.q(sb.from('sop_folders').update(row).eq('id', f.id).select().single()));
      else { const r = await api.q(sb.from('sop_folders').insert(row).select().single()); SOP.folders.push(r); SOP.sel = r.id; }
      SOP.folders.sort((a, b) => a.name.localeCompare(b.name)); closeModal(); SOP.q = ''; renderSops();
    } catch (err) { toast(errMsg(err)); }
  });
  const del = $('#sfDel'); if (del) del.addEventListener('click', () => {
    const n = SOP.links.filter(l => l.folder_id === f.id).length;
    confirmBox('Delete “' + f.name + '”?', n ? 'This also deletes the ' + n + ' SOP link' + (n === 1 ? '' : 's') + ' saved in it. Your actual documents aren’t touched.' : 'The folder is empty.', 'Delete folder', async () => {
      await api.q(sb.from('sop_folders').delete().eq('id', f.id)); SOP.folders = SOP.folders.filter(x => x.id !== f.id); SOP.links = SOP.links.filter(l => l.folder_id !== f.id); SOP.sel = null; await loadSops(); renderSops();
    });
  });
}
function linkForm(l) {
  modal('<form id="seForm"><h2>Edit SOP</h2><div class="field"><label for="se-n">Name</label><input id="se-n" maxlength="120" required value="' + esc(l.name) + '"></div><div class="field"><label for="se-u">Link</label><input id="se-u" type="url" maxlength="1000" required value="' + esc(l.url) + '"></div>'
    + '<div class="field"><label for="se-f">Folder</label><select id="se-f">' + SOP.folders.map(f => '<option value="' + esc(f.id) + '"' + (f.id === l.folder_id ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('') + '</select></div>'
    + '<div class="row-end"><button type="button" class="btn danger" id="seDel">Delete</button><span style="flex:1"></span><button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>');
  $('#seForm').addEventListener('submit', async e => {
    e.preventDefault(); const url = $('#se-u').value.trim(); if (!safeURL(url)) { toast('Links must start with https:// or http://'); return; }
    try { Object.assign(l, await api.q(sb.from('sop_links').update({name: $('#se-n').value.trim(), url, folder_id: $('#se-f').value}).eq('id', l.id).select().single())); closeModal(); renderSops(); } catch (err) { toast(errMsg(err)); }
  });
  $('#seDel').addEventListener('click', async () => { try { await api.q(sb.from('sop_links').delete().eq('id', l.id)); SOP.links = SOP.links.filter(x => x.id !== l.id); closeModal(); renderSops(); } catch (err) { toast(errMsg(err)); } });
}

// ---------------------------------------------------------------- user dashboard
async function renderUserHome() {
  shell('home', 'Dashboard', '', '', '<p class="hint">Loading…</p>');
  const own = !S.preview, P1 = own && has('planner'), F1 = own && has('focus'), S1 = own && has('sops');
  await Promise.all([P1 && !PL.loaded ? loadPlanner() : null, S1 && !SOP.loaded ? loadSops() : null, loadStats(), F1 && !F.loaded ? loadFocusStats() : null]);
  if (!(location.hash === '#/' || location.hash === '')) return;
  const today = ymd(new Date()), plans = P1 ? itemsOn(today) : [], open = plans.filter(i => !i.done).length, h = new Date().getHours();
  const who = S.as ? S.as.name : S.name;
  const hi = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const face = F1 && F.today >= P.goal ? 'proud' : plans.length && !open ? 'cheer' : F1 && F.today ? 'excited' : 'happy';
  const line = !own ? 'This is the dashboard ' + who + ' sees. Their private planner, timer and SOPs aren’t shown.' : F1 && F.today >= P.goal ? 'You hit your focus goal today. Proud of you!' : plans.length ? (open ? open + ' thing' + (open === 1 ? '' : 's') + ' on your plate today. One at a time.' : 'Everything on today’s plan is done.') : P1 ? 'Nothing planned yet. Add a few things for today.' : 'Here’s what’s happening with your clients.';
  const cals = S.stats || [];
  const pend = cals.reduce((a, c) => a + (c.posts - c.approved), 0);
  const priv = t => '<p class="hint">' + esc(who) + '’s ' + t + ' is private.</p>';
  shell('home', 'Dashboard', nice(today, {weekday: 'long', month: 'long', day: 'numeric'}), '',
    '<section class="hero">' + capy(face, 'heroimg') + '<div><h2>' + hi + ', ' + esc(who) + '</h2><p>' + esc(line) + '</p><div class="row-wrap">' + (has('focus') ? '<a class="btn primary" href="#/focus">Start focusing</a>' : '') + (has('planner') ? '<a class="btn" href="#/planner">Open planner</a>' : '') + (has('community') ? '<a class="btn" href="#/community">Community</a>' : '') + '</div></div></section>'
    + '<div id="corkSlot"></div><div class="homegrid">'
    + (has('planner') ? '<section class="card"><div class="ch"><h2>Today’s plan</h2><a href="#/planner" class="linkbtn">Planner</a></div>' + (own ? '<div class="plist">' + (plans.length ? plans.map(i => planItem(i, true)).join('') : '<p class="hint">No plans for today.</p>') + '</div>'
      + '<form id="hqAdd" class="qadd"><input id="hq-t" maxlength="160" placeholder="Add something for today" aria-label="Add a plan for today"><button class="btn primary" type="submit">Add</button></form>' : priv('planner')) + '</section>' : '')
    + (has('focus') ? '<section class="card focusmini"><div class="ch"><h2>Focus timer</h2><a href="#/focus" class="linkbtn">Open</a></div>' + (own ? '<div class="fm">' + '<img class="capy fmimg" data-pomo-pose data-pose="' + pomoPose() + '" src="capy/' + pomoPose() + '.webp" alt=""><div><div class="tmid" data-pomo-time>' + mmss(pomoLeft()) + '</div><div class="hint" data-pomo-msg>' + CAPY_MSG[pomoPose()] + '</div></div></div>'
      + '<div class="row-wrap"><button class="btn primary" data-pomo-go>Start</button><button class="btn" data-pomo-reset>Reset</button><span class="hint">Today: <b id="homeFocusN">' + F.today + ' of ' + P.goal + '</b></span></div>' : priv('focus history')) + '</section>' : '')
    + (has('sops') ? '<section class="card"><div class="ch"><h2>SOP shortcuts</h2><a href="#/sops" class="linkbtn">Library</a></div>' + (!own ? priv('SOP library') : SOP.folders.length ? '<div class="qfolders">' + SOP.folders.slice(0, 6).map(f => '<div class="qf c-' + esc(f.color) + '"><span class="fic"></span><a href="#/sops" data-sop-goto="' + esc(f.id) + '">' + esc(f.name) + '</a>' + openBtn(f.link_url, 'Open', 'sm') + '</div>').join('') + '</div>' : '<p class="hint">Save your SOP links in folders so they’re one click away. <a href="#/sops">Set up your library</a></p>') + '</section>' : '')
    + '<section class="card"><div class="ch"><h2>Content planner</h2><a href="#/calendars" class="linkbtn">All calendars</a></div><p class="hint">' + cals.length + ' of ' + CLIENT_CAP + ' client calendars · ' + pend + ' post' + (pend === 1 ? '' : 's') + ' waiting on clients</p>'
    + (cals.length ? '<div class="qcals">' + cals.slice(0, 5).map(c => '<a class="qc" href="#/c/' + esc(c.id) + '">' + logoHTML(c) + '<span><b>' + esc(c.name) + '</b><span class="hint">' + c.approved + ' of ' + c.posts + ' approved</span></span></a>').join('') + '</div>' : '') + '</section>'
    + '</div>');
  pomoPaint(); EXT.home.forEach(f => f());
  if ($('#hqAdd')) $('#hqAdd').addEventListener('submit', async e => {
    e.preventDefault(); const t = $('#hq-t').value.trim(); if (!t) return;
    try { const r = await api.q(sb.from('planner_items').insert({date: today, title: t}).select().single()); PL.items.push(r); renderUserHome(); } catch (err) { toast(errMsg(err)); }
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
  if ((m = h.match(/^#\/login\/([0-9a-f-]{36})$/i))) { signInWithLink(m[1], {user: S.user}); return; }
  if ((m = h.match(/^#\/join\/([0-9a-f-]{36})/i))) return renderJoin(m[1]);
  if ((m = h.match(/^#\/invite\/([0-9a-f-]{36})/i))) return renderInvite(m[1]);
  if (h === '#/super') return renderSuper();
  if (S.role === 'superadmin' && /^#\/(calendars|users|c\/|community)/.test(h)) return superElsewhere();
  if ((m = h.match(/^#\/c\/([0-9a-f-]{36})(?:\/(list|approvals|settings))?/i))) return openCalendar(m[1], m[2]);
  if (S.wsChan) { sb.removeChannel(S.wsChan); S.wsChan = null; }
  S.ws = null; S.open = null; const dw = $('#drawerWrap'); if (dw) dw.remove();
  if (h === '#/admins') return renderAdmins();
  if (h === '#/users') return renderUsers();
  if (h === '#/announcements') return renderAnnouncements();
  if (h === '#/calendars') return renderHome('cals');
  for (const [re, fn] of EXT.routes) { const m = h.match(re); if (m) return fn(m); }
  if (h === '#/planner') return renderPlanner();
  if (h === '#/focus') return renderFocus();
  if (h === '#/sops') return renderSops();
  if (S.role === 'user') return renderUserHome();
  if (S.role === 'superadmin') return renderCommand();
  return renderHome();
}
document.addEventListener('click', e => {
  const t = e.target.closest('button, img[data-lb]'); if (!t) return;
  const d = t.dataset;
  if (t.id === 'menuBtn') { $('#side').classList.add('open'); $('#sideScrim').hidden = false; return; }
  if (t.id === 'sideScrim') return;
  if ('pomoGo' in d) { P.running ? pomoPause() : pomoStart(); return; }
  if ('pomoReset' in d) { pomoReset(); return; }
  if ('pomoSkip' in d) { pomoDone(true); return; }
  if (d.pomoMode) { pomoMode(d.pomoMode); return; }
  if (d.plDay) { PL.sel = d.plDay; if (d.plDay.slice(0, 7) !== PL.month) PL.month = d.plDay.slice(0, 7); renderPlanner(); return; }
  if (d.plMonth) { const [y, mo] = PL.month.split('-').map(Number); PL.month = ymd(new Date(y, mo - 1 + Number(d.plMonth), 1)).slice(0, 7); renderPlanner(); return; }
  if ('plToday' in d) { PL.sel = ymd(new Date()); PL.month = PL.sel.slice(0, 7); renderPlanner(); return; }
  if (d.plEdit) { editPlan(d.plEdit); return; }
  if ('sopNewfolder' in d) { folderForm(null); return; }
  if (d.sopFolder) { SOP.sel = d.sopFolder; SOP.q = ''; renderSops(); return; }
  if (d.sopEditfolder) { folderForm(SOP.folders.find(f => f.id === d.sopEditfolder)); return; }
  if (d.sopEdit) { const l = SOP.links.find(x => x.id === d.sopEdit); if (l) linkForm(l); return; }
  if (d.sopCopy) { const l = SOP.links.find(x => x.id === d.sopCopy); if (!l) return; try { navigator.clipboard.writeText(l.url).then(() => toast('Link copied.'), () => toast('Copying is blocked here.')); } catch (er) { toast('Copying is blocked here.'); } return; }
  if ('tkOff' in d) { const el = $('#ticker'); try { sessionStorage.setItem('cc-tk-off', el.dataset.sig || ''); } catch (er) {} renderTicker(); return; }
  if ('share' in d) { const s = $('#side'); if (s) s.classList.remove('open'); openShare(); }
  else if ('newcal' in d) openNewCal();
  else if ('mclose' in d) closeModal();
  else if (d.copy) { const el = $(d.copy); if (!el) return; let pr; try { pr = navigator.clipboard.writeText(el.value); } catch (er) { pr = Promise.reject(er); } pr.then(() => toast('Copied.'), () => { el.focus(); el.select(); toast('Copying is blocked here. The text is selected so you can copy it.'); }); }
  else if (d.revoke) confirmBox('Cancel this invite?', 'The link will stop working.', 'Cancel invite', async () => { await api.rpc('revoke_invite', {t: d.revoke}); toast('Invite cancelled.'); location.hash === '#/admins' ? renderAdmins() : renderUsers(); });
  else if (d.delCal) confirmDeleteCal(d.delCal, d.name, d.posts);
  else if (d.rmAdmin) confirmBox('Remove ' + d.name + ' as admin?', esc(d.name) + ' will lose admin access right away. They keep any calendars they created.', 'Remove admin', async () => { await api.rpc('remove_admin', {uid: d.rmAdmin}); toast('Admin removed.'); renderAdmins(); });
  else if (d.rmUser) confirmBox('Remove ' + d.name + '?', esc(d.name) + ' will lose access to all their calendars right away. Their posts and comments stay.', 'Remove user', async () => { await api.rpc('remove_user', {uid: d.rmUser}); toast('User removed.'); renderUsers(); });
  else if (d.editUser) editUser(d.editUser);
  else if (d.rmMember) confirmBox('Remove ' + d.name + ' from this calendar?', 'They won’t be able to open it anymore.', 'Remove', async () => { await api.q(sb.from('members').delete().eq('workspace_id', S.ws.id).eq('user_id', d.rmMember)); await loadWsData(); renderSettings(); });
  else if (d.dismiss) { const x = dismissed(); x.push(d.dismiss); store('cc-dismissed', JSON.stringify(x.slice(-300))); renderTicker(); refreshSideBadges(); }
  else if (d.annDel) confirmBox('Delete this announcement?', 'It disappears for everyone.', 'Delete', async () => { await api.q(sb.from('announcements').delete().eq('id', d.annDel)); await loadAnns(); });
  else if ('viewasOff' in d) { endViewAs(); toast('Back to your own view.'); location.hash = '#/'; route(); }
  else if (d.viewasPerson) viewAsPerson(d.viewasPerson);
  else if (d.features) editFeatures(d.features);
  else if (d.login) showLoginLink(d.login, d.name || '');
  else if ('mylink' in d) showLoginLink(S.user.id, S.name);
  else if (d.limit) editLimit(d.limit, d.name, d.max);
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
document.addEventListener('click', e => {
  if (e.target.id === 'sideScrim') { $('#side').classList.remove('open'); e.target.hidden = true; }
  const g = e.target.closest && e.target.closest('a[data-sop-goto]'); if (g) { SOP.sel = g.dataset.sopGoto; SOP.q = ''; }
});
document.addEventListener('change', e => {
  if (e.target.id === 'viewAs') {
    const v = e.target.value;
    if (v === 'pick') { e.target.value = S.as ? 'person' : (read('cc-viewas') || ''); openPersonPicker(); return; }
    if (v === 'person') return;
    endViewAs(); if (S.realRole === 'superadmin' && (v === 'admin' || v === 'user')) { store('cc-viewas', v); applyViewAs(); }
    toast(v ? 'Now viewing as any ' + ROLE_LABEL[v].toLowerCase() + '.' : 'Back to your own view.'); location.hash = '#/'; route();
  }
  else if (e.target.dataset.plDone) togglePlan(e.target.dataset.plDone, e.target.checked);
  else if (e.target.dataset.annActive) { const on = e.target.checked; api.q(sb.from('announcements').update({active: on}).eq('id', e.target.dataset.annActive)).then(loadAnns, err => { toast(errMsg(err)); loadAnns(); }); }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if ($('#lb')) $('#lb').remove(); else if ($('#modal')) closeModal(); else if ($('#drawerWrap')) closeDrawer();
  else if ($('#side') && $('#side').classList.contains('open')) { $('#side').classList.remove('open'); $('#sideScrim').hidden = true; }
});
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && S.open) { e.preventDefault(); savePost(); } });

// ---------------------------------------------------------------- extension points (community.js)
const EXT = {routes: [], home: []};
window.CapyHQ = {
  S, api, get sb() { return sb; }, $, esc, ico, IC, capy, shell, modal, closeModal, confirmBox, toast, errMsg, denied, nice, fmtWhen, ago, uuid,
  safeURL, hostOf, initials, has, isTeam, isAdminUp, userOnly, featureOff, previewNote, refreshAccess, route, routes: EXT.routes, home: EXT.home, CFG
};
window.addEventListener('DOMContentLoaded', boot);
})();
