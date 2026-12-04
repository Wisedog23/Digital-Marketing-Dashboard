/* Community: Local Finds, Learn & Grow, The Circle, plus Community admin.
   Discovery only: no messaging, carts, payments, reviews or course hosting. All contact happens outside the app.
   Every permission here is also enforced by the database (row-level security). */
(() => {
'use strict';
const H = window.CapyHQ; if (!H) return;
const {S, api, $, esc, ico, IC, capy, shell, modal, closeModal, confirmBox, toast, errMsg, denied, nice, uuid, safeURL, hostOf, initials, has, isAdminUp, CFG} = H;
const sb = () => H.sb;

Object.assign(IC, {
  store: '<path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5c0 1.4 1.1 2.5 2.5 2.5S9 10.9 9 9.5c0 1.4 1.1 2.5 2.5 2.5S14 10.9 14 9.5c0 1.4 1.1 2.5 2.5 2.5S19 10.9 19 9.5M5.5 12v8h13v-8M10 20v-4.5h4V20"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5"/>',
  circle: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M3 19a5 5 0 0 1 10 0M11 19a5 5 0 0 1 10 0"/>',
  pin: '<path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>',
  phone: '<path d="M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  chat: '<path d="M4.5 5.5h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-4.5 3.5V16.5h-1a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-3a1 1 0 0 0-1-1h-9a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3"/>'
});
const IMG_OK = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_IMG = 8 * 1024 * 1024;
const media = p => !p ? '' : /^https:\/\//i.test(p) ? p : /^http:\/\//i.test(p) ? '' : String(CFG.supabaseUrl).replace(/\/$/, '') + '/storage/v1/object/public/media/' + String(p).split('/').map(encodeURIComponent).join('/');
const KIND = {post: 'Post', product: 'Product', service: 'Service'};
const isFB = u => /^https?:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me)(\/|$)/i.test(u || '');
const C = {loaded: false, at: 0, settings: {discord: '', tabs: {local: true, learn: true, circle: true}}, biz: [], posts: [], featured: [], courses: [], cats: [],
  q: '', cf: 'all', ccat: 'all', cq: '', adminTab: 'requests', overview: null, featQ: {business: '', product: '', course: ''}};
const timers = [];

// ------------------------------------------------------------------ access
const inCommunity = () => isAdminUp() || (S.role === 'user' && has('community'));
const amOwner = () => !S.preview && !!(S.business && S.business.owner);
const canPublish = () => !S.preview && (amOwner() || S.realRole === 'admin' || S.realRole === 'superadmin');
const myBiz = () => C.biz.find(b => b.owner_id === S.user.id) || null;
const canEditPost = p => !S.preview && (isAdminUp() || (amOwner() && p.owner_id === S.user.id));
const canEditCourse = c => !S.preview && (isAdminUp() || (amOwner() && c.publisher_id === S.user.id));
const bizOf = p => C.biz.find(b => b.id === p.business_id);
const publicBiz = b => b && b.status === 'active';
const publicPost = p => p.status === 'published' && publicBiz(bizOf(p));
const firstImg = p => (p.images && p.images[0]) || (p.preview && p.preview.image) || '';

async function load(force) {
  if (C.loaded && !force && Date.now() - C.at < 20000) return;
  const q = p => api.q(p).catch(e => { C.err = e; return []; });
  C.err = null;
  const [st, biz, posts, feat, courses, cats] = await Promise.all([
    q(sb().from('community_settings').select('*')),
    q(sb().from('businesses').select('*').order('name')),
    q(sb().from('business_posts').select('*').order('created_at', {ascending: false}).limit(300)),
    q(sb().from('featured_items').select('*').order('position')),
    q(sb().from('courses').select('*').order('created_at', {ascending: false})),
    q(sb().from('course_categories').select('*').order('position'))]);
  (st || []).forEach(r => { if (r.key === 'discord_url') C.settings.discord = typeof r.value === 'string' ? r.value : ''; if (r.key === 'tabs' && r.value && typeof r.value === 'object') C.settings.tabs = Object.assign({local: true, learn: true, circle: true}, r.value); });
  C.biz = biz; C.posts = posts.map(p => Object.assign(p, {images: Array.isArray(p.images) ? p.images : [], preview: p.preview && typeof p.preview === 'object' ? p.preview : {}}));
  C.featured = feat; C.courses = courses; C.cats = cats; C.loaded = true; C.at = Date.now();
}
const featured = kind => C.featured.filter(f => f.kind === kind && f.enabled).map(f => kind === 'business' ? C.biz.find(b => b.id === f.ref_id && publicBiz(b))
  : kind === 'course' ? C.courses.find(c => c.id === f.ref_id && c.status === 'published') : C.posts.find(p => p.id === f.ref_id && publicPost(p))).filter(Boolean);
const isFeat = (kind, id) => C.featured.some(f => f.kind === kind && f.ref_id === id);
const featBtn = (kind, id) => isAdminUp() && !S.preview ? '<button class="btn sm' + (isFeat(kind, id) ? ' ok' : '') + '" data-feat-toggle="' + kind + '" data-id="' + esc(id) + '">' + (isFeat(kind, id) ? '★ Featured' : '☆ Feature') + '</button>' : '';

// ------------------------------------------------------------------ uploads & link preview
async function uploadImg(file, tag) {
  if (!file || !IMG_OK.includes(file.type)) throw new Error('Use a PNG, JPG, WebP or GIF image.');
  if (file.size > MAX_IMG) throw new Error('Images must be 8 MB or smaller.');
  const path = 'community/' + S.user.id + '/' + tag + '-' + uuid() + '.' + (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
  const {error} = await sb().storage.from('media').upload(path, file, {contentType: file.type, upsert: false});
  if (error) throw error;
  return path;
}
async function fetchPreview(url) {
  if (!safeURL(url)) throw new Error('Links must start with https:// or http://');
  const {data, error} = await sb().functions.invoke('link-preview', {body: {url}});
  if (error) {
    let msg = 'Couldn’t make a preview. You can type the details yourself.';
    try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) {}
    throw new Error(msg);
  }
  return data || {};
}

// ------------------------------------------------------------------ shared pieces
function tabs(active) {
  const t = C.settings.tabs, admin = isAdminUp();
  const item = (key, href, icon, label) => (t[key] || admin) ? '<a href="' + href + '" class="ctab"' + (active === key ? ' aria-current="page"' : '') + '>' + ico(icon) + '<span>' + label + (!t[key] ? ' <small>(hidden)</small>' : '') + '</span></a>' : '';
  return '<nav class="ctabs" aria-label="Community sections">' + item('local', '#/community', 'store', 'Local Finds') + item('learn', '#/community/learn', 'book', 'Learn & Grow') + item('circle', '#/community/circle', 'circle', 'The Circle') + '<span class="beta" title="Community is new and still changing">Beta</span></nav>';
}
function stop() { timers.splice(0).forEach(clearInterval); }
function carousel(id, title, cards, emptyText) {
  if (!cards.length) return '<section class="cblock"><h2>' + esc(title) + '</h2><div class="empty-c small">' + capy('thinking', 'mini') + '<p>' + esc(emptyText) + '</p></div></section>';
  return '<section class="cblock"><div class="ch"><h2>' + esc(title) + '</h2><div class="row-wrap"><button class="iconbtn" data-car="' + id + '" data-dir="-1" aria-label="Previous">‹</button><button class="iconbtn" data-car="' + id + '" data-dir="1" aria-label="Next">›</button></div></div>'
    + '<div class="car" id="' + id + '" tabindex="0" role="region" aria-label="' + esc(title) + '">' + cards.join('') + '</div></section>';
}
function carStep(el, dir) {
  const card = el && el.firstElementChild; if (!card) return;
  const w = card.getBoundingClientRect().width + 16, max = el.scrollWidth - el.clientWidth;
  let x = el.scrollLeft + dir * w; if (x > max + 4) x = 0; if (x < -4) x = max;
  el.scrollTo({left: x, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
}
function wireCarousels() {
  document.querySelectorAll('.car').forEach(el => {
    let paused = false, rt;
    const pause = () => { paused = true; clearTimeout(rt); };
    const resume = () => { clearTimeout(rt); rt = setTimeout(() => { paused = false; }, 8000); };
    ['pointerenter', 'pointerdown', 'focusin', 'touchstart', 'wheel'].forEach(ev => el.addEventListener(ev, pause, {passive: true}));
    ['pointerleave', 'focusout', 'touchend'].forEach(ev => el.addEventListener(ev, resume, {passive: true}));
    el.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); carStep(el, e.key === 'ArrowRight' ? 1 : -1); } });
    el._pause = pause; el._resume = resume;
    timers.push(setInterval(() => { if (!paused && document.visibilityState === 'visible' && document.body.contains(el)) carStep(el, 1); }, 60000));
  });
}
const pic = (src, cls, alt) => media(src) ? '<img class="' + cls + '" src="' + esc(media(src)) + '" alt="' + esc(alt || '') + '" loading="lazy">' : '<span class="' + cls + ' ph" aria-hidden="true">' + esc(initials(alt)) + '</span>';
function bizCard(b) {
  return '<article class="ccard"><button class="ccard-img" data-biz="' + esc(b.id) + '" aria-label="View ' + esc(b.name) + '">' + (b.cover_path ? pic(b.cover_path, 'cimg', b.name) : pic(b.logo_path, 'cimg contain', b.name)) + '</button>'
    + '<div class="ccard-b"><div class="bhead">' + pic(b.logo_path, 'blogo', b.name) + '<div><b>' + esc(b.name) + '</b><span class="hint">' + esc(b.category || 'Local business') + '</span></div></div>'
    + (b.location ? '<p class="loc">' + ico('pin') + esc(b.location) + '</p>' : '') + '<p class="clamp2">' + esc(b.description) + '</p>'
    + '<button class="btn sm primary" data-biz="' + esc(b.id) + '">View business</button></div></article>';
}
function prodCard(p) {
  const b = bizOf(p) || {};
  return '<article class="ccard"><button class="ccard-img" data-prod="' + esc(p.id) + '" aria-label="View ' + esc(p.item_name || 'product') + '">' + pic(firstImg(p), 'cimg', p.item_name || b.name) + '</button>'
    + '<div class="ccard-b"><b>' + esc(p.item_name || KIND[p.kind]) + '</b><span class="hint">' + esc(b.name || '') + '</span>' + (p.price ? '<span class="price">' + esc(p.price) + '</span>' : '')
    + (b.location ? '<p class="loc">' + ico('pin') + esc(b.location) + '</p>' : '') + '<button class="btn sm primary" data-prod="' + esc(p.id) + '">View product</button></div></article>';
}
function linkBtns(website, facebook, sm) {
  const w = safeURL(website), f = safeURL(facebook), c = 'btn' + (sm ? ' sm' : '');
  return (w ? '<a class="' + c + '" href="' + esc(w) + '" target="_blank" rel="noopener noreferrer nofollow">' + ico('ext') + 'Visit website</a>' : '')
    + (f ? '<a class="' + c + '" href="' + esc(f) + '" target="_blank" rel="noopener noreferrer nofollow">' + ico('ext') + 'Visit Facebook page</a>' : '');
}
function previewBox(pv, url) {
  if (!pv || !(pv.title || pv.description || pv.image)) return '';
  const u = safeURL(url), inner = (pv.image && media(pv.image) ? '<img src="' + esc(media(pv.image)) + '" alt="" loading="lazy">' : '') + '<span class="lp-t"><span class="lp-d">' + esc(pv.domain || hostOf(u)) + '</span><b>' + esc(pv.title || '') + '</b><span class="clamp2">' + esc(pv.description || '') + '</span></span>';
  return u ? '<a class="lp" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer nofollow">' + inner + '</a>' : '<div class="lp">' + inner + '</div>';
}
function postCard(p, opts) {
  const b = bizOf(p) || {name: 'Business'}, o = opts || {}, imgs = p.images || [];
  const tag = p.status === 'hidden' || (b.status && b.status !== 'active') ? '<span class="pill warn">Hidden</span>' : '';
  return '<article class="post card">' + '<header class="phead">' + pic(b.logo_path, 'blogo', b.name) + '<div class="grow"><button class="linkbtn plain" data-biz="' + esc(b.id || '') + '"><b>' + esc(b.name) + '</b></button><span class="hint">' + esc([b.location, nice(String(p.created_at || '').slice(0, 10), {month: 'short', day: 'numeric', year: 'numeric'})].filter(Boolean).join(' · ')) + '</span></div>' + tag
    + (canEditPost(p) && !o.preview ? '<div class="row-wrap"><button class="btn sm" data-post-edit="' + esc(p.id) + '">Edit</button><button class="btn sm danger" data-post-del="' + esc(p.id) + '">Delete</button></div>' : '') + '</header>'
    + (p.item_name || p.price ? '<div class="item"><span class="pill">' + esc(KIND[p.kind] || 'Post') + '</span>' + (p.item_name ? '<b>' + esc(p.item_name) + '</b>' : '') + (p.price ? '<span class="price">' + esc(p.price) + '</span>' : '') + '</div>' : '')
    + (p.description ? '<p class="pdesc">' + esc(p.description) + '</p>' : '')
    + (imgs.length ? '<div class="pimgs n' + Math.min(imgs.length, 4) + '">' + imgs.slice(0, 4).map((src, i) => '<button class="pimg" data-zoom="' + esc(media(src)) + '">' + '<img src="' + esc(media(src)) + '" alt="Picture ' + (i + 1) + '" loading="lazy">' + (i === 3 && imgs.length > 4 ? '<span class="more4">+' + (imgs.length - 4) + '</span>' : '') + '</button>').join('') + '</div>' : '')
    + previewBox(p.preview, p.link_url)
    + '<footer class="row-wrap">' + (p.kind !== 'post' && !o.preview ? '<button class="btn sm primary" data-prod="' + esc(p.id) + '">View ' + esc(KIND[p.kind].toLowerCase()) + '</button>' : '') + linkBtns(isFB(p.link_url) ? '' : p.link_url, isFB(p.link_url) ? p.link_url : '', true) + '</footer></article>';
}
function contactRows(b) {
  const copy = v => '<button class="btn sm" data-copytext="' + esc(v) + '">' + ico('copy') + 'Copy</button>';
  const map = b.location ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(b.location) : '';
  return '<div class="contact">' + (b.location ? '<div class="crow2">' + ico('pin') + '<span class="grow">' + esc(b.location) + '</span>' + copy(b.location) + '<a class="btn sm" href="' + esc(map) + '" target="_blank" rel="noopener noreferrer">View location</a></div>' : '')
    + (b.contact_number ? '<div class="crow2">' + ico('phone') + '<span class="grow">' + esc(b.contact_number) + '</span>' + copy(b.contact_number) + '</div>' : '')
    + (b.email ? '<div class="crow2">' + ico('mail') + '<span class="grow">' + esc(b.email) + '</span>' + copy(b.email) + '</div>' : '') + '</div>'
    + '<div class="row-wrap">' + linkBtns(b.website_url, b.facebook_url) + '</div>';
}
function openBiz(id) {
  const b = C.biz.find(x => x.id === id); if (!b) { toast('That business isn’t available.'); return; }
  const posts = C.posts.filter(p => p.business_id === b.id && (publicPost(p) || canEditPost(p)));
  const photos = Array.isArray(b.photos) ? b.photos : [];
  modal('<div class="bmodal">' + (b.cover_path ? '<img class="bcover" src="' + esc(media(b.cover_path)) + '" alt="">' : '') + '<div class="bhead big">' + pic(b.logo_path, 'blogo lg', b.name) + '<div><h2>' + esc(b.name) + '</h2><span class="hint">' + esc(b.category) + '</span></div></div>'
    + (b.description ? '<p>' + esc(b.description) + '</p>' : '') + contactRows(b)
    + (photos.length ? '<h3>Pictures</h3><div class="pimgs n' + Math.min(photos.length, 4) + '">' + photos.map(src => '<button class="pimg" data-zoom="' + esc(media(src)) + '"><img src="' + esc(media(src)) + '" alt="" loading="lazy"></button>').join('') + '</div>' : '')
    + '<h3>Products, services and posts <span class="cnt">' + posts.length + '</span></h3>' + (posts.length ? '<div class="mini-posts">' + posts.map(p => '<button class="mp" data-prod="' + esc(p.id) + '">' + pic(firstImg(p), 'mpimg', p.item_name || b.name) + '<span><b>' + esc(p.item_name || (p.description || '').slice(0, 60)) + '</b><span class="hint">' + esc(KIND[p.kind]) + (p.price ? ' · ' + esc(p.price) : '') + '</span></span></button>').join('') + '</div>' : '<p class="hint">No posts yet.</p>')
    + '<div class="row-end"><button class="btn" data-mclose>Close</button></div></div>');
  wideModal();
}
function openProd(id) {
  const p = C.posts.find(x => x.id === id); if (!p) { toast('That item isn’t available.'); return; }
  const b = bizOf(p) || {}, imgs = p.images && p.images.length ? p.images : (p.preview && p.preview.image ? [p.preview.image] : []);
  modal('<div class="bmodal">' + (imgs.length ? '<div class="pimgs n' + Math.min(imgs.length, 4) + '">' + imgs.map(src => '<button class="pimg" data-zoom="' + esc(media(src)) + '"><img src="' + esc(media(src)) + '" alt="" loading="lazy"></button>').join('') + '</div>' : '')
    + '<div class="item"><span class="pill">' + esc(KIND[p.kind]) + '</span>' + (p.price ? '<span class="price">' + esc(p.price) + '</span>' : '') + '</div><h2>' + esc(p.item_name || b.name) + '</h2>'
    + (p.description ? '<p class="pdesc">' + esc(p.description) + '</p>' : '') + previewBox(p.preview, p.link_url)
    + '<h3>From <button class="linkbtn" data-biz="' + esc(b.id || '') + '">' + esc(b.name || '') + '</button></h3>' + contactRows(Object.assign({}, b, isFB(p.link_url) ? {facebook_url: b.facebook_url || p.link_url} : {website_url: b.website_url || p.link_url}))
    + '<p class="hint">Contact the business directly to ask questions or buy. Nothing is sold through this app.</p><div class="row-end"><button class="btn" data-mclose>Close</button></div></div>');
  wideModal();
}
const wideModal = () => { const m = $('#modal .box'); if (m) m.classList.add('wide'); };

