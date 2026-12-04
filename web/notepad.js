/* Notepad: private pages with capybara themes and three sizes. Flip, remove and pin pages
   to the dashboard cork board (up to 6). Every page is private to its owner (row-level security). */
(() => {
'use strict';
const H = window.CapyHQ; if (!H) return;
const {S, api, $, esc, ico, IC, capy, shell, confirmBox, toast, errMsg} = H;
const sb = () => H.sb;

Object.assign(IC, {
  note: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 2.5v3M15 2.5v3M8.5 10h7M8.5 13.5h7M8.5 17h4"/>',
  pinup: '<path d="M9 3.5h6l-1 5 3 3H7l3-3-1-5Z"/><path d="M12 11.5V20"/>',
  flipL: '<path d="m14.5 6-6 6 6 6"/>',
  flipR: '<path d="m9.5 6 6 6-6 6"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>'
});

// Art slices are in the source images' pixels: [top, right, bottom, left]; pad is the writing area.
const THEMES = {
  cozy:  {label: 'Cozy café',      w: 598, h: 586, slice: [215, 323, 126, 270], pad: [212, 34, 74, 34], line: '#EAD3B8'},
  trail: {label: 'Trail explorer', w: 602, h: 583, slice: [225, 294, 113, 303], pad: [222, 34, 92, 34], line: '#D8E2C2'},
  study: {label: 'Study desk',     w: 597, h: 560, slice: [205, 387, 60, 205],  pad: [200, 36, 48, 36], line: '#D9DEE6'},
  nap:   {label: 'Nap time',       w: 599, h: 558, slice: [185, 564, 130, 30],  pad: [182, 36, 52, 36], line: '#EAD6BD'}
};
const SIZES = {s: {label: 'Small', w: 340, hf: 1, board: 200}, m: {label: 'Medium', w: 470, hf: 1.14, board: 236}, l: {label: 'Large', w: 620, hf: 1.28, board: 272}};
const MAX_PINS = 6;
const fix = p => Object.assign(p, {body: p.body || '', theme: THEMES[p.theme] ? p.theme : 'cozy', size: SIZES[p.size] ? p.size : 'm'});
const N = {loaded: false, pages: [], i: 0, timer: null, dirty: null, busy: false};
const pinned = () => N.pages.filter(p => p.pinned_at).sort((a, b) => a.pinned_at < b.pinned_at ? -1 : 1);
const nice = e => { const m = (e && e.message) || ''; return /cork board is full|notepad is full/i.test(m) ? m : errMsg(e); };
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

async function load() {
  N.pages = (await api.q(sb().from('notepad_pages').select('*').order('position', {ascending: true}))).map(fix);
  N.loaded = true;
}

// One note sheet. mode: 'edit' (textarea), 'view' (read-only text) or 'board' (small, on the cork board).
function sheet(p, mode, extra, sizeKey) {
  const t = THEMES[p.theme] || THEMES.cozy, z = SIZES[sizeKey || p.size] || SIZES.m, [st, sr, sbm, sl] = t.slice, [pt, pr, pb, pl] = t.pad;
  const u = v => 'calc(' + v + ' / ' + t.w + ' * 100cqw)';
  const style = '--npw:' + (mode === 'board' ? z.board : z.w) + 'px;--ar:' + t.w + '/' + Math.round(t.h * z.hf) + ';--img:url(capy/note-' + p.theme + '.webp);'
    + '--sl:' + st + ' ' + sr + ' ' + sbm + ' ' + sl + ';--bw:' + u(st) + ' ' + u(sr) + ' ' + u(sbm) + ' ' + u(sl) + ';'
    + '--pt:' + u(pt) + ';--pr:' + u(pr) + ';--pb:' + u(pb) + ';--pl:' + u(pl) + ';--rule:' + t.line + ';';
  const text = mode === 'edit'
    ? '<textarea class="np-text" id="npText" maxlength="4000" aria-label="Page ' + (N.i + 1) + ' text" placeholder="Write something…">' + esc(p.body) + '</textarea>'
    : '<div class="np-text np-ro">' + (p.body ? esc(p.body) : '<span class="np-empty">Empty page</span>') + '</div>';
  return '<div class="np np-' + esc(p.theme) + (mode === 'board' ? ' np-board' : '') + (extra || '') + '" style="' + style + '"><div class="np-in"><div class="np-art"></div>' + text + '</div></div>';
}

// ------------------------------------------------------------------ notepad page
async function renderNotepad(m) {
  if (S.role === 'client' || (S.role === 'superadmin' && !S.preview)) { location.replace('#/'); return; }
  shell('notepad', 'Notepad', '', '', '<p class="hint">Loading…</p>');
  if (S.preview) { shell('notepad', 'Notepad', '', '', '<div class="card"><div class="empty-c">' + capy('thinking', 'mid') + '<h2>Notepads are private</h2><p class="hint">Each person’s notepad and cork board are only visible to them.</p></div></div>'); return; }
  try { await load(); } catch (e) { shell('notepad', 'Notepad', '', '', '<p class="hint">' + esc(nice(e)) + '</p>'); return; }
  if (m && m[1]) { const k = N.pages.findIndex(p => p.id === m[1]); if (k >= 0) N.i = k; }
  if (location.hash.startsWith('#/notepad')) paint();
}
function paint(anim) {
  const n = N.pages.length; if (N.i >= n) N.i = Math.max(0, n - 1);
  const p = N.pages[N.i], pins = pinned().length;
  const actions = '<button class="btn primary" data-np-new>' + ico('plus') + 'New page</button>';
  if (!p) {
    shell('notepad', 'Notepad', 'Write notes, flip through pages and pin your favourites to the dashboard', actions,
      '<div class="card"><div class="empty-c">' + capy('happy', 'mid') + '<h2>Your notepad is empty</h2><p class="hint">Start a page for ideas, to-dos or anything you want to keep handy. Pin up to ' + MAX_PINS + ' pages to your dashboard cork board.</p><button class="btn primary" data-np-new>' + ico('plus') + 'Start a page</button></div></div>');
    return;
  }
  const behind = N.pages.slice(N.i + 1, N.i + 3);
  const themeBtns = Object.entries(THEMES).map(([k, t]) => '<button class="np-thumb" data-np-theme="' + k + '" aria-pressed="' + (p.theme === k) + '" title="' + esc(t.label) + '"><img src="capy/note-' + k + '.webp" alt=""><span>' + esc(t.label) + '</span></button>').join('');
  const sizeBtns = Object.entries(SIZES).map(([k, z]) => '<button data-np-size="' + k + '" aria-pressed="' + (p.size === k) + '">' + z.label + '</button>').join('');
  const list = N.pages.map((q, k) => '<button class="np-li' + (k === N.i ? ' on' : '') + '" data-np-go="' + k + '"><span class="np-dot t-' + esc(q.theme) + '"></span><span class="np-lt">' + ((q.body || '').trim() ? esc(q.body.trim().split('\n')[0].slice(0, 60)) : '<i>Empty page</i>') + '</span>' + (q.pinned_at ? '<span class="np-pinned" title="On your cork board">' + ico('pinup') + '</span>' : '') + '</button>').join('');
  shell('notepad', 'Notepad', 'Write notes, flip through pages and pin your favourites to the dashboard', actions,
    '<div class="npgrid"><section class="np-col">'
    + '<div class="np-stage" id="npStage">'
    + behind.map((q, k) => sheet(q, 'view', ' np-behind b' + (k + 1), p.size)).reverse().join('')
    + sheet(p, 'edit', ' np-top')
    + '</div>'
    + '<div class="np-pager"><button class="btn" data-np-flip="-1" aria-label="Previous page"' + (N.i === 0 ? ' disabled' : '') + '>' + ico('flipL') + '</button>'
    + '<span><b>Page ' + (N.i + 1) + '</b> of ' + n + ' <span class="hint" id="npSaved"></span></span>'
    + '<button class="btn" data-np-flip="1" aria-label="Next page"' + (N.i >= n - 1 ? ' disabled' : '') + '>' + ico('flipR') + '</button></div>'
    + '</section><aside class="np-side">'
    + '<section class="card"><h2>This page</h2>'
    + '<div class="field"><span class="flabel">Theme</span><div class="np-thumbs">' + themeBtns + '</div></div>'
    + '<div class="field"><span class="flabel">Size</span><div class="seg" role="group" aria-label="Page size">' + sizeBtns + '</div></div>'
    + '<div class="row-wrap">' + (p.pinned_at ? '<button class="btn" data-np-unpin="' + esc(p.id) + '">' + ico('pinup') + 'Take off cork board</button>' : '<button class="btn primary" data-np-pin="' + esc(p.id) + '"' + (pins >= MAX_PINS ? ' disabled title="Your cork board is full"' : '') + '>' + ico('pinup') + 'Pin to cork board</button>')
    + '<button class="btn danger" data-np-del="' + esc(p.id) + '">' + ico('trash') + 'Remove page</button></div>'
    + '<p class="hint">' + pins + ' of ' + MAX_PINS + ' notes on your <a href="#/">dashboard cork board</a>.</p></section>'
    + '<section class="card"><div class="ch"><h2>All pages</h2><span class="hint">' + n + '</span></div><div class="np-list">' + list + '</div></section>'
    + '</aside></div>');
  const ta = $('#npText');
  ta.addEventListener('input', () => { p.body = ta.value; N.dirty = p; clearTimeout(N.timer); N.timer = setTimeout(flush, 700); const s = $('#npSaved'); if (s) s.textContent = '· Saving…'; });
  ta.addEventListener('blur', flush);
  swipe($('#npStage'));
  if (anim) animate(anim);
}
async function flush() {
  clearTimeout(N.timer); const p = N.dirty; if (!p) return; N.dirty = null;
  try { await api.q(sb().from('notepad_pages').update({body: p.body}).eq('id', p.id)); const s = $('#npSaved'); if (s) s.textContent = '· Saved'; }
  catch (e) { N.dirty = p; toast(nice(e)); }
}
function swipe(el) {
  if (!el) return; let x0 = null;
  el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, {passive: true});
  el.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 70) flip(dx < 0 ? 1 : -1); }, {passive: true});
}
// Flip like a top-bound notepad: the page lifts up and over the top, or comes back down.
async function flip(d) {
  const k = N.i + d; if (k < 0 || k >= N.pages.length || N.busy) return;
  await flush();
  if (reduced()) { N.i = k; paint(); return; }
  N.busy = true;
  if (d > 0) {
    const top = $('#npStage .np-top'); if (top) top.classList.add('np-flipaway');
    setTimeout(() => { N.busy = false; N.i = k; paint(); }, 380);
  } else { N.busy = false; N.i = k; paint('np-flipback'); }
}
function animate(cls) { const top = $('#npStage .np-top'); if (!top) return; top.classList.add(cls); setTimeout(() => top.classList.remove(cls), 420); }