// ------------------------------------------------------------------ Local Finds
function accessBar() {
  if (S.preview) return '';
  const B = S.business || {};
  if (isAdminUp()) return '<div class="row-wrap">' + (myBiz() ? '<a class="btn" href="#/community/my-business">My business</a><button class="btn primary" data-post-new>+ New post</button>' : '<a class="btn" href="#/community/my-business">Create a business profile</a>') + '<a class="btn" href="#/community-admin">Manage community</a></div>';
  if (B.owner) return '<div class="row-wrap"><a class="btn" href="#/community/my-business">My business</a><button class="btn primary" data-post-new>+ New post</button></div>';
  if (B.revoked) return '<span class="pill warn">Your business access is paused while an admin reviews it.</span>';
  if (B.request === 'pending') return '<span class="pill">Your business application is under review.</span>';
  return (B.request === 'rejected' ? '<span class="pill warn">Your last application wasn’t approved' + (B.note ? ': ' + esc(B.note) : '.') + '</span>' : '') + '<button class="btn primary" data-biz-request>' + (B.request === 'rejected' ? 'Apply again' : 'Request business access') + '</button>';
}
async function renderLocal() {
  if (!inCommunity()) { communityOff(); return; }
  shell('community', 'Community', 'Discover local businesses, learn and connect', '', '<p class="hint">Loading…</p>');
  await load(); if (location.hash !== '#/community') return;
  if (!C.settings.tabs.local && !isAdminUp()) { location.replace(C.settings.tabs.learn ? '#/community/learn' : '#/community/circle'); return; }
  const q = C.q.trim().toLowerCase();
  const feed = C.posts.filter(p => publicPost(p) || (canEditPost(p) && p.owner_id === S.user.id)).filter(p => {
    if (!q) return true; const b = bizOf(p) || {};
    return [b.name, b.category, b.location, p.item_name, p.description, KIND[p.kind]].join(' ').toLowerCase().includes(q);
  });
  shell('community', 'Community', 'Discover local businesses, learn and connect', accessBar(),
    tabs('local') + (C.err ? '<div class="viewbar">Some community content couldn’t load. Try again in a moment.</div>' : '')
    + carousel('carBiz', 'Featured businesses', featured('business').map(bizCard), 'No featured businesses yet.')
    + carousel('carProd', 'Featured products', featured('product').map(prodCard), 'No products available yet.')
    + '<section class="cblock"><div class="ch"><h2>Business feed</h2></div><input id="cfQ" class="search" type="search" value="' + esc(C.q) + '" placeholder="Search by business, product, service or location" aria-label="Search the business feed">'
    + '<div class="feed" id="feed">' + feedHTML(feed) + '</div></section>');
  wireCarousels();
  $('#cfQ').addEventListener('input', e => {
    C.q = e.target.value; const qq = C.q.trim().toLowerCase();
    $('#feed').innerHTML = feedHTML(C.posts.filter(p => publicPost(p) || (canEditPost(p) && p.owner_id === S.user.id)).filter(p => { if (!qq) return true; const b = bizOf(p) || {}; return [b.name, b.category, b.location, p.item_name, p.description, KIND[p.kind]].join(' ').toLowerCase().includes(qq); }));
  });
}
const feedHTML = list => list.length ? list.map(p => postCard(p)).join('') : '<div class="empty-c">' + capy('thinking', 'mini') + '<p>' + (C.q ? 'No posts match that search.' : 'No business posts yet.') + '</p></div>';

function requestForm() {
  const d = {logo: ''};
  modal('<form id="brForm"><h2>Request business access</h2><p class="hint">Tell us about your business. An admin reviews every application. Once approved, you can publish posts, products, services and courses.</p>'
    + '<div class="grid2"><div class="field"><label for="br-n">Business name</label><input id="br-n" required maxlength="80"></div><div class="field"><label for="br-c">Business category</label><input id="br-c" required maxlength="60" placeholder="e.g. Bakery, Printing, Salon"></div></div>'
    + '<div class="grid2"><div class="field"><label for="br-l">Location</label><input id="br-l" required maxlength="120" placeholder="e.g. Mandaue City, Cebu"></div><div class="field"><label for="br-p">Contact number</label><input id="br-p" required maxlength="60" inputmode="tel"></div></div>'
    + '<div class="field"><label for="br-d">Short business description</label><textarea id="br-d" required maxlength="600" rows="3"></textarea></div>'
    + '<div class="field"><label for="br-u">Website or Facebook page</label><input id="br-u" required type="url" maxlength="500" placeholder="https://facebook.com/yourbusiness"></div>'
    + '<div class="field"><span class="flabel">Business logo or photo</span><div class="row-wrap" id="br-logo-wrap"><label class="btn sm" for="br-logo">Choose image</label><input id="br-logo" type="file" accept="' + IMG_OK.join(',') + '" hidden><span class="hint" id="br-logo-s">PNG, JPG, WebP or GIF, up to 8 MB</span></div></div>'
    + '<div class="row-end"><button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">Submit application</button></div></form>');
  $('#br-logo').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; if (!f) return; $('#br-logo-s').textContent = 'Uploading…';
    try { d.logo = await uploadImg(f, 'request'); $('#br-logo-s').textContent = 'Added: ' + f.name; } catch (err) { d.logo = ''; $('#br-logo-s').textContent = err.message || 'Upload failed.'; }
  });
  $('#brForm').addEventListener('submit', async e => {
    e.preventDefault(); const v = id => $(id).value.trim();
    if (!safeURL(v('#br-u'))) { toast('The link must start with https:// or http://'); return; }
    if (!d.logo) { toast('Add your business logo or a photo.'); return; }
    const b = e.target.querySelector('[type=submit]'); b.disabled = true;
    try {
      await api.q(sb().from('business_requests').insert({business_name: v('#br-n'), category: v('#br-c'), location: v('#br-l'), contact: v('#br-p'), description: v('#br-d'), link_url: v('#br-u'), logo_path: d.logo}));
      closeModal(); await H.refreshAccess(); toast('Application sent. You’ll see the status here.'); renderLocal();
    } catch (err) { toast(errMsg(err)); b.disabled = false; }
  });
}

// ---------- post editor (create & edit, with link preview)
function postEditor(existing, forBiz) {
  const b = existing ? bizOf(existing) : (forBiz || myBiz());
  if (!b) { toast('Create your business profile first.'); location.hash = '#/community/my-business'; return; }
  const d = existing ? JSON.parse(JSON.stringify(existing)) : {kind: 'post', item_name: '', description: '', price: '', images: [], link_url: '', preview: {}, status: 'published', business_id: b.id, owner_id: S.user.id};
  let showPv = false, busy = '';
  const sync = () => { const g = id => { const el = $(id); return el ? el.value : undefined; };
    ['kind', 'item_name', 'description', 'price', 'link_url'].forEach(k => { const v = g('#pe-' + k); if (v !== undefined) d[k] = v; });
    ['title', 'description'].forEach(k => { const v = g('#pv-' + k); if (v !== undefined) d.preview[k] = v; });
    const st = g('#pe-status'); if (st !== undefined) d.status = st; };
  const draw = () => {
    const pv = d.preview || {}, hasPv = !!(pv.title || pv.description || pv.image);
    modal('<form id="peForm"><h2>' + (existing ? 'Edit post' : 'New post') + '</h2><p class="hint">Posting as <b>' + esc(b.name) + '</b>. People contact you through your links; nothing is sold in the app.</p>'
      + '<div class="grid2"><div class="field"><label for="pe-kind">Type</label><select id="pe-kind">' + Object.keys(KIND).map(k => '<option value="' + k + '"' + (d.kind === k ? ' selected' : '') + '>' + KIND[k] + '</option>').join('') + '</select></div>'
      + '<div class="field"><label for="pe-price">Price <span>Optional</span></label><input id="pe-price" maxlength="40" value="' + esc(d.price) + '" placeholder="e.g. ₱350"></div></div>'
      + '<div class="field"><label for="pe-item_name">Product or service name <span>Optional</span></label><input id="pe-item_name" maxlength="120" value="' + esc(d.item_name) + '"></div>'
      + '<div class="field"><label for="pe-description">Description</label><textarea id="pe-description" rows="4" maxlength="2000">' + esc(d.description) + '</textarea></div>'
      + '<div class="field"><span class="flabel">Pictures <span>' + d.images.length + ' of 8</span></span><div class="thumbs">' + d.images.map((src, i) => '<span class="th"><img src="' + esc(media(src)) + '" alt=""><button type="button" class="rm" data-pe-rmimg="' + i + '" aria-label="Remove picture ' + (i + 1) + '">×</button></span>').join('')
      + (d.images.length < 8 ? '<label class="th add" for="pe-files">+<input id="pe-files" type="file" accept="' + IMG_OK.join(',') + '" multiple hidden></label>' : '') + '</div></div>'
      + '<div class="field"><label for="pe-link_url">Website or Facebook link <span>Optional</span></label><div class="linkbox"><input id="pe-link_url" type="url" maxlength="500" value="' + esc(d.link_url) + '" placeholder="https://"><button type="button" class="btn" data-pe-fetch>' + (busy === 'pv' ? 'Getting…' : 'Get preview') + '</button></div></div>'
      + (hasPv ? '<fieldset class="pvedit"><legend>Link preview</legend><div class="pvrow">' + (pv.image ? '<img src="' + esc(media(pv.image)) + '" alt="">' : '<span class="noimg">No image</span>') + '<div class="grow"><div class="field"><label for="pv-title">Title</label><input id="pv-title" maxlength="200" value="' + esc(pv.title || '') + '"></div><div class="field"><label for="pv-description">Description</label><textarea id="pv-description" rows="2" maxlength="400">' + esc(pv.description || '') + '</textarea></div></div></div>'
        + '<div class="row-wrap"><label class="btn sm" for="pv-img">Replace image</label><input id="pv-img" type="file" accept="' + IMG_OK.join(',') + '" hidden><button type="button" class="btn sm danger" data-pe-nopv>Remove preview</button></div></fieldset>'
        : (safeURL(d.link_url) ? '<p class="hint">No preview yet. Click <b>Get preview</b>, or <button type="button" class="linkbtn" data-pe-manual>type the details yourself</button>.</p>' : ''))
      + (isAdminUp() || existing ? '<div class="field"><label for="pe-status">Visibility</label><select id="pe-status"><option value="published"' + (d.status === 'published' ? ' selected' : '') + '>Published</option><option value="hidden"' + (d.status === 'hidden' ? ' selected' : '') + '>Hidden</option></select></div>' : '')
      + (showPv ? '<div class="pvwrap"><span class="flabel">Preview</span>' + postCard(Object.assign({}, d, {id: 'draft', created_at: new Date().toISOString()}), {preview: true}) + '</div>' : '')
      + '<div class="row-end"><button type="button" class="btn" data-mclose>Cancel</button><button type="button" class="btn" data-pe-show>' + (showPv ? 'Hide preview' : 'Preview post') + '</button><button class="btn primary" type="submit">' + (existing ? 'Save changes' : 'Publish') + '</button></div></form>');
    wideModal();
    const f = $('#peForm');
    f.addEventListener('input', sync); f.addEventListener('change', async e => {
      sync();
      if (e.target.id === 'pe-files') { const files = Array.from(e.target.files || []).slice(0, 8 - d.images.length); for (const file of files) { try { d.images.push(await uploadImg(file, 'post')); } catch (err) { toast(err.message || errMsg(err)); break; } } draw(); }
      if (e.target.id === 'pv-img') { const file = e.target.files && e.target.files[0]; if (file) { try { d.preview.image = await uploadImg(file, 'preview'); draw(); } catch (err) { toast(err.message || errMsg(err)); } } }
    });
    f.addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return; sync();
      if (t.dataset.peRmimg !== undefined) { d.images.splice(Number(t.dataset.peRmimg), 1); draw(); }
      else if ('peFetch' in t.dataset) { if (!safeURL(d.link_url)) { toast('Enter a link that starts with https://'); return; } busy = 'pv'; draw(); try { const r = await fetchPreview(d.link_url); d.preview = {title: r.title || '', description: r.description || '', image: safeURL(r.image) || '', domain: r.domain || hostOf(d.link_url)}; toast('Preview ready. You can edit it.'); } catch (err) { toast(err.message); d.preview = {title: '', description: '', image: '', domain: hostOf(d.link_url)}; } busy = ''; draw(); }
      else if ('peManual' in t.dataset) { d.preview = {title: ' ', description: '', image: '', domain: hostOf(d.link_url)}; draw(); const el = $('#pv-title'); if (el) { el.value = ''; d.preview.title = ''; el.focus(); } }
      else if ('peNopv' in t.dataset) { d.preview = {}; draw(); }
      else if ('peShow' in t.dataset) { showPv = !showPv; draw(); }
    });
    f.addEventListener('submit', async e => {
      e.preventDefault(); sync();
      if (!d.description.trim() && !d.item_name.trim()) { toast('Add a description or a product or service name.'); return; }
      if (d.link_url && !safeURL(d.link_url)) { toast('The link must start with https:// or http://'); return; }
      const pv = d.preview || {}, cleanPv = (pv.title || '').trim() || (pv.description || '').trim() || pv.image ? {title: (pv.title || '').trim().slice(0, 200), description: (pv.description || '').trim().slice(0, 400), image: pv.image || '', domain: pv.domain || hostOf(d.link_url)} : {};
      const row = {kind: d.kind, item_name: d.item_name.trim(), description: d.description.trim(), price: d.price.trim(), images: d.images, link_url: d.link_url.trim(), preview: d.link_url.trim() ? cleanPv : {}};
      if (isAdminUp() || existing) row.status = d.status;
      const btn = f.querySelector('[type=submit]'); btn.disabled = true;
      try {
        if (existing) await api.q(sb().from('business_posts').update(row).eq('id', existing.id));
        else await api.q(sb().from('business_posts').insert(Object.assign(row, {business_id: b.id})));
        closeModal(); toast(existing ? 'Post updated.' : 'Post published.'); await load(true); H.route();
      } catch (err) { toast(errMsg(err)); btn.disabled = false; }
    });
  };
  draw();
}