async function newPage() {
  await flush();
  const cur = N.pages[N.i], theme = (cur && cur.theme) || pref('cc-np-theme') || 'cozy', size = (cur && cur.size) || pref('cc-np-size') || 'm';
  const last = N.pages[N.pages.length - 1];
  try {
    const row = await api.q(sb().from('notepad_pages').insert({theme, size, position: last ? last.position + 1 : Date.now() / 1000}).select().single());
    N.pages.push(fix(row)); N.i = N.pages.length - 1;
    if (!location.hash.startsWith('#/notepad')) { location.hash = '#/notepad/' + row.id; return; }
    paint('np-flipback'); setTimeout(() => { const t = $('#npText'); if (t) t.focus(); }, 60);
  } catch (e) { toast(nice(e)); }
}
async function setPage(id, patch, msg) {
  const p = N.pages.find(x => x.id === id); if (!p) return;
  await flush();
  const old = Object.assign({}, p); Object.assign(p, patch); paint();
  try { Object.assign(p, await api.q(sb().from('notepad_pages').update(patch).eq('id', id).select().single())); if (msg) toast(msg); paint(); }
  catch (e) { Object.assign(p, old); paint(); toast(nice(e)); }
}

// ------------------------------------------------------------------ dashboard cork board
async function renderBoard() {
  const slot = $('#corkSlot'); if (!slot || S.role === 'client' || S.role === 'superadmin') return;
  if (S.preview) { slot.innerHTML = ''; return; }
  try { await load(); } catch (e) { slot.innerHTML = ''; return; }
  const el = $('#corkSlot'); if (!el) return;
  const list = pinned();
  const tilt = [-2.2, 1.6, -1, 2.4, -1.8, 1.1];
  const pin = (k) => '<span class="pushpin c' + (k % 3) + '" aria-hidden="true"></span>';
  el.innerHTML = '<section class="corkwrap"><div class="ch"><h2>Cork board</h2><span class="row-wrap"><span class="hint">' + list.length + ' of ' + MAX_PINS + ' pinned</span><a class="linkbtn" href="#/notepad">Notepad</a></span></div>'
    + '<div class="cork"><img class="cork-capy" src="capy/cork-capy.webp" alt="">'
    + (list.length
      ? list.map((p, k) => '<div class="cork-note" style="--tilt:' + tilt[k % 6] + 'deg">' + pin(k) + '<a href="#/notepad/' + esc(p.id) + '" class="cork-open" aria-label="Open this note in your notepad">' + sheet(p, 'board') + '</a><button class="cork-x" data-np-unpin="' + esc(p.id) + '" data-board aria-label="Take this note off the cork board">×</button></div>').join('')
        + (list.length < MAX_PINS ? '<button class="cork-add" data-np-new><span>' + ico('plus') + '</span>New note</button>' : '')
      : '<div class="cork-empty">' + pin(0) + '<b>Your cork board is empty</b><p>Write in your notepad, then choose <b>Pin to cork board</b>. Up to ' + MAX_PINS + ' notes fit here.</p><a class="btn primary" href="#/notepad">Open notepad</a></div>')
    + '</div></section>';
}