// ---------- my business (owners and admins)
async function renderMyBusiness() {
  if (!inCommunity()) { communityOff(); return; }
  if (S.preview || !(amOwner() || isAdminUp())) { denied(); return; }
  shell('community', 'My business', '', '', '<p class="hint">Loading…</p>'); await load(true);
  if (location.hash !== '#/community/my-business') return;
  const b = myBiz();
  if (!b) {
    shell('community', 'My business', 'Your business profile in Local Finds', '', tabs('') + '<div class="card"><div class="empty-c">' + capy('excited', 'mid') + '<h2>Create your business profile</h2><p class="hint">Set up your business so people can find you in Local Finds. Add your logo, contact details and pictures, then start posting.</p><button class="btn primary" data-biz-edit="new">Create profile</button></div></div>');
    return;
  }
  const mine = C.posts.filter(p => p.business_id === b.id), myCourses = C.courses.filter(c => c.publisher_id === S.user.id);
  shell('community', 'My business', 'Keep your profile, posts and courses up to date', (b.status === 'active' ? featBtn('business', b.id) : '') + '<button class="btn" data-biz-edit="' + esc(b.id) + '">Edit profile</button><button class="btn primary" data-post-new>+ New post</button>',
    tabs('') + (b.status !== 'active' ? '<div class="viewbar">Your business is hidden from Local Finds right now. An admin can show it again.</div>' : '')
    + '<div class="mybiz">' + bizCard(b) + '<div class="card grow">' + contactRows(b) + '</div></div>'
    + '<section class="cblock"><div class="ch"><h2>Your posts <span class="cnt">' + mine.length + '</span></h2></div><div class="feed">' + (mine.length ? mine.map(p => postCard(p)).join('') : '<div class="empty-c">' + capy('thinking', 'mini') + '<p>No posts yet. Share a product, service or update.</p></div>') + '</div></section>'
    + '<section class="cblock"><div class="ch"><h2>Your courses <span class="cnt">' + myCourses.length + '</span></h2><button class="btn" data-course-new>+ Add course</button></div><div class="cgrid">' + (myCourses.length ? myCourses.map(courseCard).join('') : '<p class="hint">No courses yet.</p>') + '</div></section>');
}
function bizEditor(b, asListing) {
  const listing = b ? !b.owner_id : !!asListing;
  let busy = false, feat = true;
  const d = b ? JSON.parse(JSON.stringify(b)) : {name: '', category: '', description: '', location: '', contact_number: '', email: '', website_url: '', facebook_url: '', logo_path: '', cover_path: '', photos: [], status: 'active'};
  if (!Array.isArray(d.photos)) d.photos = [];
  const fld = (k, l, o) => '<div class="field"><label for="bz-' + k + '">' + l + (o && o.opt ? ' <span>Optional</span>' : '') + '</label>' + (o && o.area ? '<textarea id="bz-' + k + '" rows="3" maxlength="' + o.max + '">' + esc(d[k]) + '</textarea>' : '<input id="bz-' + k + '" maxlength="' + ((o && o.max) || 120) + '"' + (o && o.type ? ' type="' + o.type + '"' : '') + (o && o.req ? ' required' : '') + ' value="' + esc(d[k]) + '">') + '</div>';
  const draw = () => {
    modal('<form id="bzForm"><h2>' + (listing ? (b ? 'Edit business listing' : 'Add a business listing') : b ? 'Edit business profile' : 'Create business profile') + '</h2>'
      + (listing ? '<p class="hint">For shops that don’t use Capy HQ. Admins manage the listing and its posts. Paste the website first to fill in the details.</p>' : '')
      + '<div class="field"><label for="bz-website_url">Website <span>Optional</span></label><div class="linkbox"><input id="bz-website_url" type="url" maxlength="500" placeholder="https://" value="' + esc(d.website_url) + '"><button type="button" class="btn" data-bz-fetch>' + (busy ? 'Getting…' : 'Get preview') + '</button></div></div>'
      + '<div class="grid2">' + fld('name', 'Business name', {req: true, max: 80}) + fld('category', 'Business category', {max: 60}) + '</div>'
      + fld('description', 'Short description', {area: true, max: 1000})
      + '<div class="grid2">' + fld('location', 'Location', {max: 120}) + fld('contact_number', 'Contact number', {max: 60}) + '</div>'
      + '<div class="grid2">' + fld('email', 'Email address', {opt: true, type: 'email', max: 120}) + fld('facebook_url', 'Facebook page or profile', {opt: true, type: 'url', max: 500}) + '</div>'
      + '<div class="grid2"><div class="field"><span class="flabel">Logo</span><div class="row-wrap">' + pic(d.logo_path, 'blogo lg', d.name) + '<label class="btn sm" for="bz-logo">Upload</label><input id="bz-logo" type="file" accept="' + IMG_OK.join(',') + '" hidden></div></div>'
      + '<div class="field"><span class="flabel">Cover photo</span><div class="row-wrap">' + (d.cover_path ? '<img class="covermini" src="' + esc(media(d.cover_path)) + '" alt="">' : '') + '<label class="btn sm" for="bz-cover">Upload</label><input id="bz-cover" type="file" accept="' + IMG_OK.join(',') + '" hidden>' + (d.cover_path ? '<button type="button" class="btn sm danger" data-bz-nocover>Remove</button>' : '') + '</div></div></div>'
      + '<div class="field"><span class="flabel">Business pictures <span>' + d.photos.length + ' of 8</span></span><div class="thumbs">' + d.photos.map((src, i) => '<span class="th"><img src="' + esc(media(src)) + '" alt=""><button type="button" class="rm" data-bz-rmimg="' + i + '" aria-label="Remove picture">×</button></span>').join('') + (d.photos.length < 8 ? '<label class="th add" for="bz-photos">+<input id="bz-photos" type="file" accept="' + IMG_OK.join(',') + '" multiple hidden></label>' : '') + '</div></div>'
      + (isAdminUp() && b ? '<div class="field"><label for="bz-status">Visibility</label><select id="bz-status"><option value="active"' + (d.status === 'active' ? ' selected' : '') + '>Shown in Local Finds</option><option value="hidden"' + (d.status === 'hidden' ? ' selected' : '') + '>Hidden</option></select></div>' : '')
      + (!b && (listing || isAdminUp()) ? '<label class="check"><input type="checkbox" id="bz-feat"' + (feat ? ' checked' : '') + '> Feature it in Local Finds and The Circle right away</label>' : '')
      + '<div class="row-end"><button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">' + (listing && !b ? 'Add listing' : 'Save profile') + '</button></div></form>');
    wideModal();
    const f = $('#bzForm');
    const sync = () => { ['name', 'category', 'description', 'location', 'contact_number', 'email', 'website_url', 'facebook_url', 'status'].forEach(k => { const el = $('#bz-' + k); if (el) d[k] = el.value; }); const fe = $('#bz-feat'); if (fe) feat = fe.checked; };
    f.addEventListener('input', sync);
    f.addEventListener('change', async e => {
      sync(); const files = Array.from(e.target.files || []);
      try {
        if (e.target.id === 'bz-logo' && files[0]) { d.logo_path = await uploadImg(files[0], 'logo'); draw(); }
        if (e.target.id === 'bz-cover' && files[0]) { d.cover_path = await uploadImg(files[0], 'cover'); draw(); }
        if (e.target.id === 'bz-photos') { for (const file of files.slice(0, 8 - d.photos.length)) d.photos.push(await uploadImg(file, 'photo')); draw(); }
      } catch (err) { toast(err.message || errMsg(err)); }
    });
    f.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; sync();
      if (t.dataset.bzRmimg !== undefined) { d.photos.splice(Number(t.dataset.bzRmimg), 1); draw(); }
      else if ('bzNocover' in t.dataset) { d.cover_path = ''; draw(); }
      else if ('bzFetch' in t.dataset) {
        const url = d.website_url.trim(); if (!safeURL(url)) { toast('Enter a website that starts with https://'); return; }
        busy = true; draw();
        fetchPreview(url).then(r => {
          if (!d.name.trim() && (r.site || r.title)) d.name = (r.site || r.title).slice(0, 80);
          if (!d.description.trim() && r.description) d.description = r.description.slice(0, 1000);
          if (!d.cover_path && safeURL(r.image)) d.cover_path = r.image.slice(0, 600);
          if (r.url && safeURL(r.url)) d.website_url = r.url.slice(0, 500);
          toast('Details filled in from the website. Check them and add contact info and location.');
        }).catch(err => toast(err.message)).finally(() => { busy = false; draw(); });
      } });
    f.addEventListener('submit', async e => {
      e.preventDefault(); sync();
      for (const k of ['website_url', 'facebook_url']) if (d[k].trim() && !safeURL(d[k])) { toast('Links must start with https:// or http://'); return; }
      const row = {name: d.name.trim(), category: d.category.trim(), description: d.description.trim(), location: d.location.trim(), contact_number: d.contact_number.trim(), email: d.email.trim(),
        website_url: d.website_url.trim(), facebook_url: d.facebook_url.trim(), logo_path: d.logo_path, cover_path: d.cover_path, photos: d.photos};
      if (isAdminUp() && b) row.status = d.status;
      try {
        if (b) await api.q(sb().from('businesses').update(row).eq('id', b.id));
        else if (listing) {
          const nb = await api.q(sb().from('businesses').insert(Object.assign(row, {owner_id: null})).select().single());
          if (feat && nb && nb.id) await api.rpc('set_featured', {k: 'business', ids: C.featured.filter(f => f.kind === 'business').map(f => f.ref_id).concat([nb.id])});
        } else {
          const nb = await api.q(sb().from('businesses').insert(row).select().single());
          if (isAdminUp() && feat && nb && nb.id) await api.rpc('set_featured', {k: 'business', ids: C.featured.filter(f => f.kind === 'business').map(f => f.ref_id).concat([nb.id])});
        }
        closeModal(); toast(!b && (listing || isAdminUp()) ? (feat ? 'Saved and featured in the carousels.' : 'Saved.') : 'Business profile saved.'); await load(true); H.route();
      } catch (err) { toast(errMsg(err)); }
    });
  };
  draw();
}

// ------------------------------------------------------------------ Learn & Grow
const catName = id => (C.cats.find(c => c.id === id) || {}).name || 'Uncategorized';
const money = c => c.is_free ? 'Free' : (c.price != null ? (c.currency || 'PHP') + ' ' + Number(c.price).toLocaleString('en-US', {minimumFractionDigits: 0, maximumFractionDigits: 2}) : 'Paid');
function courseCard(c) {
  const url = safeURL(c.url);
  return '<article class="ccard course">' + (c.thumb && media(c.thumb) ? '<img class="cimg" src="' + esc(media(c.thumb)) + '" alt="" loading="lazy">' : '<span class="cimg ph">' + ico('book') + '</span>')
    + '<div class="ccard-b"><div class="row-wrap"><span class="pill' + (c.is_free ? ' ok' : '') + '">' + (c.is_free ? 'Free' : 'Paid') + '</span><span class="pill">' + esc(catName(c.category_id)) + '</span>' + (c.status === 'hidden' ? '<span class="pill warn">Hidden</span>' : '') + '</div>'
    + '<b>' + esc(c.title) + '</b><span class="hint">' + esc(c.provider || hostOf(c.url)) + '</span><p class="clamp2">' + esc(c.description) + '</p>' + (!c.is_free ? '<span class="price">' + esc(money(c)) + '</span>' : '')
    + '<div class="row-wrap">' + (url ? '<a class="btn sm primary" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer nofollow">View course ' + ico('ext') + '</a>' : '')
    + (canEditCourse(c) ? '<button class="btn sm" data-course-edit="' + esc(c.id) + '">Edit</button><button class="btn sm danger" data-course-del="' + esc(c.id) + '">Delete</button>' : '') + '</div></div></article>';
}
async function renderLearn() {
  if (!inCommunity()) { communityOff(); return; }
  shell('community', 'Community', 'Free and paid courses to grow your skills', '', '<p class="hint">Loading…</p>');
  await load(); if (location.hash !== '#/community/learn') return;
  if (!C.settings.tabs.learn && !isAdminUp()) { location.replace('#/community'); return; }
  const seg = (v, l) => '<button data-cf="' + v + '" aria-pressed="' + (C.cf === v) + '">' + l + '</button>';
  shell('community', 'Community', 'Free and paid courses to grow your skills', canPublish() ? '<button class="btn primary" data-course-new>+ Add course</button>' : '',
    tabs('learn') + (featured('course').length ? carousel('carCourse', 'Featured courses', featured('course').map(courseCard), '') : '') + '<div class="toolbar"><div class="seg" role="group" aria-label="Price">' + seg('all', 'All courses') + seg('free', 'Free courses') + seg('paid', 'Paid courses') + '</div>'
    + '<select id="ccat" aria-label="Category"><option value="all">All categories</option>' + C.cats.map(c => '<option value="' + esc(c.id) + '"' + (C.ccat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>'
    + '<input id="cq" class="search" type="search" value="' + esc(C.cq) + '" placeholder="Search courses by title or category" aria-label="Search courses"></div><div class="cgrid" id="cgrid"></div>');
  const paint = () => {
    const q = C.cq.trim().toLowerCase();
    const list = C.courses.filter(c => (c.status === 'published' || canEditCourse(c)) && (C.cf === 'all' || (C.cf === 'free' ? c.is_free : !c.is_free)) && (C.ccat === 'all' || c.category_id === C.ccat)
      && (!q || (c.title + ' ' + catName(c.category_id) + ' ' + c.provider).toLowerCase().includes(q)));
    $('#cgrid').innerHTML = list.length ? list.map(courseCard).join('') : '<div class="empty-c">' + capy('thinking', 'mini') + '<p>' + (C.courses.length ? 'No courses match these filters.' : 'No courses available yet.') + '</p></div>';
  };
  paint(); wireCarousels();
  $('#ccat').addEventListener('change', e => { C.ccat = e.target.value; paint(); });
  $('#cq').addEventListener('input', e => { C.cq = e.target.value; paint(); });
  document.querySelectorAll('[data-cf]').forEach(b => b.addEventListener('click', () => { C.cf = b.dataset.cf; document.querySelectorAll('[data-cf]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.cf === C.cf))); paint(); }));
}
function courseEditor(existing) {
  const d = existing ? JSON.parse(JSON.stringify(existing)) : {url: '', title: '', description: '', provider: '', category_id: (C.cats[0] || {}).id || null, is_free: true, price: null, currency: 'PHP', thumb: '', status: 'published'};
  let busy = false;
  const sync = () => { const g = id => $(id); if (!g('#ce-url')) return;
    d.url = g('#ce-url').value; d.title = g('#ce-title').value; d.description = g('#ce-desc').value; d.provider = g('#ce-prov').value; d.category_id = g('#ce-cat').value || null;
    d.is_free = g('#ce-free').checked; d.price = g('#ce-price') && g('#ce-price').value !== '' ? Number(g('#ce-price').value) : null; d.currency = g('#ce-cur') ? g('#ce-cur').value : d.currency;
    if (g('#ce-status')) d.status = g('#ce-status').value; };
  const draw = () => {
    modal('<form id="ceForm"><h2>' + (existing ? 'Edit course' : 'Add a course') + '</h2><p class="hint">Courses link out to the course website. Nothing is hosted or sold here.</p>'
      + '<div class="field"><label for="ce-url">Course link</label><div class="linkbox"><input id="ce-url" type="url" required maxlength="500" value="' + esc(d.url) + '" placeholder="https://"><button type="button" class="btn" data-ce-fetch>' + (busy ? 'Getting…' : 'Get preview') + '</button></div></div>'
      + '<div class="field"><label for="ce-title">Course title</label><input id="ce-title" required maxlength="160" value="' + esc(d.title) + '"></div>'
      + '<div class="field"><label for="ce-desc">Description</label><textarea id="ce-desc" rows="3" maxlength="1000">' + esc(d.description) + '</textarea></div>'
      + '<div class="grid2"><div class="field"><label for="ce-prov">Instructor or provider</label><input id="ce-prov" maxlength="120" value="' + esc(d.provider) + '"></div><div class="field"><label for="ce-cat">Category</label><select id="ce-cat">' + C.cats.map(c => '<option value="' + esc(c.id) + '"' + (c.id === d.category_id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></div></div>'
      + '<div class="grid3"><label class="switch go"><input type="checkbox" id="ce-free"' + (d.is_free ? ' checked' : '') + '><span class="track"></span><span><b>Free course</b></span></label>'
      + (d.is_free ? '' : '<div class="field"><label for="ce-price">Price</label><input id="ce-price" type="number" min="0" step="0.01" value="' + (d.price == null ? '' : esc(d.price)) + '"></div><div class="field"><label for="ce-cur">Currency</label><input id="ce-cur" maxlength="8" value="' + esc(d.currency) + '"></div>') + '</div>'
      + '<div class="field"><span class="flabel">Thumbnail</span><div class="row-wrap">' + (d.thumb && media(d.thumb) ? '<img class="covermini" src="' + esc(media(d.thumb)) + '" alt="">' : '<span class="hint">None yet</span>') + '<label class="btn sm" for="ce-thumb">Upload image</label><input id="ce-thumb" type="file" accept="' + IMG_OK.join(',') + '" hidden>' + (d.thumb ? '<button type="button" class="btn sm danger" data-ce-nothumb>Remove</button>' : '') + '</div></div>'
      + (isAdminUp() ? '<div class="field"><label for="ce-status">Visibility</label><select id="ce-status"><option value="published"' + (d.status === 'published' ? ' selected' : '') + '>Published</option><option value="hidden"' + (d.status === 'hidden' ? ' selected' : '') + '>Hidden</option></select></div>' : '')
      + '<div class="row-end"><button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">' + (existing ? 'Save course' : 'Publish course') + '</button></div></form>');
    wideModal();
    const f = $('#ceForm');
    f.addEventListener('change', async e => { sync();
      if (e.target.id === 'ce-free') draw();
      if (e.target.id === 'ce-thumb') { const file = e.target.files && e.target.files[0]; if (file) { try { d.thumb = await uploadImg(file, 'course'); draw(); } catch (err) { toast(err.message || errMsg(err)); } } } });
    f.addEventListener('click', async e => { const t = e.target.closest('button'); if (!t) return; sync();
      if ('ceNothumb' in t.dataset) { d.thumb = ''; draw(); }
      if ('ceFetch' in t.dataset) { if (!safeURL(d.url)) { toast('Enter a link that starts with https://'); return; } busy = true; draw();
        try { const r = await fetchPreview(d.url); if (r.title) d.title = r.title.slice(0, 160); if (r.description) d.description = r.description.slice(0, 1000); if (safeURL(r.image)) d.thumb = r.image; if (!d.provider && r.site) d.provider = r.site; toast('Details filled in. Check and edit them.'); }
        catch (err) { toast(err.message); } busy = false; draw(); } });
    f.addEventListener('submit', async e => {
      e.preventDefault(); sync();
      if (!safeURL(d.url)) { toast('The course link must start with https:// or http://'); return; }
      if (!d.is_free && (d.price == null || isNaN(d.price) || d.price < 0)) { toast('Enter a price for a paid course.'); return; }
      const row = {url: d.url.trim(), title: d.title.trim(), description: d.description.trim(), provider: d.provider.trim(), category_id: d.category_id, is_free: d.is_free, price: d.is_free ? null : d.price, currency: (d.currency || 'PHP').trim().toUpperCase().slice(0, 8), thumb: d.thumb};
      if (isAdminUp()) row.status = d.status;
      try {
        if (existing) await api.q(sb().from('courses').update(row).eq('id', existing.id)); else await api.q(sb().from('courses').insert(row));
        closeModal(); toast(existing ? 'Course saved.' : 'Course published.'); await load(true); H.route();
      } catch (err) { toast(errMsg(err)); }
    });
  };
  draw();
}

// ------------------------------------------------------------------ The Circle
const FL = {list: [], mine: new Set(), q: '', bq: '', err: null};
async function loadFreelancers() {
  FL.err = null;
  try {
    const [list, stars] = await Promise.all([
      api.q(sb().from('freelancers').select('*').order('stars', {ascending: false}).order('created_at', {ascending: true})),
      api.q(sb().from('freelancer_stars').select('freelancer_id'))]);
    FL.list = list.map(f => Object.assign(f, {skills: Array.isArray(f.skills) ? f.skills : [], photos: Array.isArray(f.photos) ? f.photos : []}));
    FL.mine = new Set(stars.map(x => x.freelancer_id));
  } catch (e) { FL.err = e; FL.list = []; }
}
const myFreelancer = () => FL.list.find(f => f.user_id === S.user.id) || null;
const canModerateFl = f => !S.preview && isAdminUp() && f.user_id !== S.user.id;
// Accept links typed without https:// and add it for them.
const normURL = v => { v = String(v || '').trim(); if (!v) return ''; if (!/^https?:\/\//i.test(v)) v = 'https://' + v.replace(/^\/+/, ''); return v; };
const PIC_HINT = 'Square picture, at least 400 × 400 px (best 800 × 800 px). JPG, PNG or WebP, up to 8 MB. Keep your face or logo in the middle.';
const ranked = () => FL.list.filter(f => f.status === 'active').sort((a, b) => b.stars - a.stars || (a.created_at < b.created_at ? -1 : 1));
const starBtn = f => {
  const own = f.user_id === S.user.id, on = FL.mine.has(f.id), full = f.stars >= 1000 && !on;
  return '<button class="starbtn' + (on ? ' on' : '') + '" data-fl-star="' + esc(f.id) + '"' + (own || S.preview || full ? ' disabled' : '') + ' aria-pressed="' + on + '" title="' + (own ? 'You can’t star your own profile' : full ? 'This freelancer has the maximum 1000 stars' : on ? 'Take back your star' : 'Give a star') + '">'
    + '<span aria-hidden="true">' + (on ? '★' : '☆') + '</span><b>' + f.stars + '</b><span class="sr-only"> stars</span></button>';
};
function flCard(f, rank) {
  const sk = f.skills.slice(0, 2), more = f.skills.length - sk.length;
  return '<article class="flcard' + (rank <= 3 ? ' top' + rank : '') + '">'
    + '<span class="rank" aria-label="Rank ' + rank + '">#' + rank + '</span>'
    + '<button class="flmain" data-fl-open="' + esc(f.id) + '">' + pic(f.avatar_path, 'flpic', f.name)
    + '<span class="flt"><b>' + esc(f.name) + '</b><span class="hint one">' + esc(f.headline || 'Freelancer') + '</span>' + (f.location ? '<span class="loc one">' + ico('pin') + esc(f.location) + '</span>' : '') + '</span></button>'
    + '<div class="flfoot"><span class="skills">' + sk.map(x => '<span class="skill">' + esc(x) + '</span>').join('') + (more > 0 ? '<span class="skill more">+' + more + '</span>' : '') + '</span>' + (canModerateFl(f) ? '<button class="iconbtn sm danger" data-fl-del="' + esc(f.id) + '" data-name="' + esc(f.name) + '" title="Remove this freelancer" aria-label="Remove ' + esc(f.name) + '">×</button>' : '') + starBtn(f) + '</div></article>';
}
function bizMini(b) {
  const badge = isFeat('business', b.id) && !(isAdminUp() && !S.preview);
  return '<article class="flcard biz' + (badge ? ' badged' : '') + '">' + (badge ? '<span class="rank feat">★ Featured</span>' : '')
    + '<button class="flmain" data-biz="' + esc(b.id) + '">' + pic(b.logo_path, 'flav sq', b.name)
    + '<span class="flt"><b>' + esc(b.name) + '</b><span class="hint one">' + esc(b.category || 'Local business') + '</span>' + (b.location ? '<span class="loc one">' + ico('pin') + esc(b.location) + '</span>' : '') + '</span></button>'
    + '<div class="flfoot"><span class="hint one grow">' + esc(b.description || '') + '</span>' + featBtn('business', b.id) + '</div></article>';
}
function openFl(id) {
  const f = FL.list.find(x => x.id === id); if (!f) { toast('That profile isn’t available.'); return; }
  const copy = v => '<button class="btn sm" data-copytext="' + esc(v) + '">' + ico('copy') + 'Copy</button>';
  const own = f.user_id === S.user.id;
  modal('<div class="bmodal"><div class="flhead">' + (media(f.avatar_path) ? '<button class="flzoom" data-zoom="' + esc(media(f.avatar_path)) + '" aria-label="View picture">' + pic(f.avatar_path, 'flpic xl', f.name) + '</button>' : pic(f.avatar_path, 'flpic xl', f.name)) + '<div class="grow"><h2>' + esc(f.name) + '</h2><span class="hint">' + esc(f.headline || 'Freelancer') + '</span>' + (f.location ? '<p class="loc">' + ico('pin') + esc(f.location) + '</p>' : '') + '</div>' + starBtn(f) + '</div>'
    + (f.status === 'hidden' ? '<span class="pill warn">Hidden from The Circle</span>' : '')
    + (f.skills.length ? '<div class="skills wrap">' + f.skills.map(x => '<span class="skill">' + esc(x) + '</span>').join('') + '</div>' : '')
    + (f.bio ? '<p class="pdesc">' + esc(f.bio) + '</p>' : '')
    + '<div class="contact">' + (f.email ? '<div class="crow2">' + ico('mail') + '<span class="grow">' + esc(f.email) + '</span>' + copy(f.email) + '</div>' : '') + (f.phone ? '<div class="crow2">' + ico('phone') + '<span class="grow">' + esc(f.phone) + '</span>' + copy(f.phone) + '</div>' : '') + '</div>'
    + '<div class="row-wrap">' + (safeURL(f.portfolio_url) ? '<a class="btn" href="' + esc(safeURL(f.portfolio_url)) + '" target="_blank" rel="noopener noreferrer nofollow">' + ico('ext') + 'View portfolio</a>' : '') + (safeURL(f.website_url) ? '<a class="btn" href="' + esc(safeURL(f.website_url)) + '" target="_blank" rel="noopener noreferrer nofollow">' + ico('ext') + 'Visit website</a>' : '') + (safeURL(f.facebook_url) ? '<a class="btn" href="' + esc(safeURL(f.facebook_url)) + '" target="_blank" rel="noopener noreferrer nofollow">' + ico('ext') + 'Visit Facebook</a>' : '') + '</div>'
    + '<p class="hint">Reach out to freelancers directly. Nothing is booked or paid through this app.</p>'
    + '<div class="row-end">' + (own ? '<button class="btn" data-fl-edit>Edit my profile</button>' : '')
    + (canModerateFl(f) ? '<button class="btn" data-fl-hide="' + esc(f.id) + '">' + (f.status === 'active' ? 'Hide' : 'Show') + '</button><button class="btn danger" data-fl-del="' + esc(f.id) + '" data-name="' + esc(f.name) + '">Remove</button>' : '')
    + '<button class="btn" data-mclose>Close</button></div></div>');
  wideModal();
}
function flEditor() {
  const ex = myFreelancer();
  const d = ex ? JSON.parse(JSON.stringify(ex)) : {name: S.name || '', headline: '', skills: [], bio: '', location: '', email: '', phone: '', website_url: '', portfolio_url: '', facebook_url: '', avatar_path: '', photos: []};
  if (!d.facebook_url) d.facebook_url = '';
  if (!d.avatar_path && d.photos && d.photos[0]) d.avatar_path = d.photos[0];
  let skillsText = d.skills.join(', ');
  const fld = (k, l, o) => '<div class="field"><label for="fl-' + k + '">' + l + (o && o.opt ? ' <span>Optional</span>' : '') + '</label>' + (o && o.area ? '<textarea id="fl-' + k + '" rows="3" maxlength="' + o.max + '">' + esc(d[k]) + '</textarea>' : '<input id="fl-' + k + '" maxlength="' + ((o && o.max) || 120) + '"' + (o && o.type ? ' type="' + o.type + '"' : '') + (o && o.ph ? ' placeholder="' + o.ph + '"' : '') + (o && o.req ? ' required' : '') + ' value="' + esc(d[k]) + '">') + '</div>';
  const draw = () => {
    modal('<form id="flForm"><h2>' + (ex ? 'Edit freelancer profile' : 'Register as a freelancer') + '</h2><p class="hint">Your profile is listed in The Circle for everyone in the community. Others can give you a star; the most-starred freelancers are listed first.</p>'
      + '<div class="field"><span class="flabel">Profile picture <span>1 picture · shown on your card</span></span><div class="flup">' + pic(d.avatar_path, 'flpic xl', d.name) + '<div><p class="hint">' + PIC_HINT + '</p><div class="row-wrap"><label class="btn sm" for="fl-av">' + (d.avatar_path ? 'Change picture' : 'Upload picture') + '</label><input id="fl-av" type="file" accept="' + IMG_OK.join(',') + '" hidden>' + (d.avatar_path ? '<button type="button" class="btn sm danger" data-fl-noav>Remove</button>' : '') + '</div></div></div></div>'
      + '<div class="grid2">' + fld('name', 'Name', {req: true, max: 80}) + fld('headline', 'What you do', {max: 90, ph: 'e.g. Social media manager & Canva designer'}) + '</div>'
      + '<div class="field"><label for="fl-skills">Skills <span>Separate with commas, up to 15</span></label><input id="fl-skills" maxlength="600" placeholder="Copywriting, Canva, Reels editing" value="' + esc(skillsText) + '"></div>'
      + fld('bio', 'About you', {area: true, max: 800, opt: true})
      + '<div class="grid2">' + fld('email', 'Email', {type: 'email', max: 120, opt: true}) + fld('phone', 'Contact number', {max: 60, opt: true}) + '</div>'
      + '<div class="grid2">' + fld('portfolio_url', 'Portfolio link', {max: 500, opt: true, ph: 'behance.net/yourname'}) + fld('website_url', 'Website', {max: 500, opt: true, ph: 'yourname.com'}) + '</div>'
      + '<div class="grid2">' + fld('facebook_url', 'Facebook page or profile', {max: 500, opt: true, ph: 'facebook.com/yourname'}) + fld('location', 'Location', {max: 120, opt: true}) + '</div>'
      + '<p class="hint">Links work with or without https://</p>'
      + '<div class="row-end">' + (ex ? '<button type="button" class="btn danger" data-fl-del="' + esc(ex.id) + '" data-name="your profile">Delete profile</button><span style="flex:1"></span>' : '') + '<button type="button" class="btn" data-mclose>Cancel</button><button class="btn primary" type="submit">' + (ex ? 'Save profile' : 'Register') + '</button></div></form>');
    wideModal();
    const f = $('#flForm');
    const sync = () => { ['name', 'headline', 'bio', 'email', 'phone', 'portfolio_url', 'website_url', 'facebook_url', 'location'].forEach(k => { const el = $('#fl-' + k); if (el) d[k] = el.value; }); skillsText = $('#fl-skills').value; };
    f.addEventListener('input', sync);
    f.addEventListener('change', async e => {
      sync(); const files = Array.from(e.target.files || []);
      try {
        if (e.target.id === 'fl-av' && files[0]) { d.avatar_path = await uploadImg(files[0], 'freelancer'); draw(); }
      } catch (err) { toast(err.message || errMsg(err)); }
    });
    f.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; sync();
      if ('flNoav' in t.dataset) { d.avatar_path = ''; draw(); } });
    f.addEventListener('submit', async e => {
      e.preventDefault(); sync();
      for (const k of ['portfolio_url', 'website_url', 'facebook_url']) { d[k] = normURL(d[k]); if (d[k] && (!safeURL(d[k]) || /\s/.test(d[k]))) { toast('One of your links doesn’t look right. Check it and try again.'); return; } }
      const skills = Array.from(new Set(skillsText.split(',').map(x => x.trim().slice(0, 40)).filter(Boolean)));
      if (skills.length > 15) { toast('Add up to 15 skills.'); return; }
      const row = {name: d.name.trim(), headline: d.headline.trim(), skills, bio: d.bio.trim(), email: d.email.trim(), phone: d.phone.trim(), portfolio_url: d.portfolio_url, website_url: d.website_url, facebook_url: d.facebook_url, location: d.location.trim(), avatar_path: d.avatar_path, photos: []};
      try {
        if (ex) await api.q(sb().from('freelancers').update(row).eq('id', ex.id)); else await api.q(sb().from('freelancers').insert(row));
        closeModal(); toast(ex ? 'Profile saved.' : 'You’re listed in The Circle.'); await loadFreelancers(); paintCircle();
      } catch (err) { toast(errMsg(err)); }
    });
  };
  draw();
}
async function renderCircle(m) {
  if (!inCommunity()) { communityOff(); return; }
  shell('community', 'Community', 'Connect, network and collaborate', '', '<p class="hint">Loading…</p>');
  await Promise.all([load(), loadFreelancers()]); if (!location.hash.startsWith('#/community/circle')) return;
  if (!C.settings.tabs.circle && !isAdminUp()) { location.replace('#/community'); return; }
  paintCircle();
}
function paintCircle() {
  const view = location.hash === '#/community/circle/business' ? 'biz' : 'fl';
  const link = safeURL(C.settings.discord), me = myFreelancer(), all = ranked();
  const bizAll = C.biz.filter(publicBiz);
  const bizList = bizAll.filter(b => isFeat('business', b.id)).sort((a, b) => C.featured.findIndex(f => f.kind === 'business' && f.ref_id === a.id) - C.featured.findIndex(f => f.kind === 'business' && f.ref_id === b.id))
    .concat(bizAll.filter(b => !isFeat('business', b.id)));
  const regBtn = S.preview ? '' : me ? '<button class="btn" data-fl-edit>Edit my freelancer profile</button>' : '<button class="btn primary" data-fl-edit>Register as freelancer</button>';
  const bizBtn = S.preview ? '' : amOwner() ? (myBiz() ? '<a class="btn" href="#/community/my-business">My business</a>' : '<a class="btn primary" href="#/community/my-business">Create your business listing</a>') : isAdminUp() ? '<button class="btn" data-biz-edit="listing">+ Add a business listing</button>' : '';
  shell('community', 'Community', 'Connect, network and collaborate', view === 'fl' ? regBtn : bizBtn,
    tabs('circle') + '<section class="circle-hero">' + capy('cheer', 'heroimg') + '<div><h2>Work independently. Grow together.</h2><p>Meet other freelancers, connect with local business owners, and build collaborations.</p>'
    + (link ? '<a class="btn primary lg" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + ico('chat') + 'Join our community on Discord</a>' : '<span class="pill">The community invite link is coming soon.</span>') + '</div></section>'
    + '<div class="seg csub" role="group" aria-label="The Circle sections"><a href="#/community/circle" aria-current="' + (view === 'fl' ? 'page' : 'false') + '">' + ico('circle') + 'Meet other freelancers <span class="cnt">' + all.length + '</span></a><a href="#/community/circle/business" aria-current="' + (view === 'biz' ? 'page' : 'false') + '">' + ico('store') + 'Connect with local business owners <span class="cnt">' + bizList.length + '</span></a></div>'
    + (view === 'fl'
      ? '<section class="cblock"><div class="ch"><p class="hint">Give a star to freelancers you’d recommend (one star from each person). The most-starred are listed first.</p></div>'
        + (FL.err ? '<div class="viewbar">Freelancer profiles couldn’t load. Try again in a moment.</div>' : '')
        + (me && me.status === 'hidden' ? '<div class="viewbar">Your freelancer profile is hidden by an admin.</div>' : '')
        + '<input id="flQ" class="search" type="search" value="' + esc(FL.q) + '" placeholder="Search by name, skill or location" aria-label="Search freelancers"><div class="flgrid" id="flGrid"></div></section>'
      : '<section class="cblock"><p class="hint">Business account owners are listed here. ' + (isAdminUp() ? 'Use ☆ Feature to put a business at the top.' : 'Featured businesses are chosen by admins.') + '</p>'
        + '<input id="bzQ" class="search" type="search" value="' + esc(FL.bq) + '" placeholder="Search by business, category or location" aria-label="Search businesses"><div class="flgrid" id="bzGrid"></div></section>'));
  const paintFl = () => { const q = FL.q.trim().toLowerCase(); const list = all.map((f, i) => [f, i + 1]).filter(([f]) => !q || [f.name, f.headline, f.location, f.skills.join(' ')].join(' ').toLowerCase().includes(q));
    $('#flGrid').innerHTML = list.length ? list.map(([f, r]) => flCard(f, r)).join('') : '<div class="empty-c small">' + capy('thinking', 'mini') + '<p>' + (q ? 'No freelancers match that search.' : 'No freelancers yet. Be the first to register!') + '</p></div>'; };
  const paintBz = () => { const q = FL.bq.trim().toLowerCase(); const list = bizList.filter(b => !q || [b.name, b.category, b.location, b.description].join(' ').toLowerCase().includes(q));
    $('#bzGrid').innerHTML = list.length ? list.map(bizMini).join('') : '<div class="empty-c small">' + capy('thinking', 'mini') + '<p>' + (q ? 'No businesses match that search.' : 'No business owners listed yet.') + '</p></div>'; };
  if (view === 'fl') { paintFl(); $('#flQ').addEventListener('input', e => { FL.q = e.target.value; paintFl(); }); }
  else { paintBz(); $('#bzQ').addEventListener('input', e => { FL.bq = e.target.value; paintBz(); }); }
}
async function toggleStar(id) {
  const f = FL.list.find(x => x.id === id); if (!f) return;
  const on = FL.mine.has(id);
  try {
    if (on) await api.q(sb().from('freelancer_stars').delete().eq('freelancer_id', id).eq('user_id', S.user.id));
    else await api.q(sb().from('freelancer_stars').insert({freelancer_id: id}));
    toast(on ? 'Star taken back.' : 'You gave ' + f.name + ' a star.');
  } catch (e) { toast(/maximum of 1000/.test((e && e.message) || '') ? 'This freelancer already has the maximum 1000 stars.' : errMsg(e)); }
  await loadFreelancers();
  const open = $('#modal'); if (open) openFl(id);
  if (location.hash.startsWith('#/community/circle')) paintCircle();
}
function communityOff() { shell('community', 'Community', '', '', S.role === 'user' ? H.featureOff('Community') : '<div class="empty">Community is for the team.</div>'); }

// ------------------------------------------------------------------ Community admin
async function renderAdmin(m) {
  if (!isAdminUp() || S.preview) { denied(); return; }
  C.adminTab = (m && m[1]) || C.adminTab || 'requests';
  shell('cadmin', 'Community admin', 'Review businesses, choose what’s featured, manage courses and settings', '', '<p class="hint">Loading…</p>');
  try { [C.overview] = await Promise.all([api.rpc('community_admin_overview'), load(true)]); } catch (e) { toast(errMsg(e)); return; }
  if (!location.hash.startsWith('#/community-admin')) return;
  const O = C.overview, pend = O.requests.filter(r => r.status === 'pending');
  S.pendingBiz = pend.length;
  const tab = (k, l, n) => '<a class="ctab" href="#/community-admin/' + k + '"' + (C.adminTab === k ? ' aria-current="page"' : '') + '><span>' + l + (n ? ' <span class="nb hot">' + n + '</span>' : '') + '</span></a>';
  const head = '<nav class="ctabs" aria-label="Community admin">' + tab('requests', 'Business requests', pend.length) + tab('businesses', 'Businesses') + tab('featured', 'Featured') + tab('courses', 'Courses') + tab('settings', 'Settings') + '</nav>';
  let body = '';
  if (C.adminTab === 'requests') {
    const done = O.requests.filter(r => r.status !== 'pending');
    const reqCard = r => '<div class="card req"><div class="bhead">' + pic(r.logo_path, 'blogo lg', r.business_name) + '<div class="grow"><b>' + esc(r.business_name) + '</b><span class="hint">' + esc(r.category) + ' · ' + esc(r.location) + ' · from ' + esc(r.user_name) + ' · ' + esc(nice(String(r.created_at).slice(0, 10), {month: 'short', day: 'numeric'})) + '</span></div>'
      + (r.status === 'pending' ? '<div class="row-wrap"><button class="btn sm ok" data-req-ok="' + esc(r.id) + '">Approve</button><button class="btn sm danger" data-req-no="' + esc(r.id) + '">Reject</button></div>' : '<span class="pill ' + (r.status === 'approved' ? 'ok' : 'warn') + '">' + (r.status === 'approved' ? 'Approved' : 'Rejected') + '</span>') + '</div>'
      + '<p>' + esc(r.description) + '</p><div class="row-wrap"><span class="pill">' + ico('phone') + esc(r.contact) + '</span>' + (safeURL(r.link_url) ? '<a class="btn sm" href="' + esc(safeURL(r.link_url)) + '" target="_blank" rel="noopener noreferrer nofollow">' + ico('ext') + esc(hostOf(r.link_url)) + '</a>' : '') + '</div>' + (r.note ? '<p class="hint">Reason: ' + esc(r.note) + '</p>' : '') + '</div>';
    body = '<h2 class="sec">Waiting for review <span class="cnt">' + pend.length + '</span></h2>' + (pend.length ? pend.map(reqCard).join('') : '<div class="empty-c small">' + capy('happy', 'mini') + '<p>No requests waiting.</p></div>')
      + (done.length ? '<details class="card"><summary>Reviewed requests (' + done.length + ')</summary>' + done.map(reqCard).join('') + '</details>' : '');
  } else if (C.adminTab === 'businesses') {
    const owners = O.owners;
    body = '<div class="row-end" style="margin-bottom:12px"><button class="btn primary" data-biz-edit="listing">+ Add business listing</button></div><div class="tablewrap"><table><thead><tr><th>Business</th><th>Owner</th><th>Status</th><th class="num">Posts</th><th class="num">Courses</th><th></th></tr></thead><tbody>'
      + (C.biz.length ? C.biz.map(b => { const o = owners.find(x => x.user_id === b.owner_id) || {}; return '<tr><td><span class="client">' + pic(b.logo_path, 'logo', b.name) + '<span>' + esc(b.name) + '<br><span class="hint">' + esc(b.category) + '</span></span></span></td>'
        + '<td>' + (!b.owner_id ? '<span class="pill">Admin listing</span>' : o.user_id ? esc(o.user_name) : b.owner_id === S.user.id ? 'You' : '<span class="hint">Another admin’s user</span>') + (o.revoked ? ' <span class="pill warn">Access revoked</span>' : '') + '</td><td>' + (b.status === 'active' ? '<span class="pill ok">Shown</span>' : '<span class="pill warn">Hidden</span>') + '</td>'
        + '<td class="num">' + C.posts.filter(p => p.business_id === b.id).length + '</td><td class="num">' + C.courses.filter(c => c.publisher_id === b.owner_id).length + '</td>'
        + '<td><div class="row-wrap"><button class="btn sm" data-biz-edit="' + esc(b.id) + '">Edit</button><button class="btn sm" data-biz-posts="' + esc(b.id) + '">Posts</button>' + (b.status === 'active' ? featBtn('business', b.id) : '') + '<button class="btn sm" data-biz-toggle="' + esc(b.id) + '">' + (b.status === 'active' ? 'Hide' : 'Show') + '</button>'
        + (o.user_id ? (o.revoked ? '<button class="btn sm" data-bo-restore="' + esc(o.user_id) + '">Restore access</button>' : '<button class="btn sm danger" data-bo-revoke="' + esc(o.user_id) + '" data-name="' + esc(o.user_name) + '">Revoke access</button>') : '')
        + '<button class="btn sm danger" data-biz-del="' + esc(b.id) + '" data-name="' + esc(b.name) + '">Remove</button></div></td></tr>'; }).join('') : '<tr><td colspan="6"><span class="hint">No businesses yet. Add a listing, invite a Business user, or approve a request.</span></td></tr>')
      + '</tbody></table></div>';
  } else if (C.adminTab === 'featured') {
    body = '<div class="cols3">' + featPanel('business') + featPanel('product') + featPanel('course') + '</div>';
  } else if (C.adminTab === 'courses') {
    body = '<div class="cols"><div class="col"><div class="card"><div class="ch"><h2>All courses <span class="cnt">' + C.courses.length + '</span></h2><button class="btn primary sm" data-course-new>+ Add course</button></div><div class="ppl">'
      + (C.courses.length ? C.courses.map(c => '<div class="pp"><div class="nm">' + esc(c.title) + '<small>' + esc(catName(c.category_id)) + ' · ' + esc(money(c)) + ' · ' + (c.status === 'published' ? 'Published' : 'Hidden') + '</small></div><button class="btn sm" data-course-edit="' + esc(c.id) + '">Edit</button>' + (c.status === 'published' ? featBtn('course', c.id) : '') + '<button class="btn sm" data-course-toggle="' + esc(c.id) + '">' + (c.status === 'published' ? 'Hide' : 'Show') + '</button><button class="btn sm danger" data-course-del="' + esc(c.id) + '">Delete</button></div>').join('') : '<p class="hint">No courses yet.</p>')
      + '</div></div></div><div class="col"><form class="card" id="catForm"><h2>Categories <span class="cnt">' + C.cats.length + '</span></h2><div class="ppl">'
      + C.cats.map((c, i) => '<div class="pp"><input value="' + esc(c.name) + '" maxlength="60" data-cat-name="' + esc(c.id) + '" aria-label="Category name"><button type="button" class="iconbtn" data-cat-move="' + esc(c.id) + '" data-dir="-1" aria-label="Move up"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="iconbtn" data-cat-move="' + esc(c.id) + '" data-dir="1" aria-label="Move down"' + (i < C.cats.length - 1 ? '' : ' disabled') + '>↓</button><button type="button" class="btn sm danger" data-cat-del="' + esc(c.id) + '">Delete</button></div>').join('')
      + '</div><div class="linkbox"><input id="cat-new" maxlength="60" placeholder="New category"><button class="btn" type="submit">Add</button></div><p class="hint">Rename a category by editing it; changes save when you leave the field.</p></form></div></div>';
  } else {
    const t = C.settings.tabs;
    body = '<div class="cols"><form class="card" id="discForm"><h2>Discord invitation link</h2><p class="hint">The <b>Join our community</b> button in The Circle opens this link.</p><div class="field"><label for="disc">Invite link</label><input id="disc" type="url" maxlength="300" value="' + esc(C.settings.discord) + '" placeholder="https://discord.gg/…"></div><div class="row-end"><button class="btn primary" type="submit">Save link</button></div></form>'
      + '<form class="card" id="tabForm"><h2>Community tabs</h2><p class="hint">Turn a tab off to hide it from users. Admins still see it, marked hidden.</p>'
      + [['local', 'Local Finds'], ['learn', 'Learn & Grow'], ['circle', 'The Circle']].map(([k, l]) => '<label class="switch go"><input type="checkbox" name="tab" value="' + k + '"' + (t[k] ? ' checked' : '') + '><span class="track"></span><span><b>' + l + '</b></span></label>').join('')
      + '<div class="row-end"><button class="btn primary" type="submit">Save tabs</button></div></form></div>';
  }
  shell('cadmin', 'Community admin', 'Review businesses, choose what’s featured, manage courses and settings', '<a class="btn" href="#/community">Open Community</a>', head + body);
  wireAdmin();
}
function featPanel(kind) {
  const list = C.featured.filter(f => f.kind === kind);
  const label = {business: 'Featured businesses', product: 'Featured products', course: 'Featured courses'}[kind];
  const nameOf = f => { if (kind === 'course') { const c = C.courses.find(x => x.id === f.ref_id); return c ? c.title + (c.status !== 'published' ? ' (hidden)' : '') : 'Removed course'; } if (kind === 'business') { const b = C.biz.find(x => x.id === f.ref_id); return b ? b.name + (b.status !== 'active' ? ' (hidden)' : '') : 'Removed business'; } const p = C.posts.find(x => x.id === f.ref_id); return p ? (p.item_name || 'Untitled') + ' · ' + ((bizOf(p) || {}).name || '') + (p.status !== 'published' ? ' (hidden)' : '') : 'Removed product'; };
  const q = (C.featQ[kind] || '').trim().toLowerCase(), have = new Set(list.map(f => f.ref_id));
  const cands = (kind === 'course' ? C.courses.filter(c => c.status === 'published').map(c => ({id: c.id, name: c.title, sub: catName(c.category_id) + ' · ' + money(c)}))
    : kind === 'business' ? C.biz.filter(b => b.status === 'active').map(b => ({id: b.id, name: b.name, sub: b.category + (b.location ? ' · ' + b.location : '')}))
    : C.posts.filter(p => p.kind !== 'post' && publicPost(p)).map(p => ({id: p.id, name: p.item_name || 'Untitled', sub: ((bizOf(p) || {}).name || '') + (p.price ? ' · ' + p.price : '')})))
    .filter(c => !have.has(c.id) && (!q || (c.name + ' ' + c.sub).toLowerCase().includes(q))).slice(0, 12);
  return '<div class="col"><div class="card"><h2>' + label + ' <span class="cnt">' + list.length + '</span></h2><p class="hint">' + (kind === 'course' ? 'Shown in this order at the top of Learn & Grow.' : 'Shown in this order in Local Finds and The Circle.') + ' The carousel moves every 60 seconds.</p><div class="ppl">'
    + (list.length ? list.map((f, i) => '<div class="pp"><span class="av">' + (i + 1) + '</span><div class="nm">' + esc(nameOf(f)) + '</div><label class="switch go mini"><input type="checkbox" data-feat-on="' + esc(f.id) + '"' + (f.enabled ? ' checked' : '') + ' aria-label="Show in carousel"><span class="track"></span></label>'
      + '<button class="iconbtn" data-feat-move="' + kind + '" data-id="' + esc(f.ref_id) + '" data-dir="-1" aria-label="Move up"' + (i ? '' : ' disabled') + '>↑</button><button class="iconbtn" data-feat-move="' + kind + '" data-id="' + esc(f.ref_id) + '" data-dir="1" aria-label="Move down"' + (i < list.length - 1 ? '' : ' disabled') + '>↓</button><button class="btn sm danger" data-feat-rm="' + kind + '" data-id="' + esc(f.ref_id) + '">Remove</button></div>').join('') : '<p class="hint">Nothing featured yet.</p>')
    + '</div><div class="field"><label for="fq-' + kind + '">Add ' + ({business: 'a business', product: 'a product or service', course: 'a course'})[kind] + '</label><input id="fq-' + kind + '" type="search" value="' + esc(C.featQ[kind] || '') + '" placeholder="Search" data-feat-q="' + kind + '"></div><div class="ppl" id="fc-' + kind + '">'
    + (cands.length ? cands.map(c => '<div class="pp"><div class="nm">' + esc(c.name) + '<small>' + esc(c.sub) + '</small></div><button class="btn sm primary" data-feat-add="' + kind + '" data-id="' + esc(c.id) + '">Add</button></div>').join('') : '<p class="hint">' + ({business: 'No more approved businesses to add.', product: 'No more published products or services to add.', course: 'No more published courses to add.'})[kind] + '</p>') + '</div></div></div>';
}
async function saveFeatured(kind, ids) {
  try { await api.rpc('set_featured', {k: kind, ids}); await load(true); H.route(); } catch (e) { toast(errMsg(e)); }
}
function wireAdmin() {
  const cat = $('#catForm');
  if (cat) {
    cat.addEventListener('submit', async e => { e.preventDefault(); const n = $('#cat-new').value.trim(); if (!n) return;
      try { await api.q(sb().from('course_categories').insert({name: n, position: C.cats.length + 1})); await load(true); renderAdmin(); } catch (err) { toast(errMsg(err)); } });
    cat.addEventListener('change', async e => { const id = e.target.dataset.catName; if (!id) return; const n = e.target.value.trim(); if (!n) return;
      try { await api.q(sb().from('course_categories').update({name: n}).eq('id', id)); toast('Category renamed.'); await load(true); } catch (err) { toast(errMsg(err)); } });
  }
  const disc = $('#discForm');
  if (disc) disc.addEventListener('submit', async e => { e.preventDefault(); const v = $('#disc').value.trim();
    if (v && !/^https:\/\//i.test(v)) { toast('The Discord link must start with https://'); return; }
    try { await api.q(sb().from('community_settings').upsert({key: 'discord_url', value: v, updated_at: new Date().toISOString()})); toast('Discord link saved.'); await load(true); } catch (err) { toast(errMsg(err)); } });
  const tf = $('#tabForm');
  if (tf) tf.addEventListener('submit', async e => { e.preventDefault(); const v = {}; tf.querySelectorAll('input[name=tab]').forEach(x => { v[x.value] = x.checked; });
    try { await api.q(sb().from('community_settings').upsert({key: 'tabs', value: v, updated_at: new Date().toISOString()})); toast('Tabs saved.'); await load(true); } catch (err) { toast(errMsg(err)); } });
  document.querySelectorAll('[data-feat-q]').forEach(inp => inp.addEventListener('input', () => {
    const k = inp.dataset.featQ; C.featQ[k] = inp.value; const tmp = document.createElement('div'); tmp.innerHTML = featPanel(k);
    $('#fc-' + k).innerHTML = tmp.querySelector('#fc-' + k).innerHTML;
  }));
}
function bizPosts(bid) {
  const b = C.biz.find(x => x.id === bid); if (!b) return;
  const list = C.posts.filter(p => p.business_id === bid);
  modal('<h2>' + esc(b.name) + ': posts <span class="cnt">' + list.length + '</span></h2><div class="ppl">' + (list.length ? list.map(p => '<div class="pp"><div class="nm">' + esc(p.item_name || (p.description || '').slice(0, 60) || 'Post') + '<small>' + esc(KIND[p.kind]) + ' · ' + (p.status === 'published' ? 'Published' : 'Hidden') + '</small></div><button class="btn sm" data-post-edit="' + esc(p.id) + '">Edit</button><button class="btn sm" data-post-toggle="' + esc(p.id) + '">' + (p.status === 'published' ? 'Hide' : 'Show') + '</button><button class="btn sm danger" data-post-del="' + esc(p.id) + '">Delete</button></div>').join('') : '<p class="hint">No posts.</p>')
    + '</div><div class="row-end">' + (!b.owner_id && isAdminUp() ? '<button class="btn primary" data-post-for="' + esc(b.id) + '">+ New post</button>' : '') + '<button class="btn" data-mclose>Close</button></div>');
  wideModal();
}

// ------------------------------------------------------------------ events
document.addEventListener('click', async e => {
  const t = e.target.closest('button, [data-zoom]'); if (!t) return;
  const d = t.dataset;
  if (d.car) { const el = document.getElementById(d.car); if (el) { if (el._pause) { el._pause(); el._resume(); } carStep(el, Number(d.dir)); } return; }
  if (d.biz !== undefined && d.biz) { e.preventDefault(); openBiz(d.biz); return; }
  if (d.prod) { e.preventDefault(); openProd(d.prod); return; }
  if (d.zoom) { const z = document.createElement('div'); z.className = 'lightbox'; z.id = 'lb'; z.innerHTML = '<img src="' + esc(d.zoom) + '" alt="Picture"><button class="btn" data-lbclose>Close</button>'; document.body.appendChild(z); return; }
  if (d.copytext) { try { await navigator.clipboard.writeText(d.copytext); toast('Copied.'); } catch (er) { toast('Copying is blocked here. ' + d.copytext); } return; }
  if (d.flStar) { e.preventDefault(); toggleStar(d.flStar); return; }
  if (d.flOpen) { openFl(d.flOpen); return; }
  if ('flEdit' in d) { flEditor(); return; }
  if (d.flHide) { const f = FL.list.find(x => x.id === d.flHide); if (!f) return; try { await api.q(sb().from('freelancers').update({status: f.status === 'active' ? 'hidden' : 'active'}).eq('id', f.id)); toast(f.status === 'active' ? 'Profile hidden from The Circle.' : 'Profile shown again.'); await loadFreelancers(); openFl(f.id); paintCircle(); } catch (er) { toast(errMsg(er)); } return; }
  if (d.flDel) { confirmBox('Remove ' + d.name + '?', 'The freelancer profile and its stars are deleted. This can’t be undone.', 'Remove', async () => { await api.q(sb().from('freelancers').delete().eq('id', d.flDel)); toast('Freelancer profile removed.'); await loadFreelancers(); paintCircle(); }); return; }
  if ('bizRequest' in d) { requestForm(); return; }
  if ('postNew' in d) { postEditor(null); return; }
  if (d.postEdit) { const p = C.posts.find(x => x.id === d.postEdit); if (p) postEditor(p); return; }
  if (d.postDel) { confirmBox('Delete this post?', 'It disappears from Local Finds for everyone. This can’t be undone.', 'Delete post', async () => { await api.q(sb().from('business_posts').delete().eq('id', d.postDel)); toast('Post deleted.'); await load(true); H.route(); }); return; }
  if (d.postToggle) { const p = C.posts.find(x => x.id === d.postToggle); if (!p) return; try { await api.q(sb().from('business_posts').update({status: p.status === 'published' ? 'hidden' : 'published'}).eq('id', p.id)); await load(true); closeModal(); bizPosts(p.business_id); } catch (er) { toast(errMsg(er)); } return; }
  if (d.bizEdit) { bizEditor(d.bizEdit === 'new' || d.bizEdit === 'listing' ? null : C.biz.find(x => x.id === d.bizEdit), d.bizEdit === 'listing'); return; }
  if (d.postFor) { postEditor(null, C.biz.find(x => x.id === d.postFor)); return; }
  if (d.bizPosts) { bizPosts(d.bizPosts); return; }
  if (d.bizToggle) { const b = C.biz.find(x => x.id === d.bizToggle); if (!b) return; try { await api.q(sb().from('businesses').update({status: b.status === 'active' ? 'hidden' : 'active'}).eq('id', b.id)); await load(true); renderAdmin(); } catch (er) { toast(errMsg(er)); } return; }
  if (d.bizDel) { confirmBox('Remove ' + d.name + '?', 'This deletes the business profile with all its posts. Their courses stay. This can’t be undone.', 'Remove business', async () => { await api.q(sb().from('businesses').delete().eq('id', d.bizDel)); toast('Business removed.'); await load(true); renderAdmin(); }); return; }
  if (d.boRevoke) { confirmBox('Revoke ' + d.name + '’s business access?', 'They can’t publish anymore, and their business, posts and courses are hidden until you restore access.', 'Revoke access', async () => { await api.rpc('revoke_business_owner', {uid: d.boRevoke}); toast('Business access revoked.'); renderAdmin(); }); return; }
  if (d.boRestore) { try { await api.rpc('restore_business_owner', {uid: d.boRestore}); toast('Business access restored.'); renderAdmin(); } catch (er) { toast(errMsg(er)); } return; }
  if (d.reqOk) { try { await api.rpc('approve_business_request', {rid: d.reqOk}); toast('Approved. Their business profile is live.'); renderAdmin(); } catch (er) { toast(errMsg(er)); } return; }
  if (d.reqNo) {
    modal('<form id="rjForm"><h2>Reject this request?</h2><div class="field"><label for="rj">Reason <span>Optional, shown to the applicant</span></label><textarea id="rj" rows="3" maxlength="300"></textarea></div><div class="row-end"><button type="button" class="btn" data-mclose>Cancel</button><button class="btn danger solid" type="submit">Reject</button></div></form>');
    $('#rjForm').addEventListener('submit', async ev => { ev.preventDefault(); try { await api.rpc('reject_business_request', {rid: d.reqNo, why: $('#rj').value.trim()}); closeModal(); toast('Request rejected.'); renderAdmin(); } catch (er) { toast(errMsg(er)); } });
    return;
  }
  if ('courseNew' in d) { courseEditor(null); return; }
  if (d.courseEdit) { const c = C.courses.find(x => x.id === d.courseEdit); if (c) courseEditor(c); return; }
  if (d.courseDel) { confirmBox('Delete this course listing?', 'It disappears from Learn & Grow. The course website isn’t affected.', 'Delete course', async () => { await api.q(sb().from('courses').delete().eq('id', d.courseDel)); toast('Course deleted.'); await load(true); H.route(); }); return; }
  if (d.courseToggle) { const c = C.courses.find(x => x.id === d.courseToggle); if (!c) return; try { await api.q(sb().from('courses').update({status: c.status === 'published' ? 'hidden' : 'published'}).eq('id', c.id)); await load(true); renderAdmin(); } catch (er) { toast(errMsg(er)); } return; }
  if (d.catDel) { const n = C.courses.filter(c => c.category_id === d.catDel).length; confirmBox('Delete this category?', n ? n + ' course' + (n === 1 ? '' : 's') + ' will become uncategorized.' : 'No courses use it.', 'Delete category', async () => { await api.q(sb().from('course_categories').delete().eq('id', d.catDel)); await load(true); renderAdmin(); }); return; }
  if (d.catMove) {
    const i = C.cats.findIndex(c => c.id === d.catMove), j = i + Number(d.dir); if (i < 0 || j < 0 || j >= C.cats.length) return;
    const a = C.cats[i], b = C.cats[j];
    try { await api.q(sb().from('course_categories').update({position: j + 1}).eq('id', a.id)); await api.q(sb().from('course_categories').update({position: i + 1}).eq('id', b.id)); await load(true); renderAdmin(); } catch (er) { toast(errMsg(er)); }
    return;
  }
  if (d.featToggle) { const k = d.featToggle, on = isFeat(k, d.id), ids = C.featured.filter(f => f.kind === k).map(f => f.ref_id); toast(on ? 'Removed from featured.' : 'Added to featured.'); saveFeatured(k, on ? ids.filter(x => x !== d.id) : ids.concat([d.id])); return; }
  if (d.featAdd) { const ids = C.featured.filter(f => f.kind === d.featAdd).map(f => f.ref_id).concat([d.id]); C.featQ[d.featAdd] = ''; saveFeatured(d.featAdd, ids); return; }
  if (d.featRm) { saveFeatured(d.featRm, C.featured.filter(f => f.kind === d.featRm && f.ref_id !== d.id).map(f => f.ref_id)); return; }
  if (d.featMove) { const ids = C.featured.filter(f => f.kind === d.featMove).map(f => f.ref_id), i = ids.indexOf(d.id), j = i + Number(d.dir); if (i < 0 || j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; saveFeatured(d.featMove, ids); return; }
});
document.addEventListener('change', async e => {
  const id = e.target.dataset && e.target.dataset.featOn; if (!id) return;
  try { await api.q(sb().from('featured_items').update({enabled: e.target.checked}).eq('id', id)); toast(e.target.checked ? 'Shown in the carousel.' : 'Hidden from the carousel.'); await load(true); } catch (er) { toast(errMsg(er)); e.target.checked = !e.target.checked; }
});
window.addEventListener('hashchange', stop);

H.routes.push(
  [/^#\/community-admin(?:\/(requests|businesses|featured|courses|settings))?$/, renderAdmin],
  [/^#\/community\/learn$/, renderLearn],
  [/^#\/community\/circle(?:\/business)?$/, renderCircle],
  [/^#\/community\/my-business$/, renderMyBusiness],
  [/^#\/community$/, renderLocal]
);
})();