document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
  if ('npNew' in d) { e.stopPropagation(); (N.loaded ? Promise.resolve() : load()).then(newPage, er => toast(nice(er))); }
  else if (d.npFlip) flip(Number(d.npFlip));
  else if (d.npGo) { flush().then(() => { const k = Number(d.npGo); const dir = k > N.i ? 'np-flipback' : ''; N.i = k; paint(dir); }); }
  else if (d.npTheme) { pref('cc-np-theme', d.npTheme); setPage(N.pages[N.i].id, {theme: d.npTheme}); }
  else if (d.npSize) { pref('cc-np-size', d.npSize); setPage(N.pages[N.i].id, {size: d.npSize}); }
  else if (d.npPin) setPage(d.npPin, {pinned_at: new Date().toISOString()}, 'Pinned to your dashboard cork board.');
  else if (d.npUnpin) {
    if ('board' in d) {
      const p = N.pages.find(x => x.id === d.npUnpin); if (!p) return;
      api.q(sb().from('notepad_pages').update({pinned_at: null}).eq('id', p.id)).then(() => { toast('Taken off the cork board. The page is still in your notepad.'); renderBoard(); }, er => toast(nice(er)));
    } else setPage(d.npUnpin, {pinned_at: null}, 'Taken off the cork board.');
  }
  else if (d.npDel) confirmBox('Remove this page?', 'The page and its text are deleted' + (N.pages[N.i] && N.pages[N.i].pinned_at ? ', and it comes off your cork board' : '') + '. This can’t be undone.', 'Remove page', async () => {
    const id = d.npDel; N.dirty = null; clearTimeout(N.timer);
    await api.q(sb().from('notepad_pages').delete().eq('id', id));
    N.pages = N.pages.filter(x => x.id !== id); if (N.i >= N.pages.length) N.i = N.pages.length - 1; if (N.i < 0) N.i = 0;
    toast('Page removed.'); setTimeout(paint, 0);
  });
});
document.addEventListener('keydown', e => {
  if (!location.hash.startsWith('#/notepad') || e.target.closest('textarea, input, select')) return;
  if (e.key === 'ArrowRight') flip(1); else if (e.key === 'ArrowLeft') flip(-1);
});
window.addEventListener('hashchange', () => { flush(); });
window.addEventListener('beforeunload', () => { flush(); });

H.routes.push([/^#\/notepad(?:\/([0-9a-f-]{36}))?$/i, renderNotepad]);
H.home.push(renderBoard);
})();
