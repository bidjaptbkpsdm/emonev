/* ==========================================================================
   E-MONEV KEUANGAN — JavaScript klien (SPA + PWA, REST ke Google Apps Script)
   Prinsip Instant UX: (1) Client-side SPA  (2) Optimistic UI + localStorage
   (3) cache server (CacheService)  (4) batch processing — tanpa reload/redirect.
   Pro: fetch() ke GAS (text/plain, tanpa preflight) • dedup request • batcher • polling adaptif • PWA.
   ========================================================================== */
'use strict';

/* ------------------------------ Util dasar ------------------------------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BLN_FULL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const ROMAWI = ['', 'I', 'II', 'III', 'IV'];
const ST = { DRAFT: 'Draft', WAIT: 'Menunggu Verifikasi', OK: 'Terverifikasi', NO: 'Ditolak' };
const ROLE = { ADMIN: 'Super Admin', KETUA: 'Ketua Tim', OPERATOR: 'Operator' };

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function num(v) { const n = Number(v); return isFinite(n) ? n : 0; }
function sepRibu(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
/** Format Rupiah tanpa simbol: 1.234.567 (tidak bergantung locale browser). */
function fmt(n, dec) {
  n = num(n); const neg = n < 0; n = Math.abs(n);
  dec = dec || 0;
  const f = n.toFixed(dec).split('.');
  return (neg ? '-' : '') + sepRibu(f[0]) + (dec ? ',' + f[1] : '');
}
function rp(n) { return 'Rp ' + fmt(n); }
function pct(x, d) { d = d == null ? 2 : d; return (num(x) * 100).toFixed(d).replace('.', ',') + '\u00a0%'; }
function pct100(x, d) { d = d == null ? 2 : d; return num(x).toFixed(d).replace('.', ',') + '\u00a0%'; }
function short(n) { n = num(n); const a = Math.abs(n); if (a >= 1e12) return (n / 1e12).toFixed(1).replace('.', ',') + ' T'; if (a >= 1e9) return (n / 1e9).toFixed(1).replace('.', ',') + ' M'; if (a >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + ' jt'; if (a >= 1e3) return (n / 1e3).toFixed(0) + ' rb'; return String(Math.round(n)); }
/** Parse input angka gaya Indonesia: "1.234.567,5" → 1234567.5 */
function parseNum(s) {
  if (typeof s === 'number') return isFinite(s) ? s : 0;
  s = String(s == null ? '' : s).trim();
  if (!s) return 0;
  s = s.replace(/[^\d,.\-]/g, '');
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1 || /^\-?\d{1,3}\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s); return isFinite(n) ? n : 0;
}
function debounce(fn, ms) { let t; return function () { const a = arguments, c = this; clearTimeout(t); t = setTimeout(() => fn.apply(c, a), ms); }; }
function rnd2(n) { return Math.round(num(n) * 100) / 100; }
function lc(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
function inisial(nama) { const p = String(nama || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
function waktuId(iso) {
  if (!iso) return '-';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) return esc(iso);
  return Number(m[3]) + ' ' + BLN[Number(m[2]) - 1] + ' ' + m[1] + ', ' + m[4] + ':' + m[5];
}
function jsonPretty(s) { if (!s) return '—'; try { return JSON.stringify(JSON.parse(s), null, 2); } catch (e) { return String(s); } }

/* ------------------------------- Ikon (Lucide) --------------------------- */
const ICONS = {
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  layout: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h8"/>',
  edit: '<path d="M12 20h9"/><path d="M16.4 3.6a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  checkc: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  filetext: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8M8 9h2"/>',
  sparkles: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="M19 15v4M17 17h4"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  bars: '<path d="M18 20V10M12 20V4M6 20v-6"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 6.7A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 4.2-1"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5M4 21h16"/>',
  printer: '<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><rect x="6" y="14" width="12" height="7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M16 7l3 3"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12A9 9 0 0 1 18.5 5.8L21 8M21 3v5h-5M3 21v-5h5"/>',
  wallet: '<path d="M20 7H5a2 2 0 0 1 0-4h13v4ZM3 5v14a2 2 0 0 0 2 2h15v-4"/><path d="M20 12h-4a2 2 0 0 0 0 4h4Z"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17M16 7h6v6"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  sheet: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8M12 13v8"/>',
  archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Zm0 0L11 13"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  loader: '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7Z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1Z"/>',
  wand: '<path d="m15 4 5 5M3 21l12-12 5 5L8 26"/><path d="M18 2v3M16.5 3.5h3"/>'
};
function ic(name, cls) { return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>'; }
function hydrateIcons(root) { $$('[data-ic]', root).forEach(el => { if (!el.dataset.done) { el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic)); el.dataset.done = 1; } }); }

/* -------------------------------- State ---------------------------------- */
const S = {
  token: null, user: null, settings: {}, masters: null, years: [], year: '', today: { y: 0, m: 1, d: 1 },
  ai: { used: 0, max: 0 }, urls: null, view: 'dashboard', vs: {}, busy: 0, busyW: 0, online: true, ready: false, dv: {}
};
const YC = {};           // cache payload per tahun (memori)
let P = null;            // payload tahun aktif (sudah di-unpack + diindeks)
let MI = {};             // indeks master
const W = {};            // working copy form (rancangan / aliran / realisasi)
const LS_PREFIX = 'emonev:v2:';
function lsGet(k) { try { const v = localStorage.getItem(LS_PREFIX + k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(LS_PREFIX + k, JSON.stringify(v)); } catch (e) { /* kuota / diblokir */ } }
function lsDel(k) { try { localStorage.removeItem(LS_PREFIX + k); } catch (e) { /* abaikan */ } }
/* Token sesi: sessionStorage (hilang saat tab/aplikasi ditutup) atau localStorage bila "Ingat saya". */
function tokGet() { try { return sessionStorage.getItem(LS_PREFIX + 'token') || localStorage.getItem(LS_PREFIX + 'tokenp'); } catch (e) { return null; } }
function tokRemembered() { try { return !!localStorage.getItem(LS_PREFIX + 'tokenp'); } catch (e) { return false; } }
function tokSet(t, remember) {
  try {
    sessionStorage.removeItem(LS_PREFIX + 'token'); localStorage.removeItem(LS_PREFIX + 'tokenp');
    if (t) { if (remember) localStorage.setItem(LS_PREFIX + 'tokenp', t); else sessionStorage.setItem(LS_PREFIX + 'token', t); }
  } catch (e) { /* diblokir */ }
}
/** Hapus data keuangan/master tersimpan di perangkat (dipanggil saat keluar). Draft & preferensi dipertahankan. */
function lsPurge() { try { Object.keys(localStorage).filter(k => k.indexOf(LS_PREFIX + 'boot:') === 0 || k.indexOf(LS_PREFIX + 'year:') === 0).forEach(k => localStorage.removeItem(k)); } catch (e) { /* abaikan */ } }
function ssGet(k) { try { return sessionStorage.getItem(LS_PREFIX + k); } catch (e) { return null; } }
function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(LS_PREFIX + k); else sessionStorage.setItem(LS_PREFIX + k, v); } catch (e) { /* abaikan */ } }

/* ----------------------------- Komunikasi server (REST) ------------------ */
const GAS_URL = (window.APP_CONFIG && window.APP_CONFIG.GAS_URL) || '';
const READ_FN = /^api(Boot|Year|Years|Riwayat|SettingsInfo)$/;   // baca-saja: boleh dedup, batch, dan diulang
const TIMEOUT_MS = 60000;
function gasConfigured() { return /^https:\/\/script\.google\.com\/.+\/exec$/.test(GAS_URL) && !/GANTI|XXXX/i.test(GAS_URL); }

/** POST ke GAS. Content-Type WAJIB text/plain agar tidak memicu preflight CORS yang ditolak GAS. */
async function post(body) {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl.signal, credentials: 'omit', redirect: 'follow' });
    const txt = await res.text();
    try { return JSON.parse(txt); }
    catch (e) { return { success: false, message: 'Server memberi respons tak terduga. Pastikan Web App di-deploy dengan akses "Siapa saja" (Anyone) dan URL berakhiran /exec.', code: 'NET' }; }
  } catch (e) {
    return { success: false, message: e && e.name === 'AbortError' ? 'Server terlalu lama merespons. Coba lagi.' : 'Tidak dapat terhubung ke server. Periksa koneksi internet.', code: 'NET' };
  } finally { clearTimeout(to); }
}
function applyTk(tk) { if (tk && S.token) { const rem = tokRemembered(); S.token = tk; tokSet(tk, rem); } }
async function srv(fn, args) {
  let r = await post({ action: fn, args: args });
  if (!r.success && r.code === 'NET' && READ_FN.test(fn)) { await new Promise(res => setTimeout(res, 700)); r = await post({ action: fn, args: args }); }
  if (r.tk) applyTk(r.tk);
  return r;
}
/* Batcher: pembacaan dalam satu tick digabung menjadi satu permintaan `batch` (maks. 8). */
let batchQ = null;
function readQueued(fn, args) {
  return new Promise(res => {
    if (!batchQ) { batchQ = []; setTimeout(flushBatch, 0); }
    batchQ.push({ fn: fn, args: args, res: res });
  });
}
async function flushBatch() {
  const all = batchQ; batchQ = null;
  for (let i = 0; i < all.length; i += 8) {
    const q = all.slice(i, i + 8);
    if (q.length === 1) { q[0].res(await srv(q[0].fn, q[0].args)); continue; }
    const r = await post({ action: 'batch', calls: q.map(c => ({ action: c.fn, args: c.args })) });
    if (r.tk) applyTk(r.tk);
    q.forEach((c, j) => c.res(r.success && r.results && r.results[j] ? r.results[j] : { success: false, message: r.message || 'Respons batch tidak valid.', code: r.code || 'ERR' }));
  }
}
const inflight = {};
let writeEpoch = 0;
/** Panggilan API terautentikasi (token sesi otomatis jadi argumen pertama). Baca identik berbagi satu request. */
async function api(fn) {
  const args = [S.token].concat(Array.prototype.slice.call(arguments, 1));
  const isRead = READ_FN.test(fn);
  S.busy++; if (!isRead) S.busyW++; setSync();
  let r;
  try {
    if (!isRead) { writeEpoch++; r = await srv(fn, args); }
    else {
      const k = writeEpoch + '|' + fn + '|' + JSON.stringify(args);
      if (!inflight[k]) { const p = readQueued(fn, args); inflight[k] = p; const clr = () => { delete inflight[k]; }; p.then(clr, clr); }
      r = await inflight[k];
    }
  } finally { S.busy--; if (!isRead) S.busyW--; }
  S.online = r.code !== 'NET';
  setSync();
  if (!r.success && r.code === 'AUTH') { sesiHabis(); }
  return r;
}
function setSync() {
  const el = $('#sync'); if (!el) return;
  el.classList.toggle('busy', S.busy > 0);
  el.classList.toggle('off', !S.online);
  $('#sync-t').textContent = !S.online ? 'Offline' : (S.busyW > 0 ? 'Menyimpan…' : (S.busy > 0 ? 'Menyinkronkan…' : 'Tersinkron'));
}

/* --------------------------------- Toast / Modal ------------------------- */
function toast(msg, type, ms) {
  const el = document.createElement('div');
  el.className = 'toast ' + (type || '');
  el.setAttribute('role', type === 'err' ? 'alert' : 'status');
  el.innerHTML = ic(type === 'err' ? 'alert' : type === 'ok' ? 'check' : 'info') + '<div>' + esc(msg) + '</div>';
  $('#toasts').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); }, ms || (type === 'err' ? 6000 : 3200));
}
let modalCb = null;
function openModal(o) {
  closeModal();
  const root = $('#modal-root');
  root.innerHTML = '<div class="modal-bg" data-act="modalBg"><div class="modal ' + (o.wide ? 'wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(o.title) + '">' +
    '<div class="modal-h"><h3>' + esc(o.title) + '</h3><button class="btn btn-ghost btn-icon" data-act="closeModal" aria-label="Tutup">' + ic('x') + '</button></div>' +
    '<div class="modal-b">' + o.body + '</div>' + (o.foot ? '<div class="modal-f">' + o.foot + '</div>' : '') + '</div></div>';
  modalCb = o;
  const f = $('input:not([type=hidden]):not([disabled]),select,textarea', root); if (f && !o.noFocus) setTimeout(() => f.focus(), 30);
}
function closeModal() { const r = $('#modal-root'); if (r) r.innerHTML = ''; modalCb = null; }
function confirmBox(title, msg, okLabel, danger) {
  return new Promise(res => {
    openModal({
      title: title, body: '<p>' + msg + '</p>', noFocus: true,
      foot: '<button class="btn btn-secondary" data-act="cfmNo">Batal</button><button class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-act="cfmYes">' + esc(okLabel || 'Ya, lanjutkan') + '</button>'
    });
    ACT.cfmNo = () => { closeModal(); res(false); };
    ACT.cfmYes = () => { closeModal(); res(true); };
  });
}
function busyBtn(btn, on) { if (!btn) return; btn.setAttribute('aria-busy', on ? 'true' : 'false'); btn.disabled = !!on; }

/* ------------------------- Indeks master & payload ----------------------- */
function subBerlaku(s, y) { const t = String(s.Tahun || '').trim(); return !t || t === String(y); }
/** Daftar kode Sub Kegiatan master yang berlaku pada tahun y (unik). */
function subKodeTahun(y) { const o = {}; S.masters.sub.forEach(s => { if (subBerlaku(s, y)) o[s.KodeSubKegiatan] = 1; }); return Object.keys(o).sort(); }
function buildMasterIdx() {
  const M = S.masters; MI = { prog: {}, keg: {}, sub: {}, subAny: {}, rek: {}, tim: {}, ppl: {} };
  M.program.forEach(x => MI.prog[x.KodeProgram] = x);
  M.kegiatan.forEach(x => MI.keg[x.KodeKegiatan] = x);
  // Sub Kegiatan berlaku per tahun (Tahun kosong = semua tahun): utamakan baris tahun terpilih
  M.sub.forEach(x => { if (!MI.subAny[x.KodeSubKegiatan]) MI.subAny[x.KodeSubKegiatan] = x; if (subBerlaku(x, S.year)) MI.sub[x.KodeSubKegiatan] = x; });
  Object.keys(MI.subAny).forEach(k => { if (!MI.sub[k]) MI.sub[k] = MI.subAny[k]; });
  M.rekening.forEach(x => MI.rek[x.NomorRekening] = x);
  M.tim.forEach(x => MI.tim[x.IDTim] = x);
  M.people.forEach(x => MI.ppl[x.Email] = x);
}
function namaOrang(email) { const p = MI.ppl[lc(email)]; return p ? p.Nama : (email || '-'); }
function subLabel(k) { const s = MI.sub[k]; return k + ' — ' + (s ? s.NamaSubKegiatan : '?'); }
function kegOfSub(k) { const s = MI.sub[k]; return s ? MI.keg[s.KodeKegiatan] : null; }
function progOfSub(k) { const g = kegOfSub(k); return g ? MI.prog[g.KodeProgram] : null; }

function unpack(p) {
  const o = {
    tahun: p.tahun, acc: p.acc || {}, locks: p.locks || [], _sig: '',
    ranc: (p.rancangan || []).map(a => ({ sub: a[0], rek: a[1], pagu: num(a[2]) })),
    ali: (p.aliran || []).map(a => ({ sub: a[0], rek: a[1], m: (a[2] || []).map(num), cat: a[3] || '', st: a[4] || '', ver: num(a[5]) })),
    rk: (p.rk || []).map(a => ({ b: num(a[0]), sub: a[1], rek: a[2], v: num(a[3]), ket: a[4] || '', st: a[5] || '', by: a[6] || '', at: a[7] || '', ver: a[8] || '', vnote: a[9] || '', vat: a[10] || '' })),
    rf: (p.rf || []).map(a => ({ b: num(a[0]), sub: a[1], rek: a[2], p: num(a[3]), st: a[4] || '' })),
    rsub: (p.rancSub || []).map(a => ({ sub: a[0], rek: a[1], nama: a[2], key: skey(a[2]), pagu: num(a[3]) })),
    asub: (p.aliranSub || []).map(a => ({ sub: a[0], rek: a[1], nama: a[2], key: skey(a[2]), m: (a[3] || []).map(num), cat: a[4] || '', st: a[5] || '', ver: num(a[6]) })),
    rksub: (p.rkSub || []).map(a => ({ b: num(a[0]), sub: a[1], rek: a[2], nama: a[3], key: skey(a[3]), v: num(a[4]), ket: a[5] || '', st: a[6] || '' }))
  };
  return o;
}
function reindex(o) {
  o.rancBy = {}; o.aliBy = {}; o.rkBy = {}; o.rfBy = {}; o.rsubBy = {}; o.asubBy = {}; o.rksubBy = {};
  o.ranc.sort((a, b) => a.rek < b.rek ? -1 : a.rek > b.rek ? 1 : 0);
  o.ranc.forEach(r => (o.rancBy[r.sub] = o.rancBy[r.sub] || []).push(r));
  o.ali.forEach(a => { o.aliBy[a.sub + '|' + a.rek] = a; });
  o.rk.forEach(r => { o.rkBy[r.b + '|' + r.sub + '|' + r.rek] = r; });
  o.rf.forEach(r => { o.rfBy[r.b + '|' + r.sub + '|' + r.rek] = r; });
  (o.rsub || []).forEach(r => (o.rsubBy[r.sub + '|' + r.rek] = o.rsubBy[r.sub + '|' + r.rek] || []).push(r));
  (o.asub || []).forEach(a => { o.asubBy[a.sub + '|' + a.rek + '|' + a.key] = a; });
  (o.rksub || []).forEach(r => { o.rksubBy[r.b + '|' + r.sub + '|' + r.rek + '|' + r.key] = r; });
  o.subs = Object.keys(o.acc).filter(k => MI.subAny[k]).sort();
  o.subsK = o.subs.filter(k => o.acc[k].k);
  o.subsKO = o.subs;
  return o;
}
function setYear(tahun, payload, raw) {
  const o = reindex(unpack(payload));
  o._sig = raw || JSON.stringify(payload);
  YC[tahun] = o;
  if (String(tahun) === String(S.year)) P = o;
  return o;
}
function packPayload(o) {
  return {
    tahun: o.tahun, acc: o.acc, locks: o.locks,
    rancangan: o.ranc.map(r => [r.sub, r.rek, r.pagu]),
    aliran: o.ali.map(a => [a.sub, a.rek, a.m, a.cat, a.st, a.ver]),
    rk: o.rk.map(r => [r.b, r.sub, r.rek, r.v, r.ket, r.st, r.by, r.at, r.ver, r.vnote, r.vat]),
    rf: o.rf.map(r => [r.b, r.sub, r.rek, r.p, r.st]),
    rancSub: o.rsub.map(r => [r.sub, r.rek, r.nama, r.pagu]),
    aliranSub: o.asub.map(a => [a.sub, a.rek, a.nama, a.m, a.cat, a.st, a.ver]),
    rkSub: o.rksub.map(r => [r.b, r.sub, r.rek, r.nama, r.v, r.ket, r.st])
  };
}
function persistYear() { if (S.user && P) lsSet('year:' + S.user.email + ':' + S.year, { ts: Date.now(), p: packPayload(P) }); }
function persistBoot() {
  if (!S.user || !P) return;
  lsSet('boot:' + S.user.email, { ts: Date.now(), year: S.year, years: S.years, user: S.user, settings: S.settings, masters: S.masters, today: S.today, ai: S.ai, urls: S.urls });
  lsSet('year:' + S.user.email + ':' + S.year, { ts: Date.now(), p: packPayload(P) });
}
function ingestBoot(b, quiet) {
  S.version = b.version; S.user = b.user; S.settings = b.settings; S.masters = b.masters; S.years = b.years; S.year = b.year; S.today = b.today; S.ai = b.ai; S.urls = b.urls;
  buildMasterIdx();
  setYear(b.year, b.payload);
  if (b.dv) S.dv[b.year] = b.dv;
  persistBoot();
}

/* ------------------ Helper akses & status kunci bulan -------------------- */
function isAdmin() { return !!(S.user && S.user.isAdmin); }
function hasK() { return isAdmin() || (P && P.subsK.length > 0); }
function canK(sub) { return !!(P && P.acc[sub] && P.acc[sub].k); }
function locked(b) { return !!(P && P.locks[b - 1] && P.locks[b - 1].locked); }
function defaultMonth() { const y = Number(S.year), t = S.today; return y === t.y ? t.m : (y < t.y ? 12 : 1); }

/* --------------------------- Perhitungan inti ---------------------------- */
/** mode: 'ok' = hanya Terverifikasi (laporan) | 'cnt' = Terverifikasi + Menunggu (validasi sisa) */
function stOk(st, mode) { return mode === 'cnt' ? (st === ST.OK || st === ST.WAIT) : st === ST.OK; }
function realOf(sub, rek, b, mode) { const r = P.rkBy[b + '|' + sub + '|' + rek]; return r && stOk(r.st, mode) ? r.v : 0; }
function realRange(sub, rek, from, to, mode) { let t = 0; for (let b = from; b <= to; b++) t += realOf(sub, rek, b, mode); return t; }
function tgtRange(sub, rek, from, to) { const a = P.aliBy[sub + '|' + rek]; if (!a) return 0; let t = 0; for (let b = from; b <= to; b++) t += a.m[b - 1] || 0; return t; }
function progOf(sub, rek, to) {
  for (let b = to; b >= 1; b--) { const r = P.rfBy[b + '|' + sub + '|' + rek]; if (r && r.st === ST.OK) return r.p; }
  return 0;
}
function paguSub(sub) { return (P.rancBy[sub] || []).reduce((a, r) => a + r.pagu, 0); }
/* ---- Sub Uraian: kunci tanpa beda huruf/spasi; pencarian rincian per rekening ---- */
function skey(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase(); }
function sname(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().substr(0, 150); }
function subsOf(sub, rek) { return P.rsubBy[sub + '|' + rek] || []; }                 // [{nama, key, pagu}]
function paguSubUr(sub, rek, key) { const s = subsOf(sub, rek).find(x => x.key === key); return s ? s.pagu : 0; }
function realOfSubUr(sub, rek, key, b, mode) { const r = P.rksubBy[b + '|' + sub + '|' + rek + '|' + key]; return r && stOk(r.st, mode) ? r.v : 0; }
function realRangeSubUr(sub, rek, key, from, to, mode) { let t = 0; for (let b = from; b <= to; b++) t += realOfSubUr(sub, rek, key, b, mode); return t; }
function tgtSubUr(sub, rek, key, from, to) { const a = P.asubBy[sub + '|' + rek + '|' + key]; if (!a) return 0; let t = 0; for (let b = from; b <= to; b++) t += a.m[b - 1] || 0; return t; }
/** Sudah ada realisasi (≠ 0, status apa pun)? key '' = rekening tanpa sub. Dipakai menjaga data saat hapus/konversi. */
function realisasiAda(sub, rek, key) {
  return key ? P.rksub.some(r => r.sub === sub && r.rek === rek && r.key === key && r.v !== 0)
    : P.rk.some(r => r.sub === sub && r.rek === rek && r.v !== 0);
}
/** Ringkasan satu Sub Kegiatan untuk periode [from..to] */
function subCalc(sub, from, to, mode) {
  const rows = P.rancBy[sub] || [];
  const tot = paguSub(sub);
  const items = rows.map(r => {
    const rk = MI.rek[r.rek];
    const tgtCum = tgtRange(sub, r.rek, 1, to);
    const realPrev = realRange(sub, r.rek, 1, from - 1, mode);
    const realPer = realRange(sub, r.rek, from, to, mode);
    const realCum = realPrev + realPer;
    const prog = progOf(sub, r.rek, to);
    const last = P.rkBy[to + '|' + sub + '|' + r.rek];
    return {
      kode: r.rek, uraian: rk ? rk.UraianRekening : '?', pagu: r.pagu, bobot: tot ? r.pagu / tot : 0,
      tgtPer: tgtRange(sub, r.rek, from, to), tgtCum: tgtCum, realPrev: realPrev, realPer: realPer, realCum: realCum,
      sisa: r.pagu - realCum, pTgt: r.pagu ? tgtCum / r.pagu : 0, pReal: r.pagu ? realCum / r.pagu : 0, prog: prog,
      ket: last && last.st === ST.OK ? last.ket : '',
      subs: subsOf(sub, r.rek).map(sb => {
        const pr = realRangeSubUr(sub, r.rek, sb.key, 1, from - 1, mode), pp = realRangeSubUr(sub, r.rek, sb.key, from, to, mode), tc = tgtSubUr(sub, r.rek, sb.key, 1, to);
        return { nama: sb.nama, key: sb.key, pagu: sb.pagu, tgtCum: tc, realPrev: pr, realPer: pp, realCum: pr + pp, sisa: sb.pagu - pr - pp, pTgt: sb.pagu ? tc / sb.pagu : 0, pReal: sb.pagu ? (pr + pp) / sb.pagu : 0 };
      })
    };
  });
  const s = { sub: sub, pagu: tot, items: items };
  ['tgtPer', 'tgtCum', 'realPrev', 'realPer', 'realCum', 'sisa'].forEach(k => { s[k] = items.reduce((a, i) => a + i[k], 0); });
  s.pTgt = tot ? s.tgtCum / tot : 0; s.pReal = tot ? s.realCum / tot : 0;
  s.fisik = items.reduce((a, i) => a + i.bobot * i.prog, 0); // % (0–100) — Asumsi 1 PRD
  return s;
}
/** Status gabungan realisasi suatu (bulan, sub) */
function monthStatus(b, sub) {
  const rows = (P.ranc ? P.rancBy[sub] || [] : []).map(r => P.rkBy[b + '|' + sub + '|' + r.rek]).filter(Boolean);
  if (!rows.length) return { st: null, note: '', by: '', at: '' };
  const has = s => rows.some(r => r.st === s);
  const st = has(ST.WAIT) ? ST.WAIT : has(ST.NO) ? ST.NO : has(ST.DRAFT) ? ST.DRAFT : ST.OK;
  const ref = rows.find(r => r.st === st) || rows[0];
  return { st: st, note: ref.vnote || '', by: ref.by, at: ref.at, ver: ref.ver, vat: ref.vat };
}
function stBadge(st) {
  if (!st) return '<span class="badge b-gray">Belum diisi</span>';
  const m = {}; m[ST.OK] = 'b-ok'; m[ST.WAIT] = 'b-warn'; m[ST.NO] = 'b-err'; m[ST.DRAFT] = 'b-gray';
  return '<span class="badge ' + (m[st] || 'b-gray') + '">' + esc(st) + '</span>';
}
function aliStatusBadge(st) { return st === 'Sesuai' ? '<span class="badge b-ok">Sesuai</span>' : '<span class="badge b-err">Belum sesuai</span>'; }
function validasiStrict() { return String(S.settings.VALIDASI_REALISASI || 'TOLAK').toUpperCase() !== 'PERINGATAN'; }

/* ------------------------------ Pustaka lazy ----------------------------- */
const LIBS = {};
function loadScript(url) {
  if (LIBS[url]) return LIBS[url];
  LIBS[url] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = url; s.async = true;
    s.onload = () => res(); s.onerror = () => { delete LIBS[url]; rej(new Error('Gagal memuat pustaka: ' + url)); };
    document.head.appendChild(s);
  });
  return LIBS[url];
}
const URL_XLSX = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const URL_H2P = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
async function needXlsx() { if (!window.XLSX) await loadScript(URL_XLSX); return window.XLSX; }
async function needH2P() { if (!window.html2pdf) await loadScript(URL_H2P); return window.html2pdf; }
/** Simpan workbook sebagai unduhan (blob) — aman di iframe. */
function downloadBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
async function saveXlsx(wb, name) {
  const X = await needXlsx();
  const out = X.write(wb, { bookType: 'xlsx', type: 'array' });
  downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
}
async function readXlsxFile(file) {
  const X = await needXlsx();
  const buf = await file.arrayBuffer();
  const wb = X.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return X.utils.sheet_to_json(ws, { defval: '', raw: true });
}
function pickKey(row, names) {
  const keys = Object.keys(row);
  for (const n of names) { const k = keys.find(x => lc(x).replace(/[\s_.]/g, '') === n); if (k !== undefined) return row[k]; }
  return '';
}
/* ===================== Registri aksi / event delegation ==================== */
const ACT = {}, CHG = {}, INP = {}, V = {};
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]');
  if (!t || t.disabled) return;
  const fn = ACT[t.dataset.act];
  if (fn) { if (t.tagName === 'A') e.preventDefault(); fn(t, e); }
});
document.addEventListener('change', e => { const t = e.target.closest('[data-chg]'); if (t && CHG[t.dataset.chg]) CHG[t.dataset.chg](t, e); });
document.addEventListener('input', e => { const t = e.target.closest('[data-inp]'); if (t && INP[t.dataset.inp]) INP[t.dataset.inp](t, e); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (modalCb) closeModal(); closeUserMenu(); closeDrawer(); }
});
ACT.modalBg = (el, e) => { if (e.target === el) closeModal(); };
ACT.closeModal = () => closeModal();

/* ================================ Navigasi ================================ */
const NAV = [
  { sec: 'Utama' },
  { id: 'dashboard', t: 'Dashboard', i: 'layout' },
  { id: 'rencana', t: 'Perencanaan', i: 'calendar' },
  { id: 'realisasi', t: 'Input Realisasi', i: 'edit' },
  { id: 'verifikasi', t: 'Verifikasi', i: 'checkc', k: 1 },
  { sec: 'Pelaporan' },
  { id: 'laporan', t: 'Laporan', i: 'filetext' },
  { id: 'ai', t: 'Analisis AI', i: 'sparkles', k: 1 },
  { id: 'riwayat', t: 'Riwayat Data', i: 'history' },
  { sec: 'Administrasi', admin: 1 },
  { id: 'banding', t: 'Perbandingan Tahun', i: 'bars', admin: 1 },
  { id: 'master', t: 'Master Data', i: 'database', admin: 1 },
  { id: 'pengaturan', t: 'Pengaturan', i: 'sliders', admin: 1 }
];
const TITLES = { dashboard: 'Dashboard', rencana: 'Perencanaan', realisasi: 'Input Realisasi', verifikasi: 'Verifikasi Realisasi', laporan: 'Laporan', ai: 'Analisis AI', riwayat: 'Riwayat Data', banding: 'Perbandingan Antar Tahun', master: 'Master Data', pengaturan: 'Pengaturan' };

function navAllowed(n) { if (n.admin && !isAdmin()) return false; if (n.k && !hasK()) return false; return true; }
function pendingGroups() {
  const g = {};
  if (!P) return [];
  P.rk.forEach(r => { if (r.st === ST.WAIT && canK(r.sub)) g[r.b + '|' + r.sub] = { b: r.b, sub: r.sub, by: r.by, at: r.at }; });
  return Object.keys(g).map(k => g[k]);
}
function buildNav() {
  const pend = pendingGroups().length;
  let html = '', pendingSec = '';
  NAV.forEach(n => {
    if (n.sec) { pendingSec = n.admin && !isAdmin() ? '' : '<div class="nav-sec">' + esc(n.sec) + '</div>'; html += pendingSec; return; }
    if (!navAllowed(n)) return;
    html += '<a href="#" data-act="nav" data-v="' + n.id + '" class="' + (S.view === n.id ? 'active' : '') + '" ' + (S.view === n.id ? 'aria-current="page"' : '') + ' title="' + esc(n.t) + '">' + ic(n.i) + '<span class="t">' + esc(n.t) + '</span>' +
      (n.id === 'verifikasi' && pend ? '<span class="badge-n">' + pend + '</span>' : '') + '</a>';
  });
  $('#nav').innerHTML = html;
}
ACT.nav = el => { go(el.dataset.v); closeDrawer(); };
function go(id, st, fromPop) {
  if (!V[id]) return;
  const n = NAV.find(x => x.id === id);
  if (n && !navAllowed(n)) { toast('Anda tidak memiliki akses ke menu ini.', 'err'); return; }
  if (st) S.vs[id] = Object.assign(S.vs[id] || {}, st);
  S.view = id; ssSet('view', id);
  if (!fromPop) { try { if (location.hash !== '#' + id) history.pushState({ v: id }, '', '#' + id); } catch (e) { /* abaikan */ } }
  $('#top-title').textContent = TITLES[id] || id;
  const kg = n && n.admin ? 'Administrasi' : (['laporan', 'ai', 'riwayat'].indexOf(id) >= 0 ? 'Pelaporan' : 'Utama');
  $('#crumb').textContent = (S.settings.NAMA_INSTANSI || '') + ' · ' + kg;
  buildNav(); render(true);
}
function render(top) {
  if (!S.ready) return;
  const v = $('#view');
  if (!P) { v.innerHTML = skeleton(); return; }
  const y = window.scrollY;
  try { v.innerHTML = V[S.view](); }
  catch (e) { console.error(e); v.innerHTML = '<div class="alert a-err">' + ic('alert') + '<div>Terjadi kesalahan saat menampilkan halaman: ' + esc(e.message) + '</div></div>'; }
  hydrateIcons(v);
  if (V_after[S.view]) V_after[S.view]();
  if (top) window.scrollTo(0, 0); else window.scrollTo(0, y);
}
const V_after = {};
function skeleton() {
  return '<div class="grid g4">' + [1, 2, 3, 4].map(() => '<div class="card kpi"><div class="skel" style="height:12px;width:50%"></div><div class="skel" style="height:28px;width:70%"></div><div class="skel" style="height:10px;width:40%"></div></div>').join('') +
    '</div><div class="card mt16" style="padding:16px"><div class="skel" style="height:240px"></div></div>';
}
function head(title, desc, actions) {
  return '<div class="view-head"><div><h2>' + esc(title) + '</h2>' + (desc ? '<p>' + desc + '</p>' : '') + '</div>' + (actions ? '<div class="flex gap8 wrap">' + actions + '</div>' : '') + '</div>';
}
function emptyState(icon, title, msg) { return '<div class="empty">' + ic(icon) + '<b>' + esc(title) + '</b><span>' + msg + '</span></div>'; }
function vstate(id, def) { return S.vs[id] = Object.assign({}, def, S.vs[id] || {}); }

/* Sidebar */
function isMobile() { return window.innerWidth < 768; }
function isTablet() { return window.innerWidth >= 768 && window.innerWidth < 1024; }
function closeDrawer() { document.body.classList.remove('drawer'); $('#backdrop').classList.add('hidden'); }
ACT.toggleMenu = () => {
  if (isMobile()) { const on = document.body.classList.toggle('drawer'); $('#backdrop').classList.toggle('hidden', !on); }
  else if (isTablet()) document.body.classList.toggle('expanded');
  else { const c = document.body.classList.toggle('collapsed'); lsSet('collapsed', c); }
};
ACT.closeDrawer = closeDrawer;

/* Menu pengguna */
function closeUserMenu() { const m = $('#user-menu'); if (m) { m.classList.add('hidden'); $('#user-btn').setAttribute('aria-expanded', 'false'); } }
ACT.userMenu = (el, e) => {
  e.stopPropagation();
  const m = $('#user-menu'); const open = m.classList.contains('hidden');
  if (open) {
    m.innerHTML = '<div style="padding:10px 12px"><b>' + esc(S.user.nama) + '</b><div class="help">' + esc(S.user.email) + '</div><span class="badge b-info mt8">' + esc(S.user.role) + '</span></div><hr>' +
      '<button data-act="ubahPin" role="menuitem">' + ic('key', 'sm') + 'Ubah PIN</button>' +
      '<button data-act="refreshAll" role="menuitem">' + ic('refresh', 'sm') + 'Muat ulang data</button>' +
      (pwaCanInstall() ? '<button data-act="pwaInstall" role="menuitem">' + ic('download', 'sm') + 'Pasang aplikasi</button>' : '') +
      '<hr><button data-act="logout" role="menuitem">' + ic('logout', 'sm') + 'Keluar</button>';
  }
  m.classList.toggle('hidden', !open); el.setAttribute('aria-expanded', String(open));
};
document.addEventListener('click', e => { if (!e.target.closest('#user-menu') && !e.target.closest('#user-btn')) closeUserMenu(); });
ACT.refreshAll = async () => { closeUserMenu(); await refreshYear(S.year, false, true); toast('Data dimuat ulang.', 'ok'); };
ACT.ubahPin = () => {
  closeUserMenu();
  openModal({
    title: 'Ubah PIN', body: '<form id="pin-form" class="stack"><div class="field"><label for="pn0">PIN lama</label><input class="inp" id="pn0" type="password" autocomplete="current-password"></div>' +
      '<div class="field"><label for="pn1">PIN baru (min. 6 karakter)</label><input class="inp" id="pn1" type="password" autocomplete="new-password"></div>' +
      '<div class="field"><label for="pn2">Ulangi PIN baru</label><input class="inp" id="pn2" type="password" autocomplete="new-password"></div><div id="pn-err" class="err-text"></div></form>',
    foot: '<button class="btn btn-secondary" data-act="closeModal">Batal</button><button class="btn btn-primary" data-act="ubahPinGo"><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>Simpan PIN</button>'
  });
};
ACT.ubahPinGo = async el => {
  const a = $('#pn0').value, b = $('#pn1').value, c = $('#pn2').value, er = $('#pn-err');
  if (b.length < 6) { er.textContent = 'PIN baru minimal 6 karakter.'; return; }
  if (b !== c) { er.textContent = 'Konfirmasi PIN tidak sama.'; return; }
  busyBtn(el, true);
  const r = await api('apiUbahPin', a, b);
  busyBtn(el, false);
  if (r.success) { if (r.data && r.data.token) { S.token = r.data.token; tokSet(S.token, tokRemembered()); } closeModal(); toast('PIN berhasil diubah. Perangkat lain perlu masuk ulang.', 'ok'); } else er.textContent = r.message;
};

/* ============================= Login / Sesi =============================== */
function showOnly(id) { ['boot-splash', 'login', 'setup', 'shell'].forEach(x => { const e = document.getElementById(x); if (e) e.classList.toggle('hidden', x !== id); }); }
function showLogin(msg) {
  S.ready = false; showOnly('login');
  const e = $('#login-err');
  if (msg) { e.innerHTML = ic('alert') + '<div>' + esc(msg) + '</div>'; e.classList.remove('hidden'); } else e.classList.add('hidden');
  const last = lsGet('lastEmail'); if (last && !$('#lg-email').value) $('#lg-email').value = last;
  $('#lg-remember').checked = !!lsGet('remember') || isStandalone();
  pwaRefreshUi();
  renderGoogleBtn();
  setTimeout(() => ($('#lg-email').value ? $('#lg-pin') : $('#lg-email')).focus(), 50);
}
function sesiHabis() {
  S.token = null; tokSet(null);
  showLogin('Sesi Anda berakhir. Silakan masuk kembali.');
}
$('#lg-eye').addEventListener('click', () => { const i = $('#lg-pin'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; });
$('#login-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const email = $('#lg-email').value.trim(), pin = $('#lg-pin').value;
  const er = $('#login-err');
  if (!email || !pin) { er.innerHTML = ic('alert') + '<div>Email dan PIN wajib diisi.</div>'; er.classList.remove('hidden'); return; }
  const btn = $('#lg-btn'); busyBtn(btn, true); er.classList.add('hidden');
  const r = await srv('apiLogin', [email, pin]);
  busyBtn(btn, false);
  if (!r.success) { showLoginErr(r.message || 'Gagal masuk.'); $('#lg-pin').select(); return; }
  $('#lg-pin').value = '';
  finishLogin(r.data);
});
function showLoginErr(m) { const e = $('#login-err'); e.innerHTML = ic('alert') + '<div>' + esc(m) + '</div>'; e.classList.remove('hidden'); }
/** Dipakai bersama oleh login PIN dan login Google: simpan sesi, muat data awal, mulai aplikasi. */
function finishLogin(d) {
  const remember = $('#lg-remember').checked;
  S.token = d.token; tokSet(S.token, remember); lsSet('lastEmail', d.boot.user.email); lsSet('remember', remember);
  ingestBoot(d.boot);
  startApp();
}
ACT.logout = async () => {
  closeUserMenu();
  const t = S.token; S.token = null; tokSet(null);
  if (t) srv('apiLogout', [t]);
  Object.keys(YC).forEach(k => delete YC[k]); P = null; Object.keys(W).forEach(k => delete W[k]); S.dv = {};
  lsPurge();   // data tersimpan di perangkat dihapus saat keluar
  try { google.accounts.id.disableAutoSelect(); } catch (e) { /* GIS belum dimuat */ }
  showLogin();
};

/* ============================ Mulai aplikasi ============================== */
function applyBrand() {
  const nm = S.settings.APP_NAME || 'E-MONEV KEUANGAN';
  $('#side-name').textContent = nm; $('#side-inst').textContent = S.settings.NAMA_INSTANSI || '';
  $('#side-ver').textContent = 'v' + (S.version || '');
  const logo = S.settings.LOGO_URL;
  ['#side-mark', '#login-mark'].forEach(s => { const e = $(s); e.innerHTML = logo ? '<img alt="" src="' + esc(logo) + '">' : 'EM'; });
}
function fillYearSel() {
  const sel = $('#year-sel'); sel.innerHTML = S.years.map(y => '<option value="' + y + '"' + (y === S.year ? ' selected' : '') + '>' + y + '</option>').join('');
}
function startApp() {
  S.ready = true; showOnly('shell');
  if (lsGet('collapsed') && !isMobile()) document.body.classList.add('collapsed');
  applyBrand(); fillYearSel(); hydrateIcons(document);
  $('#avatar').textContent = inisial(S.user.nama); $('#u-name').textContent = S.user.nama; $('#u-role').textContent = S.user.role;
  lsSet('lastEmail', S.user.email);
  const hv = (location.hash || '').slice(1), v = (hv && V[hv]) ? hv : ssGet('view');
  S.view = v && V[v] && navAllowed(NAV.find(n => n.id === v) || {}) ? v : 'dashboard';
  try { history.replaceState({ v: S.view }, '', '#' + S.view); } catch (e) { /* abaikan */ }
  go(S.view, null, true);
  setSync();
  // latar belakang: pustaka Excel, tahun lain, penyegaran berkala
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1500));
  idle(() => { loadScript(URL_XLSX).catch(() => { }); });
  setTimeout(prefetchYears, 2500);
  if (!S._polling) { S._polling = true; schedulePoll(); }
  if (!S._visBound) { S._visBound = true; document.addEventListener('visibilitychange', () => { if (!document.hidden && S.ready && !formDirty()) refreshYear(S.year, true); }); }
  pwaRefreshUi();
}
/* Polling adaptif: 30 dtk saat pengguna aktif, 120 dtk saat diam; berhenti saat tab tersembunyi.
   Server menjawab "unchanged" ringan bila data belum berubah (versi data). */
let lastAct = Date.now();
['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true }));
function schedulePoll() {
  clearTimeout(S._timer);
  S._timer = setTimeout(async () => {
    if (S.ready && !document.hidden && !S.busy && !modalCb && !formDirty()) await refreshYear(S.year, true);
    if (S.ready) schedulePoll(); else S._polling = false;
  }, Date.now() - lastAct < 120000 ? 30000 : 120000);
}
function formDirty() { return Object.keys(W).some(k => W[k] && W[k].dirty); }
async function prefetchYears() {
  if (!S.ready) return;
  const need = S.years.filter(y => y !== S.year && !YC[y]);
  if (!need.length) return;
  const r = await api('apiYears', need);          // semua tahun lain dalam SATU panggilan
  if (r.success) Object.keys(r.data).forEach(y => { if (!YC[y]) setYear(y, r.data[y]); });
}
/** Segarkan payload tahun dari server (stale-while-revalidate). */
async function refreshYear(y, silent, force) {
  const r = await api('apiYear', y, force ? null : (S.dv[y] || null));   // versi terakhir → server dapat menjawab "unchanged"
  if (!r.success) { if (!silent && r.code !== 'AUTH') toast(r.message, 'err'); return false; }
  if (r.unchanged) return true;
  if (r.dv) S.dv[y] = r.dv;
  const sig = JSON.stringify(r.data);
  const cur = YC[y];
  if (cur && cur._sig === sig) return true;
  const o = setYear(y, r.data, sig);
  if (S.user) lsSet('year:' + S.user.email + ':' + y, { ts: Date.now(), p: r.data });
  if (String(y) === String(S.year)) { P = o; if (!formDirty() && !modalCb) { buildNav(); render(); } else buildNav(); }
  return true;
}
async function switchYear(y) {
  if (y === S.year) return;
  S.year = y; buildMasterIdx(); Object.keys(W).forEach(k => { if (W[k] && !W[k].dirty) delete W[k]; });
  if (YC[y]) { P = YC[y]; buildNav(); render(true); refreshYear(y, true); return; }
  const c = S.user && lsGet('year:' + S.user.email + ':' + y);
  if (c && c.p) { setYear(y, c.p); P = YC[y]; buildNav(); render(true); }
  else { P = null; render(true); }
  const ok = await refreshYear(y, true);
  if (!ok && !P) toast('Gagal memuat data tahun ' + y + '.', 'err');
}
CHG.year = el => switchYear(el.value);
$('#year-sel').dataset.chg = 'year';

/* ============================== Chart SVG ================================= */
const C_NAVY = '#1E3A5F', C_GOLD = '#F5A623', C_OK = '#16A34A', C_WARN = '#F59E0B', C_ERR = '#DC2626', C_GRAY = '#CBD5E1', C_INFO = '#2563EB';
function niceMax(v) { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
/** Kombinasi: batang (rencana vs realisasi bulanan) + garis (% kumulatif terhadap pagu). */
function chartCombo(d) {
  const W_ = 640, H_ = 260, L = 48, R = 40, T = 14, B = 30, iw = W_ - L - R, ih = H_ - T - B;
  const mx = niceMax(Math.max.apply(null, d.tgt.concat(d.real, [1])));
  const gw = iw / 12, bw = Math.min(16, gw / 3);
  let s = '<svg class="chart" viewBox="0 0 ' + W_ + ' ' + H_ + '" role="img" aria-label="Grafik rencana kas dan realisasi bulanan serta persentase kumulatif">';
  for (let i = 0; i <= 4; i++) {
    const y = T + ih - ih * i / 4;
    s += '<line x1="' + L + '" x2="' + (W_ - R) + '" y1="' + y + '" y2="' + y + '" stroke="#E2E8F0"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + short(mx * i / 4) + '</text>';
    s += '<text x="' + (W_ - R + 6) + '" y="' + (y + 4) + '">' + (i * 25) + '%</text>';
  }
  const pts = [];
  for (let m = 0; m < 12; m++) {
    const cx = L + gw * m + gw / 2;
    const ht = ih * d.tgt[m] / mx, hr = ih * d.real[m] / mx;
    s += '<rect x="' + (cx - bw - 1) + '" y="' + (T + ih - ht) + '" width="' + bw + '" height="' + ht + '" rx="3" fill="' + C_GOLD + '"><title>' + BLN[m] + ' rencana: ' + rp(d.tgt[m]) + '</title></rect>';
    s += '<rect x="' + (cx + 1) + '" y="' + (T + ih - hr) + '" width="' + bw + '" height="' + hr + '" rx="3" fill="' + C_NAVY + '"><title>' + BLN[m] + ' realisasi: ' + rp(d.real[m]) + '</title></rect>';
    s += '<text x="' + cx + '" y="' + (H_ - 10) + '" text-anchor="middle">' + BLN[m] + '</text>';
    if (m + 1 <= d.to) pts.push([cx, T + ih - ih * Math.min(1, d.cum[m])]);
  }
  if (pts.length) {
    s += '<polyline fill="none" stroke="' + C_OK + '" stroke-width="2.5" stroke-linejoin="round" points="' + pts.map(p => p[0] + ',' + p[1]).join(' ') + '"/>';
    pts.forEach((p, i) => { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" fill="#fff" stroke="' + C_OK + '" stroke-width="2"><title>' + BLN[i] + ' kumulatif: ' + pct(d.cum[i]) + '</title></circle>'; });
  }
  return s + '</svg><div class="legend"><span><i style="background:' + C_GOLD + '"></i>Rencana kas</span><span><i style="background:' + C_NAVY + '"></i>Realisasi</span><span><i style="background:' + C_OK + ';border-radius:50%"></i>% kumulatif realisasi / pagu</span></div>';
}
function chartDonut(parts, centerTop, centerSub) {
  const tot = parts.reduce((a, p) => a + p.v, 0) || 1, R = 60, r = 40, cx = 70, cy = 70;
  let a0 = -Math.PI / 2, s = '<svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="' + esc(centerTop + ' ' + centerSub) + '">';
  if (parts.filter(p => p.v > 0).length === 1) {
    const p = parts.find(q => q.v > 0);
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + ((R + r) / 2) + '" fill="none" stroke="' + p.c + '" stroke-width="' + (R - r) + '"/>';
  } else parts.forEach(p => {
    if (p.v <= 0) return;
    const a1 = a0 + Math.PI * 2 * p.v / tot, big = a1 - a0 > Math.PI ? 1 : 0;
    const x0 = cx + R * Math.cos(a0), y0 = cy + R * Math.sin(a0), x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
    const x2 = cx + r * Math.cos(a1), y2 = cy + r * Math.sin(a1), x3 = cx + r * Math.cos(a0), y3 = cy + r * Math.sin(a0);
    s += '<path d="M' + x0 + ' ' + y0 + ' A' + R + ' ' + R + ' 0 ' + big + ' 1 ' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 + ' A' + r + ' ' + r + ' 0 ' + big + ' 0 ' + x3 + ' ' + y3 + ' Z" fill="' + p.c + '"><title>' + esc(p.l) + ': ' + rp(p.v) + '</title></path>';
    a0 = a1;
  });
  if (!parts.some(p => p.v > 0)) s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + ((R + r) / 2) + '" fill="none" stroke="#E8EDF4" stroke-width="' + (R - r) + '"/>';
  s += '<text x="70" y="68" text-anchor="middle" style="font-size:15px;font-weight:700;fill:#1A1A2E">' + esc(centerTop) + '</text><text x="70" y="86" text-anchor="middle" style="font-size:11px">' + esc(centerSub) + '</text></svg>';
  return s;
}
/** Grafik batang/garis sederhana untuk perbandingan: series [{name,color,vals}], labels, optional line (vals 0–1) */
function chartBars(labels, series, lineVals, lineName) {
  const W_ = 640, H_ = 260, L = 52, R = lineVals ? 40 : 14, T = 14, B = 30, iw = W_ - L - R, ih = H_ - T - B;
  const mx = niceMax(Math.max.apply(null, [1].concat.apply([], series.map(x => x.vals))));
  const gw = iw / labels.length, n = series.length, bw = Math.min(28, gw / (n + 1));
  let s = '<svg class="chart" viewBox="0 0 ' + W_ + ' ' + H_ + '" role="img" aria-label="Grafik perbandingan">';
  for (let i = 0; i <= 4; i++) { const y = T + ih - ih * i / 4; s += '<line x1="' + L + '" x2="' + (W_ - R) + '" y1="' + y + '" y2="' + y + '" stroke="#E2E8F0"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + short(mx * i / 4) + '</text>'; if (lineVals) s += '<text x="' + (W_ - R + 6) + '" y="' + (y + 4) + '">' + (i * 25) + '%</text>'; }
  const pts = [];
  labels.forEach((lb, i) => {
    const cx = L + gw * i + gw / 2, x0 = cx - (n * bw + (n - 1) * 3) / 2;
    series.forEach((se, j) => { const h = ih * se.vals[i] / mx; s += '<rect x="' + (x0 + j * (bw + 3)) + '" y="' + (T + ih - h) + '" width="' + bw + '" height="' + h + '" rx="3" fill="' + se.color + '"><title>' + esc(lb) + ' · ' + esc(se.name) + ': ' + rp(se.vals[i]) + '</title></rect>'; });
    s += '<text x="' + cx + '" y="' + (H_ - 10) + '" text-anchor="middle">' + esc(lb) + '</text>';
    if (lineVals) pts.push([cx, T + ih - ih * Math.min(1, lineVals[i])]);
  });
  if (lineVals && pts.length) {
    s += '<polyline fill="none" stroke="' + C_OK + '" stroke-width="2.5" points="' + pts.map(p => p.join(',')).join(' ') + '"/>';
    pts.forEach((p, i) => { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" fill="#fff" stroke="' + C_OK + '" stroke-width="2"><title>' + esc(labels[i]) + ' · ' + esc(lineName) + ': ' + pct(lineVals[i]) + '</title></circle>'; });
  }
  s += '</svg><div class="legend">' + series.map(x => '<span><i style="background:' + x.color + '"></i>' + esc(x.name) + '</span>').join('') + (lineVals ? '<span><i style="background:' + C_OK + ';border-radius:50%"></i>' + esc(lineName) + '</span>' : '') + '</div>';
  return s;
}
function progBar(real, tgt, cls) {
  const w = Math.max(0, Math.min(1, real)) * 100, tg = Math.max(0, Math.min(1, tgt)) * 100;
  const c = cls || (real > 1.0001 ? 'err' : (tgt > 0 && real < tgt * 0.9 ? 'warn' : 'ok'));
  return '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(w) + '"><i class="' + c + '" style="width:' + w + '%"></i>' + (tgt > 0 ? '<b style="left:calc(' + tg + '% - 1px)" title="Target ' + pct(tgt) + '"></b>' : '') + '</div>';
}

/* =============================== DASHBOARD ================================ */
function dashData(subs, to) {
  const tgt = Array(12).fill(0), real = Array(12).fill(0);
  let pagu = 0, tgtCum = 0, realCum = 0, fisikW = 0;
  const per = [];
  subs.forEach(sub => {
    const c = subCalc(sub, 1, to, 'ok');
    pagu += c.pagu; tgtCum += c.tgtCum; realCum += c.realCum; fisikW += c.fisik * c.pagu;
    per.push(c);
    (P.rancBy[sub] || []).forEach(r => { for (let m = 1; m <= 12; m++) { tgt[m - 1] += tgtRange(sub, r.rek, m, m); real[m - 1] += realOf(sub, r.rek, m, 'ok'); } });
  });
  let c = 0; const cum = real.map(v => { c += v; return pagu ? c / pagu : 0; });
  return { pagu: pagu, tgtCum: tgtCum, realCum: realCum, fisik: pagu ? fisikW / pagu : 0, tgt: tgt, real: real, cum: cum, per: per, to: to };
}
function alertsList(subs) {
  const out = [];
  const pend = pendingGroups().filter(g => subs.indexOf(g.sub) >= 0);
  if (pend.length) out.push({ t: 'warn', i: 'clock', msg: '<b>' + pend.length + ' laporan realisasi</b> menunggu verifikasi Anda.', v: 'verifikasi' });
  const ditolak = {}; P.rk.forEach(r => { if (r.st === ST.NO && subs.indexOf(r.sub) >= 0 && !canK(r.sub)) ditolak[r.b + '|' + r.sub] = r; });
  Object.keys(ditolak).forEach(k => { const r = ditolak[k]; out.push({ t: 'err', i: 'alert', msg: 'Realisasi <b>' + BLN_FULL[r.b - 1] + '</b> — ' + esc(subLabel(r.sub)) + ' ditolak: “' + esc(r.vnote) + '”. Perbaiki lalu kirim ulang.', v: 'realisasi', st: { sub: r.sub, bulan: r.b } }); });
  const nowM = Number(S.year) === S.today.y ? S.today.m : (Number(S.year) < S.today.y ? 12 : 0);
  subs.forEach(sub => {
    if (!(P.acc[sub].o || P.acc[sub].k) || !(P.rancBy[sub] || []).length) return;
    for (let b = Math.max(1, nowM - 1); b <= nowM; b++) {
      if (locked(b)) continue;
      const ms = monthStatus(b, sub);
      const planned = (P.rancBy[sub] || []).some(r => tgtRange(sub, r.rek, b, b) > 0);
      if (!ms.st && planned) out.push({ t: 'info', i: 'edit', msg: 'Realisasi <b>' + BLN_FULL[b - 1] + '</b> untuk ' + esc(subLabel(sub)) + ' belum diisi.', v: 'realisasi', st: { sub: sub, bulan: b } });
      if (ms.st === ST.DRAFT) out.push({ t: 'info', i: 'save', msg: 'Draft realisasi <b>' + BLN_FULL[b - 1] + '</b> — ' + esc(subLabel(sub)) + ' belum dikirim.', v: 'realisasi', st: { sub: sub, bulan: b } });
    }
  });
  subs.forEach(sub => {
    if (!canK(sub)) return;
    const bad = (P.rancBy[sub] || []).filter(r => { const a = P.aliBy[sub + '|' + r.rek]; return !a || a.st !== 'Sesuai'; });
    if (bad.length) out.push({ t: 'warn', i: 'alert', msg: 'Aliran kas ' + esc(subLabel(sub)) + ': <b>' + bad.length + ' rekening</b> belum sesuai pagu.', v: 'rencana', st: { sub: sub, tab: 'aliran' } });
    if (!(P.rancBy[sub] || []).length) out.push({ t: 'info', i: 'calendar', msg: 'Rancangan kegiatan ' + esc(subLabel(sub)) + ' belum diisi.', v: 'rencana', st: { sub: sub, tab: 'rancangan' } });
  });
  return out.slice(0, 8);
}
V.dashboard = function () {
  const st = vstate('dashboard', { sub: '', to: defaultMonth() });
  if (st.to < 1 || st.to > 12) st.to = defaultMonth();
  const subs = st.sub ? [st.sub] : P.subs;
  if (!P.subs.length) return head('Dashboard', 'Ringkasan monitoring keuangan tahun ' + esc(S.year)) + '<div class="card">' + emptyState('inbox', 'Belum ada Sub Kegiatan yang ditugaskan', isAdmin() ? 'Lengkapi Master Data dan penugasan terlebih dahulu.' : 'Hubungi Super Admin untuk mendapat penugasan Sub Kegiatan.') + '</div>';
  const d = dashData(subs, st.to);
  const sisa = d.pagu - d.realCum;
  const rasio = d.tgtCum > 0 ? d.realCum / d.tgtCum : 0;
  const pend = pendingGroups().filter(g => subs.indexOf(g.sub) >= 0).length;
  const aliBad = subs.reduce((a, s) => a + (canK(s) ? (P.rancBy[s] || []).filter(r => { const x = P.aliBy[s + '|' + r.rek]; return !x || x.st !== 'Sesuai'; }).length : 0), 0);
  const kpi = (cls, ico, l, v, sub) => '<div class="card kpi ' + cls + '"><span class="ico">' + ic(ico) + '</span><div class="l">' + l + '</div><div class="v">' + v + '</div><div class="s">' + sub + '</div></div>';
  const devBadge = d.tgtCum > 0 ? (rasio >= 0.9 && rasio <= 1.1 ? '<span class="badge b-ok">Sesuai rencana</span>' : rasio < 0.9 ? '<span class="badge b-warn">Di bawah rencana</span>' : '<span class="badge b-info">Di atas rencana</span>') : '';
  const alerts = alertsList(subs);
  let h = head('Dashboard', 'Ringkasan monitoring keuangan <b>' + esc(S.year) + '</b> · data terverifikasi s.d. ' + BLN_FULL[st.to - 1],
    '<div class="field" style="margin:0;min-width:200px"><label class="sr-only" for="d-sub">Sub Kegiatan</label><select class="sel" id="d-sub" data-chg="dashSub"><option value="">Semua Sub Kegiatan</option>' + P.subs.map(k => '<option value="' + esc(k) + '"' + (k === st.sub ? ' selected' : '') + '>' + esc(subLabel(k)) + '</option>').join('') + '</select></div>' +
    '<div class="field" style="margin:0;min-width:130px"><label class="sr-only" for="d-to">s.d. bulan</label><select class="sel" id="d-to" data-chg="dashTo">' + BLN_FULL.map((b, i) => '<option value="' + (i + 1) + '"' + (i + 1 === st.to ? ' selected' : '') + '>s.d. ' + b + '</option>').join('') + '</select></div>');
  h += '<div class="grid g4">' +
    kpi('', 'wallet', 'Total Pagu', rp(d.pagu), P.subs.length ? subs.length + ' Sub Kegiatan' : '') +
    kpi('gold', 'target', 'Rencana Kas s.d. ' + BLN[st.to - 1], rp(d.tgtCum), pct(d.pagu ? d.tgtCum / d.pagu : 0) + ' dari pagu') +
    kpi('ok', 'trend', 'Realisasi s.d. ' + BLN[st.to - 1], rp(d.realCum), pct(d.pagu ? d.realCum / d.pagu : 0) + ' dari pagu ' + devBadge) +
    kpi('', 'archive', 'Sisa Anggaran', '<span class="' + (sisa < 0 ? 'neg' : '') + '">' + rp(sisa) + '</span>', pct(d.pagu ? sisa / d.pagu : 0) + ' dari pagu') +
    kpi('ok', 'shield', 'Capaian Fisik (terbobot)', pct100(d.fisik), 'Berdasarkan progres terverifikasi') +
    kpi('', 'bars', 'Serapan vs Rencana', d.tgtCum > 0 ? pct(rasio) : '—', 'Realisasi ÷ rencana kas kumulatif') +
    kpi(pend ? 'warn' : '', 'clock', 'Menunggu Verifikasi', String(pend), pend ? '<a href="#" data-act="nav" data-v="verifikasi">Tinjau sekarang</a>' : 'Tidak ada antrean') +
    kpi(aliBad ? 'warn' : 'ok', 'layers', 'Aliran Kas Belum Sesuai', String(aliBad), aliBad ? 'rekening perlu disesuaikan' : 'Semua sesuai pagu') +
    '</div>';
  h += '<div class="g-main mt16"><div class="card"><div class="card-h"><h3>Rencana vs Realisasi Bulanan</h3><span class="sub">Rupiah · garis = % kumulatif realisasi terhadap pagu</span></div><div class="card-b">' + chartCombo(d) + '</div></div>';
  const parts = [{ v: Math.max(0, Math.min(d.realCum, d.pagu)), c: C_NAVY, l: 'Terealisasi' }, { v: Math.max(0, sisa), c: C_GRAY, l: 'Sisa' }];
  h += '<div class="card"><div class="card-h"><h3>Serapan Anggaran</h3></div><div class="card-b"><div class="donut-wrap">' + chartDonut(parts, pct(d.pagu ? d.realCum / d.pagu : 0), 'terserap') +
    '<div class="stack"><div><span class="lbl">Terealisasi</span><div class="b tnum">' + rp(d.realCum) + '</div></div><div><span class="lbl">Sisa</span><div class="b tnum">' + rp(sisa) + '</div></div></div></div></div></div></div>';
  h += '<div class="g-main mt16"><div class="card"><div class="card-h"><h3>Serapan per Sub Kegiatan</h3><span class="sub">Garis emas = target kumulatif</span></div><div class="card-b">' +
    (d.per.length ? d.per.map(c => '<div class="bar-row"><div class="nm" title="' + esc(subLabel(c.sub)) + '"><span class="code">' + esc(c.sub) + '</span> ' + esc((MI.sub[c.sub] || {}).NamaSubKegiatan || '') + '</div>' + progBar(c.pReal, c.pTgt) + '<div class="pc">' + pct(c.pReal) + '</div></div>').join('') : emptyState('inbox', 'Tidak ada data', '')) +
    '</div></div><div class="stack"><div class="card"><div class="card-h"><h3>Perlu Perhatian</h3></div><div class="card-b stack">' +
    (alerts.length ? alerts.map((a, i) => '<button class="alert a-' + (a.t === 'warn' ? 'warn' : a.t === 'err' ? 'err' : 'info') + '" style="text-align:left;width:100%" data-act="alertGo" data-i="' + i + '">' + ic(a.i) + '<div>' + a.msg + '</div></button>').join('') : '<div class="alert a-ok">' + ic('check') + '<div>Tidak ada hal yang perlu ditindaklanjuti.</div></div>') +
    '</div></div><div class="card"><div class="card-h"><h3>Status Kunci Bulan</h3></div><div class="card-b"><div class="lockstrip">' +
    P.locks.map((l, i) => '<div class="lk ' + (l.locked ? 'c' : 'o') + '" title="' + (l.locked ? 'Terkunci' : 'Terbuka') + (l.alasan ? ' — ' + esc(l.alasan) : '') + '">' + BLN[i] + '<small>' + (l.locked ? 'Terkunci' : 'Terbuka') + '</small></div>').join('') +
    '</div></div></div></div></div>';
  S._alerts = alerts;
  return h;
};
CHG.dashSub = el => { S.vs.dashboard.sub = el.value; render(); };
CHG.dashTo = el => { S.vs.dashboard.to = Number(el.value); render(); };
ACT.alertGo = el => { const a = (S._alerts || [])[Number(el.dataset.i)]; if (a) go(a.v, a.st); };
/* ===================== Helper umum form & Excel =========================== */
function getW(key, init) { if (!W[key]) W[key] = Object.assign({ dirty: false }, init()); return W[key]; }
function dropW(prefix) { Object.keys(W).forEach(k => { if (k.indexOf(prefix) === 0) delete W[k]; }); }
function nowIsoLocal() { const d = new Date(), z = n => ('0' + n).slice(-2); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds()); }
async function xlsxDownload(sheets, filename) {
  const X = await needXlsx(); const wb = X.utils.book_new();
  sheets.forEach(s => { const ws = X.utils.aoa_to_sheet(s.aoa); if (s.cols) ws['!cols'] = s.cols.map(w => ({ wch: w })); X.utils.book_append_sheet(wb, ws, s.name.substr(0, 31)); });
  await saveXlsx(wb, filename);
}
function slug(s) { return String(s).replace(/[^\w\-]+/g, '_').replace(/_+/g, '_').substr(0, 60); }
function applySliceRancAli(sub, data) {
  const u = unpack({ rancangan: data.rancangan || [], rancSub: data.rancSub || [], aliran: data.aliran || [], aliranSub: data.aliranSub || [] });
  P.ranc = P.ranc.filter(r => r.sub !== sub).concat(u.ranc);
  P.rsub = P.rsub.filter(r => r.sub !== sub).concat(u.rsub);
  P.ali = P.ali.filter(r => r.sub !== sub).concat(u.ali);
  P.asub = P.asub.filter(r => r.sub !== sub).concat(u.asub);
  reindex(P); P._sig = ''; persistYear();
}
function applySliceReal(b, sub, data) {
  const u = unpack({ rk: data.rk || [], rkSub: data.rkSub || [], rf: data.rf || [] });
  P.rk = P.rk.filter(r => !(r.b === b && r.sub === sub)).concat(u.rk);
  P.rksub = P.rksub.filter(r => !(r.b === b && r.sub === sub)).concat(u.rksub);
  P.rf = P.rf.filter(r => !(r.b === b && r.sub === sub)).concat(u.rf);
  reindex(P); P._sig = ''; persistYear();
}
function snapshot() { return { ranc: P.ranc.slice(), rsub: P.rsub.slice(), ali: P.ali.map(a => Object.assign({}, a, { m: a.m.slice() })), asub: P.asub.map(a => Object.assign({}, a, { m: a.m.slice() })), rk: P.rk.slice(), rksub: P.rksub.slice(), rf: P.rf.slice() }; }
function restoreSnap(s) { P.ranc = s.ranc; P.rsub = s.rsub; P.ali = s.ali; P.asub = s.asub; P.rk = s.rk; P.rksub = s.rksub; P.rf = s.rf; reindex(P); }
function subInfoLine(sub) {
  const g = kegOfSub(sub), p = progOfSub(sub), s = MI.sub[sub] || {};
  return '<div class="flex gap8 wrap" style="font-size:12px;color:var(--muted)"><span><b>Program:</b> ' + esc(p ? p.NamaProgram : '-') + '</span><span>·</span><span><b>Kegiatan:</b> ' + esc(g ? g.NamaKegiatan : '-') + '</span>' + (s.Output ? '<span>·</span><span><b>Output:</b> ' + esc(s.Output) + '</span>' : '') + '</div>';
}
function subSelect(id, chg, cur, list) {
  return '<div class="field grow"><label for="' + id + '">Sub Kegiatan</label><select class="sel" id="' + id + '" data-chg="' + chg + '">' + list.map(k => '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(subLabel(k)) + '</option>').join('') + '</select></div>';
}

/* ============================== PERENCANAAN =============================== */
V.rencana = function () {
  const st = vstate('rencana', { tab: 'rancangan', sub: '' });
  if (!P.subs.length) return head('Perencanaan', 'Rancangan kegiatan, aliran kas, dan target kinerja') + '<div class="card">' + emptyState('inbox', 'Belum ada Sub Kegiatan', 'Hubungi Super Admin untuk mendapat penugasan.') + '</div>';
  if (!st.sub || P.subs.indexOf(st.sub) < 0) st.sub = P.subsK[0] || P.subs[0];
  const tabs = [['rancangan', 'Rancangan Kegiatan'], ['aliran', 'Aliran Kas'], ['target', 'Target Kinerja'], ['total', 'Persentase Total']];
  let h = head('Perencanaan ' + S.year, 'Rancangan kegiatan, aliran kas Jan–Des, dan target kinerja otomatis.');
  h += '<div class="tabs" role="tablist">' + tabs.map(t => '<button class="tab ' + (st.tab === t[0] ? 'active' : '') + '" role="tab" aria-selected="' + (st.tab === t[0]) + '" data-act="rTab" data-t="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';
  if (st.tab !== 'total') h += '<div class="filters">' + subSelect('r-sub', 'rSub', st.sub, P.subs) + '</div>';
  h += (st.tab === 'rancangan' ? rencanaRancangan(st) : st.tab === 'aliran' ? rencanaAliran(st) : st.tab === 'target' ? rencanaTarget(st) : rencanaTotal());
  return h;
};
ACT.rTab = el => { S.vs.rencana.tab = el.dataset.t; render(); };
CHG.rSub = el => { S.vs.rencana.sub = el.value; render(); };

/* ---- a. Rancangan kegiatan (dengan Sub Uraian) ---- */
/* Satu rekening boleh dirinci menjadi Sub Uraian (nama + pagu). Bila ada sub, pagu rekening = jumlah pagu sub
   (otomatis, tidak bisa diisi manual). Model baris: { rek, pagu, subs: [{nama, pagu}] } — subs kosong = tanpa sub. */
function rancModel(sub) {
  return getW('ranc|' + S.year + '|' + sub, () => ({
    rows: (P.rancBy[sub] || []).map(r => {
      const ss = subsOf(sub, r.rek);
      return { rek: r.rek, pagu: r.pagu, subs: ss.map(s => ({ nama: s.nama, pagu: s.pagu })) };
    })
  }));
}
function rowPagu(r) { return r.subs && r.subs.length ? rnd2(r.subs.reduce((a, s) => a + num(s.pagu), 0)) : num(r.pagu); }
function rancTotal(w) { return w.rows.reduce((a, r) => a + rowPagu(r), 0); }
function rancRows(w, ed) { return w.rows.map((r, i) => rancRow(r, i, ed) + r.subs.map((s, j) => rancSubRow(r, i, s, j, ed)).join('')).join(''); }
function rencanaRancangan(st) {
  const sub = st.sub, w = rancModel(sub), ed = canK(sub), tot = rancTotal(w);
  let h = '<datalist id="dl-rek">' + S.masters.rekening.map(r => '<option value="' + esc(r.NomorRekening) + '">' + esc(r.UraianRekening) + '</option>').join('') + '</datalist>';
  h += '<div class="card"><div class="card-h"><div><h3>' + esc(subLabel(sub)) + '</h3>' + subInfoLine(sub) + '</div><div class="flex gap8 wrap">' +
    (ed ? '<button class="btn btn-secondary btn-sm" data-act="rancTpl">' + ic('download', 'sm') + 'Template Excel</button><button class="btn btn-secondary btn-sm" data-act="rancUp">' + ic('upload', 'sm') + 'Unggah Excel</button><input type="file" id="f-ranc" accept=".xlsx,.xls,.csv" class="hidden" data-chg="rancFile">' : '') +
    '</div></div>';
  if (!ed) h += '<div class="card-b"><div class="alert a-info">' + ic('info') + '<div>Anda hanya dapat melihat rancangan. Perubahan dilakukan oleh Ketua Tim atau Super Admin.</div></div></div>';
  else h += '<div class="card-b" style="padding-bottom:0"><div class="help">Rekening dapat dirinci dengan tombol <b>+ Sub Uraian</b>. Bila ada sub uraian, pagu rekening otomatis menjadi jumlah pagu sub.</div></div>';
  h += '<div class="tbl-wrap"><table class="t"><thead><tr><th style="width:48px">No</th><th style="min-width:170px">Kode Rekening</th><th style="min-width:260px">Uraian Rekening / Sub Uraian</th><th class="n" style="min-width:170px">Pagu (Rp)</th>' + (ed ? '<th style="width:176px"></th>' : '') + '</tr></thead><tbody id="ranc-body">' +
    (w.rows.length ? rancRows(w, ed) : '<tr><td colspan="5">' + emptyState('inbox', 'Belum ada rekening', ed ? 'Klik “Tambah Rekening” atau unggah Excel.' : 'Rancangan belum diisi.') + '</td></tr>') +
    '</tbody><tfoot><tr class="tot"><td></td><td colspan="2">Total Pagu Sub Kegiatan</td><td class="n" id="ranc-tot">' + fmt(tot) + '</td>' + (ed ? '<td></td>' : '') + '</tr></tfoot></table></div>';
  if (ed) h += '<div class="card-b flex gap8 wrap between"><button class="btn btn-secondary" data-act="rancAdd">' + ic('plus', 'sm') + 'Tambah Rekening</button><div class="flex gap8 wrap">' +
    '<button class="btn btn-secondary" data-act="rancReset"' + (w.dirty ? '' : ' disabled') + '>Batalkan Perubahan</button><button class="btn btn-primary" data-act="rancSave" id="ranc-save"' + (w.dirty ? '' : ' disabled') + '><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>' + ic('save', 'sm') + 'Simpan Rancangan</button></div></div>';
  return h + '</div>';
}
function rancRow(r, i, ed) {
  const m = MI.rek[r.rek], has = r.subs.length > 0;
  return '<tr class="' + (has ? 'row-par' : '') + '" data-i="' + i + '"><td>' + (i + 1) + '</td><td>' + (ed ? '<input class="inp txt tnum" list="dl-rek" value="' + esc(r.rek) + '" data-inp="rancRek" data-i="' + i + '" placeholder="mis. 01.01" aria-label="Kode rekening baris ' + (i + 1) + '">' : '<span class="code">' + esc(r.rek) + '</span>') + '</td>' +
    '<td id="ru-' + i + '">' + (m ? esc(m.UraianRekening) : (r.rek ? '<span class="neg">Kode tidak ada di Master Data</span>' : '<span class="muted">—</span>')) + (has ? ' <span class="badge b-info" id="rb-' + i + '">' + r.subs.length + ' sub uraian</span>' : '') + '</td>' +
    '<td class="n" id="rp-' + i + '">' + (has || !ed ? '<b class="tnum">' + fmt(rowPagu(r)) + '</b>' + (has && ed ? '<div class="help">otomatis = jumlah sub</div>' : '') : '<input class="inp n" inputmode="decimal" value="' + (r.pagu ? fmt(r.pagu) : '') + '" data-inp="rancPagu" data-chg="rancPaguFmt" data-i="' + i + '" placeholder="0" aria-label="Pagu baris ' + (i + 1) + '">') + '</td>' +
    (ed ? '<td><div class="flex gap8" style="justify-content:flex-end"><button class="btn btn-secondary btn-sm" data-act="rancSubAdd" data-i="' + i + '" title="Tambah Sub Uraian pada rekening ini" aria-label="Tambah sub uraian baris ' + (i + 1) + '">' + ic('plus', 'sm') + 'Sub Uraian</button><button class="btn btn-ghost btn-icon" data-act="rancDel" data-i="' + i + '" aria-label="Hapus baris ' + (i + 1) + '">' + ic('trash', 'sm') + '</button></div></td>' : '') + '</tr>';
}
function rancSubRow(r, i, s, j, ed) {
  const ada = s.nama && realisasiAda(S.vs.rencana.sub, r.rek, skey(s.nama));
  return '<tr class="row-sub" data-i="' + i + '" data-j="' + j + '"><td></td><td colspan="2"><div class="sub-ind"><span aria-hidden="true">↳</span>' +
    (ed ? '<input class="inp txt" value="' + esc(s.nama) + '" maxlength="150" data-inp="rancSubNama" data-i="' + i + '" data-j="' + j + '" placeholder="Nama sub uraian" aria-label="Nama sub uraian ' + (j + 1) + ' rekening ' + esc(r.rek) + '">' : esc(s.nama)) + (ada ? ' <span class="badge b-gray" title="Sudah ada realisasi">' + ic('lock', 'sm') + '</span>' : '') + '</div></td>' +
    '<td class="n">' + (ed ? '<input class="inp n" inputmode="decimal" value="' + (s.pagu ? fmt(s.pagu) : '') + '" data-inp="rancSubPagu" data-chg="rancSubPaguFmt" data-i="' + i + '" data-j="' + j + '" placeholder="0" aria-label="Pagu sub uraian ' + (j + 1) + ' rekening ' + esc(r.rek) + '">' : fmt(s.pagu)) + '</td>' +
    (ed ? '<td><div class="flex" style="justify-content:flex-end"><button class="btn btn-ghost btn-icon" data-act="rancSubDel" data-i="' + i + '" data-j="' + j + '" ' + (ada ? 'disabled title="Sudah ada realisasi — tidak dapat dihapus"' : 'title="Hapus sub uraian"') + ' aria-label="Hapus sub uraian ' + (j + 1) + '">' + ic('trash', 'sm') + '</button></div></td>' : '') + '</tr>';
}
function rancTouch() { const w = rancModel(S.vs.rencana.sub); w.dirty = true; const b = $('#ranc-save'); if (b) b.disabled = false; const r = $('[data-act=rancReset]'); if (r) r.disabled = false; $('#ranc-tot').textContent = fmt(rancTotal(w)); }
INP.rancRek = el => {
  const w = rancModel(S.vs.rencana.sub), i = Number(el.dataset.i); w.rows[i].rek = el.value.trim();
  const m = MI.rek[w.rows[i].rek]; const u = $('#ru-' + i); const bd = $('#rb-' + i);
  u.innerHTML = (m ? esc(m.UraianRekening) : '<span class="neg">Kode tidak ada di Master Data</span>') + (bd ? ' ' + bd.outerHTML : '');
  el.classList.toggle('bad', !m); rancTouch();
};
INP.rancPagu = el => { const w = rancModel(S.vs.rencana.sub); w.rows[Number(el.dataset.i)].pagu = parseNum(el.value); rancTouch(); };
CHG.rancPaguFmt = el => { const w = rancModel(S.vs.rencana.sub), r = w.rows[Number(el.dataset.i)]; el.value = r.pagu ? fmt(r.pagu) : ''; };
INP.rancSubNama = el => { const w = rancModel(S.vs.rencana.sub); w.rows[Number(el.dataset.i)].subs[Number(el.dataset.j)].nama = el.value; rancTouch(); };
INP.rancSubPagu = el => {
  const w = rancModel(S.vs.rencana.sub), i = Number(el.dataset.i), r = w.rows[i];
  r.subs[Number(el.dataset.j)].pagu = parseNum(el.value);
  const c = $('#rp-' + i + ' b'); if (c) c.textContent = fmt(rowPagu(r));   // pagu rekening mengikuti jumlah sub
  rancTouch();
};
CHG.rancSubPaguFmt = el => { const w = rancModel(S.vs.rencana.sub), s = w.rows[Number(el.dataset.i)].subs[Number(el.dataset.j)]; el.value = s.pagu ? fmt(s.pagu) : ''; };
ACT.rancAdd = () => { const w = rancModel(S.vs.rencana.sub); w.rows.push({ rek: '', pagu: 0, subs: [] }); w.dirty = true; render(); const ins = $$('#ranc-body input[data-inp=rancRek]'); if (ins.length) ins[ins.length - 1].focus(); };
ACT.rancDel = el => { const w = rancModel(S.vs.rencana.sub); w.rows.splice(Number(el.dataset.i), 1); w.dirty = true; render(); };
ACT.rancSubAdd = el => {
  const sub = S.vs.rencana.sub, w = rancModel(sub), i = Number(el.dataset.i), r = w.rows[i];
  if (!r.subs.length) {
    // rekening tanpa sub → tidak boleh bila sudah ada realisasi (sama dengan aturan server)
    if (r.rek && realisasiAda(sub, r.rek, '')) { toast('Rekening ' + r.rek + ' sudah memiliki realisasi tanpa sub uraian, sehingga belum bisa diberi sub uraian.', 'err', 7000); return; }
    r.subs.push({ nama: '', pagu: num(r.pagu) }); r.pagu = 0;     // pagu rekening dipindahkan ke sub pertama
  } else r.subs.push({ nama: '', pagu: 0 });
  w.dirty = true; render();
  const ins = $$('#ranc-body tr[data-i="' + i + '"] input[data-inp=rancSubNama]'); if (ins.length) ins[ins.length - 1].focus();
};
ACT.rancSubDel = el => {
  const sub = S.vs.rencana.sub, w = rancModel(sub), i = Number(el.dataset.i), j = Number(el.dataset.j), r = w.rows[i], s = r.subs[j];
  if (s.nama && realisasiAda(sub, r.rek, skey(s.nama))) { toast('Sub uraian “' + s.nama + '” sudah memiliki realisasi dan tidak dapat dihapus.', 'err', 6000); return; }
  r.subs.splice(j, 1);
  if (!r.subs.length) r.pagu = num(s.pagu);                          // sub terakhir dihapus → kembali ke pagu rekening
  w.dirty = true; render();
};
ACT.rancReset = () => { delete W['ranc|' + S.year + '|' + S.vs.rencana.sub]; render(); toast('Perubahan dibatalkan.'); };
ACT.rancTpl = async () => {
  const sub = S.vs.rencana.sub, w = rancModel(sub), aoa = [['Kode Rekening', 'Uraian (otomatis, abaikan)', 'Sub Uraian', 'Pagu']];
  w.rows.forEach(r => { const u = (MI.rek[r.rek] || {}).UraianRekening || ''; if (r.subs.length) r.subs.forEach(s => aoa.push([r.rek, u, s.nama, s.pagu])); else aoa.push([r.rek, u, '', r.pagu]); });
  if (aoa.length === 1) aoa.push(['', '', '', 0]);
  const help = [['Petunjuk pengisian'], ['1. Satu baris = satu rekening, atau satu sub uraian bila rekening dirinci.'], ['2. Rekening yang punya sub uraian: ulangi Kode Rekening di setiap baris sub, isi kolom Sub Uraian dan Pagu sub.'], ['3. Pagu rekening dihitung otomatis dari jumlah pagu sub-nya.'], ['4. Rekening tanpa sub: kosongkan kolom Sub Uraian dan isi Pagu.'], ['5. Satu rekening tidak boleh bercampur baris bersub dan tanpa sub.']];
  await xlsxDownload([{ name: 'Rancangan', aoa: aoa, cols: [18, 50, 34, 18] }, { name: 'Petunjuk', aoa: help, cols: [110] }, { name: 'Daftar Rekening', aoa: [['Kode Rekening', 'Uraian']].concat(S.masters.rekening.map(r => [r.NomorRekening, r.UraianRekening])), cols: [18, 60] }], 'Template_Rancangan_' + slug(sub) + '.xlsx');
};
ACT.rancUp = () => $('#f-ranc').click();
CHG.rancFile = async el => {
  const f = el.files[0]; el.value = ''; if (!f) return;
  try {
    const rows = await readXlsxFile(f); const out = [], errs = [], idx = {};
    rows.forEach((r, i) => {
      const n = i + 2;
      const kode = String(pickKey(r, ['koderekening', 'nomorrekening', 'kode', 'rekening'])).trim(), nm = sname(pickKey(r, ['suburaian', 'sub-uraian', 'sub'])), pg = pickKey(r, ['pagu', 'anggaran', 'jumlah']);
      if (!kode && !nm && (pg === '' || pg == null)) return;
      if (!MI.rek[kode]) { errs.push('Baris ' + n + ': kode rekening “' + kode + '” tidak ada di Master Data.'); return; }
      const v = parseNum(pg); if (v < 0) { errs.push('Baris ' + n + ': pagu negatif.'); return; }
      let e = idx[kode] !== undefined ? out[idx[kode]] : null;
      if (nm) {
        if (e && !e.subs.length) { errs.push('Baris ' + n + ': rekening ' + kode + ' juga muncul tanpa Sub Uraian; semua baris rekening ini harus memiliki Sub Uraian.'); return; }
        if (!e) { e = { rek: kode, pagu: 0, subs: [] }; idx[kode] = out.length; out.push(e); }
        if (e.subs.some(s => skey(s.nama) === skey(nm))) { errs.push('Baris ' + n + ': sub uraian “' + nm + '” duplikat pada rekening ' + kode + '.'); return; }
        e.subs.push({ nama: nm, pagu: v });
      } else {
        if (e) { errs.push('Baris ' + n + ': ' + (e.subs.length ? 'rekening ' + kode + ' memiliki Sub Uraian, kolom Sub Uraian wajib diisi.' : 'kode ' + kode + ' duplikat.')); return; }
        idx[kode] = out.length; out.push({ rek: kode, pagu: v, subs: [] });
      }
    });
    if (errs.length) { openModal({ title: 'Hasil validasi file', body: '<div class="alert a-err">' + ic('alert') + '<div><b>' + errs.length + ' masalah ditemukan.</b> Perbaiki file lalu unggah ulang.</div></div><ul style="margin:12px 0 0 18px">' + errs.slice(0, 20).map(e => '<li>' + esc(e) + '</li>').join('') + '</ul>', foot: '<button class="btn btn-primary" data-act="closeModal">Mengerti</button>' }); return; }
    if (!out.length) { toast('Tidak ada baris data pada file.', 'err'); return; }
    out.forEach(e => { if (e.subs.length) e.pagu = 0; });
    const w = rancModel(S.vs.rencana.sub); w.rows = out; w.dirty = true; render();
    toast(out.length + ' rekening (' + out.reduce((a, e) => a + e.subs.length, 0) + ' sub uraian) dimuat dari Excel. Periksa lalu klik Simpan.', 'ok');
  } catch (e) { toast('Gagal membaca file: ' + e.message, 'err'); }
};
/** Susun item simpan + validasi sisi klien (server tetap menjadi penentu). @return {items} atau {err} */
function rancItems(sub, w) {
  const seen = {}, items = [];
  for (const r of w.rows) {
    const subs = (r.subs || []).filter(s => sname(s.nama) || num(s.pagu));
    if (!r.rek && !subs.length && !num(r.pagu)) continue;
    if (!MI.rek[r.rek]) return { err: 'Kode rekening “' + r.rek + '” tidak ada di Master Data.' };
    if (seen[r.rek]) return { err: 'Kode rekening ' + r.rek + ' duplikat.' };
    seen[r.rek] = 1;
    if (subs.length) {
      const ks = {};
      for (const s of subs) {
        const nm = sname(s.nama);
        if (!nm) return { err: 'Nama sub uraian wajib diisi (rekening ' + r.rek + ').' };
        if (ks[skey(nm)]) return { err: 'Sub uraian “' + nm + '” duplikat pada rekening ' + r.rek + '.' };
        if (num(s.pagu) < 0) return { err: 'Pagu tidak boleh negatif.' };
        ks[skey(nm)] = 1;
      }
      items.push({ rek: r.rek, subs: subs.map(s => ({ nama: sname(s.nama), pagu: rnd2(s.pagu) })) });
    } else {
      if (num(r.pagu) < 0) return { err: 'Pagu tidak boleh negatif.' };
      items.push({ rek: r.rek, pagu: rnd2(r.pagu), subs: [] });
    }
  }
  if (!items.length) return { err: 'Isi minimal satu rekening.' };
  // perlindungan data yang sudah ber-realisasi (aturan yang sama dengan server)
  const now = {}; items.forEach(it => { now[it.rek] = it; });
  for (const r of (P.rancBy[sub] || [])) {
    const it = now[r.rek], old = subsOf(sub, r.rek);
    if (!it) continue;
    if (old.length) {
      const keep = {}; (it.subs || []).forEach(s => { keep[skey(s.nama)] = 1; });
      for (const s of old) if (!keep[s.key] && realisasiAda(sub, r.rek, s.key)) return { err: 'Sub uraian “' + s.nama + '” pada rekening ' + r.rek + ' sudah memiliki realisasi dan tidak dapat dihapus atau diganti namanya.' };
    } else if (it.subs.length && realisasiAda(sub, r.rek, '')) return { err: 'Rekening ' + r.rek + ' sudah memiliki realisasi tanpa sub uraian, sehingga belum bisa diberi sub uraian.' };
  }
  return { items: items };
}
ACT.rancSave = async el => {
  const sub = S.vs.rencana.sub, w = rancModel(sub), chk = rancItems(sub, w);
  if (chk.err) { toast(chk.err, 'err', 6000); return; }
  const items = chk.items, snap = snapshot(), had = {};
  (P.rancBy[sub] || []).forEach(r => { had[r.rek] = subsOf(sub, r.rek).length > 0; });
  // Optimistic: terapkan lokal dulu
  P.ranc = P.ranc.filter(r => r.sub !== sub).concat(items.map(i => ({ sub: sub, rek: i.rek, pagu: i.subs.length ? rnd2(i.subs.reduce((a, s) => a + s.pagu, 0)) : i.pagu })));
  P.rsub = P.rsub.filter(r => r.sub !== sub);
  items.forEach(i => i.subs.forEach(s => P.rsub.push({ sub: sub, rek: i.rek, nama: s.nama, key: skey(s.nama), pagu: s.pagu })));
  reindex(P); aliAggRebuild(sub, had);
  w.dirty = false; delete W['ranc|' + S.year + '|' + sub]; delete W['ali|' + S.year + '|' + sub]; render();
  const r = await api('apiRancanganSave', S.year, sub, items);
  if (r.success) { applySliceRancAli(sub, r.data); toast(r.message || 'Rancangan tersimpan.', 'ok'); buildNav(); render(); }
  else { restoreSnap(snap); const w2 = rancModel(sub); w2.rows = items.map(i => ({ rek: i.rek, pagu: i.pagu || 0, subs: i.subs.map(s => ({ nama: s.nama, pagu: s.pagu })) })); w2.dirty = true; render(); toast(r.message, 'err', 7000); }
};
/** Setelah pagu berubah (optimistic): buang aliran yang tak ada lagi & hitung ulang status per baris, lalu gulung ke rekening. */
function aliAggRebuild(sub, had) {
  P.asub = P.asub.filter(a => a.sub !== sub || (subsOf(sub, a.rek).some(s => s.key === a.key)));
  P.asub.forEach(a => { if (a.sub === sub) a.st = Math.abs(a.m.reduce((x, y) => x + y, 0) - paguSubUr(sub, a.rek, a.key)) < 0.5 ? 'Sesuai' : 'Belum sesuai'; });
  const ali = [];
  P.ali.forEach(a => {
    if (a.sub !== sub) { ali.push(a); return; }
    const r = (P.rancBy[sub] || []).find(x => x.rek === a.rek); if (!r) return;
    const ss = subsOf(sub, a.rek);
    if (ss.length) {
      const ch = P.asub.filter(x => x.sub === sub && x.rek === a.rek); if (!ch.length) return;
      ali.push({ sub: sub, rek: a.rek, m: Array.from({ length: 12 }, (_, k) => ch.reduce((t, x) => t + x.m[k], 0)), cat: '', st: ch.every(x => x.st === 'Sesuai') ? 'Sesuai' : 'Belum sesuai', ver: ch.reduce((t, x) => Math.max(t, x.ver), 0) });
    } else {
      if (had && had[a.rek]) return;                                  // dulu bersub, kini tidak → aliran lama gugur
      a.st = Math.abs(a.m.reduce((x, y) => x + y, 0) - r.pagu) < 0.5 ? 'Sesuai' : 'Belum sesuai'; ali.push(a);
    }
  });
  P.ali = ali; reindex(P);
}

/* ---- b. Aliran kas (baris induk per rekening + baris input per sub uraian) ---- */
/* Model baris input: { g (indeks rekening), rek, sub ('' bila tanpa sub), key, pagu, m[12], cat }.
   Rekening ber-sub tampil sebagai baris induk (jumlah per bulan saja, tidak bisa diisi); input ada di tiap baris sub. */
function aliModel(sub) {
  return getW('ali|' + S.year + '|' + sub, () => {
    const rows = [];
    (P.rancBy[sub] || []).forEach((r, g) => {
      const ss = subsOf(sub, r.rek);
      if (ss.length) ss.forEach(s => { const a = P.asubBy[sub + '|' + r.rek + '|' + s.key]; rows.push({ g: g, rek: r.rek, sub: s.nama, key: s.key, pagu: s.pagu, m: a ? a.m.slice() : Array(12).fill(0), cat: a ? a.cat : '' }); });
      else { const a = P.aliBy[sub + '|' + r.rek]; rows.push({ g: g, rek: r.rek, sub: '', key: '', pagu: r.pagu, m: a ? a.m.slice() : Array(12).fill(0), cat: a ? a.cat : '' }); }
    });
    return { rows: rows };
  });
}
function aliVer(sub) { return (P.rancBy[sub] || []).reduce((a, r) => { const x = P.aliBy[sub + '|' + r.rek]; return Math.max(a, x ? x.ver : 0); }, 0); }
function aliGrp(w, g) {
  const ch = w.rows.filter(x => x.g === g), m = Array.from({ length: 12 }, (_, k) => ch.reduce((t, x) => t + x.m[k], 0)), pagu = ch.reduce((t, x) => t + x.pagu, 0), j = m.reduce((a, b) => a + b, 0);
  return { ch: ch, m: m, pagu: pagu, j: j, sel: j - pagu, sesuai: ch.every(x => Math.abs(x.m.reduce((a, b) => a + b, 0) - x.pagu) < 0.5) };
}
function aliParent(w, g, ed) {
  const G = aliGrp(w, g), r = G.ch[0];
  return '<tr class="row-par"><td class="sticky1"><span class="code">' + esc(r.rek) + '</span> <span class="badge b-info">' + G.ch.length + ' sub uraian</span><div class="help">' + esc((MI.rek[r.rek] || {}).UraianRekening || '') + '</div></td><td class="n b" id="gpg-' + g + '">' + fmt(G.pagu) + '</td>' +
    G.m.map((v, m) => '<td class="n" id="gm-' + g + '-' + m + '">' + fmt(v) + '</td>').join('') +
    '<td class="n b" id="gj-' + g + '">' + fmt(G.j) + '</td><td class="n" id="gs-' + g + '">' + selisihHtml(G.sel) + '</td><td id="gst-' + g + '">' + aliStatusBadge(G.sesuai ? 'Sesuai' : 'x') + '</td>' +
    '<td><span class="help">Diisi per sub uraian</span></td>' + (ed ? '<td></td>' : '') + '</tr>';
}
function aliLine(r, i, ed) {
  const j = r.m.reduce((a, b) => a + b, 0), sel = j - r.pagu, lbl = esc(r.rek + (r.sub ? ' ' + r.sub : ''));
  return '<tr class="' + (r.sub ? 'row-sub' : '') + '"><td class="sticky1">' + (r.sub ? '<div class="sub-ind"><span aria-hidden="true">↳</span><span>' + esc(r.sub) + '</span></div>' : '<span class="code">' + esc(r.rek) + '</span><div class="help">' + esc((MI.rek[r.rek] || {}).UraianRekening || '') + '</div>') + '</td><td class="n">' + fmt(r.pagu) + '</td>' +
    r.m.map((v, m) => '<td class="n">' + (ed ? '<input class="inp n" inputmode="decimal" value="' + (v ? fmt(v) : '') + '" data-inp="aliM" data-chg="aliMFmt" data-i="' + i + '" data-m="' + m + '" ' + (locked(m + 1) ? 'disabled title="Bulan terkunci"' : '') + ' aria-label="' + BLN[m] + ' ' + lbl + '">' : fmt(v)) + '</td>').join('') +
    '<td class="n b" id="aj-' + i + '">' + fmt(j) + '</td><td class="n" id="as-' + i + '">' + selisihHtml(sel) + '</td><td id="ast-' + i + '">' + aliStatusBadge(Math.abs(sel) < 0.5 ? 'Sesuai' : 'x') + '</td>' +
    '<td>' + (ed ? '<input class="inp txt" value="' + esc(r.cat) + '" data-inp="aliCat" data-i="' + i + '" maxlength="300" placeholder="Catatan" aria-label="Catatan ' + lbl + '">' : esc(r.cat)) + '</td>' +
    (ed ? '<td><button class="btn btn-ghost btn-sm" data-act="aliSplit" data-i="' + i + '" title="Bagi sisa pagu rata pada bulan yang terbuka">' + ic('wand', 'sm') + 'Bagi rata</button></td>' : '') + '</tr>';
}
function rencanaAliran(st) {
  const sub = st.sub, ed = canK(sub), rows = P.rancBy[sub] || [];
  if (!rows.length) return '<div class="card">' + emptyState('inbox', 'Rancangan kegiatan belum diisi', 'Isi tab “Rancangan Kegiatan” terlebih dahulu.') + '</div>';
  const w = aliModel(sub), ver = aliVer(sub);
  let h = '<div class="card"><div class="card-h"><div><h3>Aliran Kas Jan–Des · ' + esc(subLabel(sub)) + '</h3><div class="flex gap8 center wrap mt8">' + (ver ? '<span class="badge b-info">Versi ' + ver + '</span>' : '<span class="badge b-gray">Belum ada versi</span>') + '<span class="help">Bulan terkunci tidak dapat diubah. Status “Sesuai” jika jumlah Jan–Des = pagu (per sub uraian bila rekening dirinci).</span></div></div><div class="flex gap8 wrap">' +
    (ed ? '<button class="btn btn-secondary btn-sm" data-act="aliTpl">' + ic('download', 'sm') + 'Template Excel</button><button class="btn btn-secondary btn-sm" data-act="aliUp">' + ic('upload', 'sm') + 'Unggah Excel</button><input type="file" id="f-ali" accept=".xlsx,.xls,.csv" class="hidden" data-chg="aliFile">' : '') + '</div></div>';
  h += '<div class="tbl-wrap tall"><table class="t"><thead><tr><th class="sticky1" style="min-width:210px">Rekening</th><th class="n">Pagu</th>' +
    BLN.map((b, i) => '<th class="n" style="min-width:118px">' + b + (locked(i + 1) ? ' ' + ic('lock', 'sm') : '') + '</th>').join('') + '<th class="n">Jumlah</th><th class="n">Selisih</th><th>Status</th><th style="min-width:180px">Catatan</th>' + (ed ? '<th></th>' : '') + '</tr></thead><tbody>';
  w.rows.forEach((r, i) => {
    if (r.sub && (i === 0 || !w.rows[i - 1].sub || w.rows[i - 1].rek !== r.rek)) h += aliParent(w, r.g, ed);   // baris induk sebelum sub pertama
    h += aliLine(r, i, ed);
  });
  h += '</tbody><tfoot><tr class="tot"><td class="sticky1">Total</td><td class="n" id="at-pagu">' + fmt(w.rows.reduce((a, r) => a + r.pagu, 0)) + '</td>' + BLN.map((b, m) => '<td class="n" id="at-' + m + '">' + fmt(w.rows.reduce((a, r) => a + r.m[m], 0)) + '</td>').join('') +
    '<td class="n" id="at-j">' + fmt(w.rows.reduce((a, r) => a + r.m.reduce((x, y) => x + y, 0), 0)) + '</td><td></td><td></td><td></td>' + (ed ? '<td></td>' : '') + '</tr></tfoot></table></div>';
  if (ed) h += '<div class="card-b flex gap8 wrap" style="justify-content:flex-end"><button class="btn btn-secondary" data-act="aliReset"' + (w.dirty ? '' : ' disabled') + '>Batalkan Perubahan</button><button class="btn btn-primary" id="ali-save" data-act="aliSave"' + (w.dirty ? '' : ' disabled') + '><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>' + ic('save', 'sm') + 'Simpan Aliran Kas</button></div>';
  return h + '</div>';
}
function selisihHtml(s) { return Math.abs(s) < 0.5 ? '<span class="muted">0</span>' : '<span class="neg">' + fmt(s) + '</span>'; }
function aliRecalc(i) {
  const w = aliModel(S.vs.rencana.sub), r = w.rows[i], j = r.m.reduce((a, b) => a + b, 0), sel = j - r.pagu;
  $('#aj-' + i).textContent = fmt(j); $('#as-' + i).innerHTML = selisihHtml(sel); $('#ast-' + i).innerHTML = aliStatusBadge(Math.abs(sel) < 0.5 ? 'Sesuai' : 'x');
  if (r.sub) {                                                      // baris induk ikut dihitung ulang
    const G = aliGrp(w, r.g);
    G.m.forEach((v, m) => { const c = $('#gm-' + r.g + '-' + m); if (c) c.textContent = fmt(v); });
    $('#gj-' + r.g).textContent = fmt(G.j); $('#gs-' + r.g).innerHTML = selisihHtml(G.sel); $('#gst-' + r.g).innerHTML = aliStatusBadge(G.sesuai ? 'Sesuai' : 'x');
  }
  for (let m = 0; m < 12; m++) $('#at-' + m).textContent = fmt(w.rows.reduce((a, x) => a + x.m[m], 0));
  $('#at-j').textContent = fmt(w.rows.reduce((a, x) => a + x.m.reduce((p, q) => p + q, 0), 0));
  w.dirty = true; const b = $('#ali-save'); if (b) b.disabled = false; const rs = $('[data-act=aliReset]'); if (rs) rs.disabled = false;
}
INP.aliM = el => { const w = aliModel(S.vs.rencana.sub), i = Number(el.dataset.i); w.rows[i].m[Number(el.dataset.m)] = Math.max(0, parseNum(el.value)); aliRecalc(i); };
CHG.aliMFmt = el => { const w = aliModel(S.vs.rencana.sub), v = w.rows[Number(el.dataset.i)].m[Number(el.dataset.m)]; el.value = v ? fmt(v) : ''; };
INP.aliCat = el => { const w = aliModel(S.vs.rencana.sub); w.rows[Number(el.dataset.i)].cat = el.value; w.dirty = true; const b = $('#ali-save'); if (b) b.disabled = false; };
ACT.aliReset = () => { delete W['ali|' + S.year + '|' + S.vs.rencana.sub]; render(); toast('Perubahan dibatalkan.'); };
ACT.aliSplit = el => {
  const w = aliModel(S.vs.rencana.sub), r = w.rows[Number(el.dataset.i)];
  const open = [], lockedSum = r.m.reduce((a, v, m) => a + (locked(m + 1) ? v : 0), 0);
  for (let m = 0; m < 12; m++) if (!locked(m + 1)) open.push(m);
  if (!open.length) { toast('Semua bulan terkunci.', 'err'); return; }
  const sisa = Math.max(0, r.pagu - lockedSum), each = Math.floor(sisa / open.length);
  open.forEach((m, k) => { r.m[m] = k === open.length - 1 ? sisa - each * (open.length - 1) : each; });
  w.dirty = true; render();
};
ACT.aliTpl = async () => {
  const sub = S.vs.rencana.sub, w = aliModel(sub);
  const aoa = [['Kode Rekening', 'Uraian', 'Sub Uraian', 'Pagu'].concat(BLN, ['Catatan'])].concat(w.rows.map(r => [r.rek, (MI.rek[r.rek] || {}).UraianRekening || '', r.sub, r.pagu].concat(r.m, [r.cat])));
  const help = [['Petunjuk pengisian'], ['1. Satu baris = satu rekening tanpa sub, atau satu sub uraian.'], ['2. Rekening yang punya sub uraian: Kode Rekening diulang di setiap baris sub; isi per sub (bukan pada rekening).'], ['3. Kolom Sub Uraian harus sama persis dengan nama pada Rancangan Kegiatan.'], ['4. Status “Sesuai” dihitung per baris: jumlah Jan–Des harus sama dengan Pagu baris itu.'], ['5. Bulan yang terkunci tidak dapat diubah.']];
  await xlsxDownload([{ name: 'Aliran Kas', aoa: aoa, cols: [16, 44, 32, 16].concat(Array(12).fill(13), [30]) }, { name: 'Petunjuk', aoa: help, cols: [110] }], 'Template_AliranKas_' + slug(sub) + '_' + S.year + '.xlsx');
};
ACT.aliUp = () => $('#f-ali').click();
CHG.aliFile = async el => {
  const f = el.files[0]; el.value = ''; if (!f) return;
  try {
    const rows = await readXlsxFile(f), w = aliModel(S.vs.rencana.sub), errs = []; let n = 0;
    rows.forEach((r, i) => {
      const kode = String(pickKey(r, ['koderekening', 'nomorrekening', 'kode'])).trim(); if (!kode) return;
      const nmS = sname(pickKey(r, ['suburaian', 'sub-uraian', 'sub'])), L = w.rows.filter(x => x.rek === kode);
      if (!L.length) { errs.push('Baris ' + (i + 2) + ': rekening ' + kode + ' tidak ada pada rancangan Sub Kegiatan ini.'); return; }
      let row;
      if (L[0].sub) {
        if (!nmS) { errs.push('Baris ' + (i + 2) + ': rekening ' + kode + ' memiliki sub uraian; isi kolom Sub Uraian.'); return; }
        row = L.find(x => x.key === skey(nmS));
        if (!row) { errs.push('Baris ' + (i + 2) + ': sub uraian “' + nmS + '” tidak ada pada rekening ' + kode + '.'); return; }
      } else {
        if (nmS) { errs.push('Baris ' + (i + 2) + ': rekening ' + kode + ' tidak memiliki sub uraian “' + nmS + '”.'); return; }
        row = L[0];
      }
      const nm = BLN.map(b => { const v = pickKey(r, [lc(b)]); return v === '' ? null : parseNum(v); });
      for (let m = 0; m < 12; m++) {
        if (nm[m] === null) continue;
        if (nm[m] < 0) { errs.push('Baris ' + (i + 2) + ': nilai ' + BLN[m] + ' negatif.'); continue; }
        if (locked(m + 1) && Math.abs(nm[m] - row.m[m]) > 0.0001) { errs.push('Baris ' + (i + 2) + ': ' + BLN[m] + ' terkunci, nilai diabaikan.'); continue; }
        row.m[m] = nm[m];
      }
      const cat = pickKey(r, ['catatan']); if (cat !== '') row.cat = String(cat).substr(0, 300);
      n++;
    });
    w.dirty = true; render();
    if (errs.length) openModal({ title: 'Hasil unggah', body: '<div class="alert a-warn">' + ic('alert') + '<div>' + n + ' baris dimuat; ' + errs.length + ' catatan:</div></div><ul style="margin:12px 0 0 18px">' + errs.slice(0, 20).map(e => '<li>' + esc(e) + '</li>').join('') + '</ul>', foot: '<button class="btn btn-primary" data-act="closeModal">Mengerti</button>' });
    else toast(n + ' baris dimuat dari Excel. Periksa lalu klik Simpan.', 'ok');
  } catch (e) { toast('Gagal membaca file: ' + e.message, 'err'); }
};
ACT.aliSave = async () => {
  const sub = S.vs.rencana.sub, w = aliModel(sub);
  const items = w.rows.map(r => ({ rek: r.rek, sub: r.sub, bulan: r.m.map(rnd2), catatan: r.cat }));
  const snap = snapshot(), ver = aliVer(sub) + 1, sesuai = r => Math.abs(r.m.reduce((a, b) => a + b, 0) - r.pagu) < 0.5;
  P.asub = P.asub.filter(a => a.sub !== sub).concat(w.rows.filter(r => r.sub).map(r => ({ sub: sub, rek: r.rek, nama: r.sub, key: r.key, m: r.m.slice(), cat: r.cat, st: sesuai(r) ? 'Sesuai' : 'Belum sesuai', ver: ver })));
  const by = {}; w.rows.forEach(r => (by[r.rek] = by[r.rek] || []).push(r));
  P.ali = P.ali.filter(a => a.sub !== sub).concat(Object.keys(by).map(rek => {
    const L = by[rek];
    return { sub: sub, rek: rek, m: Array.from({ length: 12 }, (_, k) => L.reduce((t, x) => t + x.m[k], 0)), cat: L[0].sub ? '' : L[0].cat, st: L.every(sesuai) ? 'Sesuai' : 'Belum sesuai', ver: ver };
  }));
  reindex(P); w.dirty = false; render();
  const r = await api('apiAliranSave', S.year, sub, items);
  if (r.success) { applySliceRancAli(sub, r.data); delete W['ali|' + S.year + '|' + sub]; toast(r.message, 'ok'); buildNav(); render(); }
  else { restoreSnap(snap); aliModel(sub).dirty = true; render(); toast(r.message, 'err', 7000); }
};

/* ---- c. Target kinerja (otomatis) ---- */
function pctCell(v) { return v > 0 ? pct(v) : '<span class="muted">0,00&nbsp;%</span>'; }
function targetRows(sub) {
  const rows = (P.rancBy[sub] || []).map(r => {
    const cum = []; let c = 0; for (let m = 1; m <= 12; m++) { c += tgtRange(sub, r.rek, m, m); cum.push(r.pagu ? c / r.pagu : 0); }
    return { kode: r.rek, uraian: (MI.rek[r.rek] || {}).UraianRekening || '', pagu: r.pagu, cum: cum };
  });
  const tot = paguSub(sub);
  // hitung ulang kumulatif sub dengan benar
  const subCum = []; let cc = 0; for (let m = 1; m <= 12; m++) { (P.rancBy[sub] || []).forEach(r => { cc += tgtRange(sub, r.rek, m, m); }); subCum.push(tot ? cc / tot : 0); }
  return { rows: rows, total: subCum, pagu: tot };
}
function targetTable(sub, judul) {
  const d = targetRows(sub);
  return '<div class="card mb16"><div class="card-h"><div><h3>' + judul + '</h3><span class="sub">Kumulatif anggaran s.d. bulan ÷ pagu rekening</span></div><button class="btn btn-secondary btn-sm" data-act="tgtXls" data-t="' + (judul.indexOf('Fisik') >= 0 ? 'fisik' : 'keu') + '">' + ic('download', 'sm') + 'Excel</button></div><div class="tbl-wrap"><table class="t"><thead><tr><th class="sticky1" style="min-width:220px">Rekening</th><th class="n">Pagu</th>' + BLN.map((b, i) => '<th class="n">' + b + (locked(i + 1) ? ' ' + ic('lock', 'sm') : '') + '</th>').join('') + '</tr></thead><tbody>' +
    d.rows.map(r => '<tr><td class="sticky1"><span class="code">' + esc(r.kode) + '</span><div class="help">' + esc(r.uraian) + '</div></td><td class="n">' + fmt(r.pagu) + '</td>' + r.cum.map(v => '<td class="n">' + pctCell(v) + '</td>').join('') + '</tr>').join('') +
    '</tbody><tfoot><tr class="tot"><td class="sticky1">Total Sub Kegiatan</td><td class="n">' + fmt(d.pagu) + '</td>' + d.total.map(v => '<td class="n">' + pctCell(v) + '</td>').join('') + '</tr></tfoot></table></div></div>';
}
function rencanaTarget(st) {
  if (!(P.rancBy[st.sub] || []).length) return '<div class="card">' + emptyState('inbox', 'Belum ada data', 'Isi rancangan dan aliran kas terlebih dahulu.') + '</div>';
  return targetTable(st.sub, 'Target Keuangan (%) per Rekening') + targetTable(st.sub, 'Target Fisik (%) per Rekening') +
    '<div class="alert a-info">' + ic('info') + '<div>Target Fisik otomatis sama dengan Target Keuangan sesuai ketentuan perencanaan.</div></div>';
}
ACT.tgtXls = async el => {
  const sub = S.vs.rencana.sub, d = targetRows(sub), jd = el.dataset.t === 'fisik' ? 'Target Fisik (%)' : 'Target Keuangan (%)';
  const aoa = [[jd + ' — ' + subLabel(sub) + ' — ' + S.year], [], ['Kode Rekening', 'Uraian', 'Pagu'].concat(BLN)].concat(d.rows.map(r => [r.kode, r.uraian, r.pagu].concat(r.cum))).concat([['', 'Total Sub Kegiatan', d.pagu].concat(d.total)]);
  const X = await needXlsx(); const ws = X.utils.aoa_to_sheet(aoa);
  Object.keys(ws).forEach(a => { if (a[0] !== '!') { const c = X.utils.decode_cell(a); if (c.r >= 3 && c.c >= 3) ws[a].z = '0.00%'; else if (c.r >= 3 && c.c === 2) ws[a].z = '#,##0'; } });
  ws['!cols'] = [{ wch: 16 }, { wch: 44 }, { wch: 16 }].concat(Array(12).fill({ wch: 9 }));
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, el.dataset.t === 'fisik' ? 'Target Fisik' : 'Target Keuangan'); await saveXlsx(wb, 'Target_' + el.dataset.t + '_' + slug(sub) + '_' + S.year + '.xlsx');
};

/* ---- d. Persentase total per bulan (semua Sub Kegiatan) ---- */
function totalRows() {
  return P.subs.filter(s => (P.rancBy[s] || []).length).map(s => { const d = targetRows(s); return { kode: s, nama: (MI.sub[s] || {}).NamaSubKegiatan || '', pagu: d.pagu, cum: d.total }; });
}
function rencanaTotal() {
  const rows = totalRows();
  if (!rows.length) return '<div class="card">' + emptyState('inbox', 'Belum ada data', 'Belum ada Sub Kegiatan dengan rancangan.') + '</div>';
  const mk = judul => '<div class="card mb16"><div class="card-h"><div><h3>' + judul + '</h3><span class="sub">Anggaran kumulatif ÷ pagu Sub Kegiatan</span></div><button class="btn btn-secondary btn-sm" data-act="totXls" data-t="' + (judul.indexOf('Fisik') >= 0 ? 'fisik' : 'keu') + '">' + ic('download', 'sm') + 'Excel</button></div><div class="tbl-wrap"><table class="t"><thead><tr><th class="sticky1" style="min-width:260px">Sub Kegiatan</th><th class="n">Pagu</th>' + BLN.map(b => '<th class="n">' + b + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(r => '<tr><td class="sticky1"><span class="code">' + esc(r.kode) + '</span><div class="help">' + esc(r.nama) + '</div></td><td class="n">' + fmt(r.pagu) + '</td>' + r.cum.map(v => '<td class="n">' + pctCell(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div></div>';
  return mk('Persentase Keuangan per Sub Kegiatan') + mk('Persentase Fisik per Sub Kegiatan');
}
ACT.totXls = async el => {
  const rows = totalRows(); const aoa = [['Persentase ' + (el.dataset.t === 'fisik' ? 'Fisik' : 'Keuangan') + ' per Sub Kegiatan — ' + S.year], [], ['Kode', 'Nama Sub Kegiatan', 'Pagu'].concat(BLN)].concat(rows.map(r => [r.kode, r.nama, r.pagu].concat(r.cum)));
  const X = await needXlsx(); const ws = X.utils.aoa_to_sheet(aoa);
  Object.keys(ws).forEach(a => { if (a[0] !== '!') { const c = X.utils.decode_cell(a); if (c.r >= 3 && c.c >= 3) ws[a].z = '0.00%'; else if (c.r >= 3 && c.c === 2) ws[a].z = '#,##0'; } });
  ws['!cols'] = [{ wch: 14 }, { wch: 50 }, { wch: 16 }].concat(Array(12).fill({ wch: 9 }));
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Persentase'); await saveXlsx(wb, 'Persentase_' + el.dataset.t + '_' + S.year + '.xlsx');
};

/* ============================ INPUT REALISASI ============================= */
/* Model input realisasi: satu baris per rekening. Rekening ber-sub memuat subs[] (input ada di tiap sub);
   fisik (prog) tetap per rekening. */
function realModel(b, sub) {
  const key = 'real|' + S.year + '|' + b + '|' + sub;
  return getW(key, () => {
    const rows = (P.rancBy[sub] || []).map(r => {
      const f = P.rfBy[b + '|' + sub + '|' + r.rek], prog = f ? f.p : progOf(sub, r.rek, b - 1), ss = subsOf(sub, r.rek);
      if (ss.length) return { rek: r.rek, prog: prog, subs: ss.map(s => { const k = P.rksubBy[b + '|' + sub + '|' + r.rek + '|' + s.key]; return { nama: s.nama, key: s.key, nilai: k ? k.v : 0, ket: k ? k.ket : '' }; }) };
      const k = P.rkBy[b + '|' + sub + '|' + r.rek];
      return { rek: r.rek, prog: prog, nilai: k ? k.v : 0, ket: k ? k.ket : '', subs: null };
    });
    const m = { rows: rows, restored: false };
    // Pulihkan draft lokal bila ada (belum terkirim)
    const dr = S.user && lsGet('draft:' + S.user.email + ':' + S.year + ':' + b + ':' + sub);
    const ms = monthStatus(b, sub);
    if (dr && dr.rows && (!ms.st || ms.st === ST.DRAFT || ms.st === ST.NO)) {
      rows.forEach(r => {
        const d = dr.rows.find(x => x.rek === r.rek); if (!d) return;
        r.prog = num(d.prog);
        if (r.subs) r.subs.forEach(s => { const ds = (d.subs || []).find(x => x.key === s.key); if (ds) { s.nilai = num(ds.nilai); s.ket = ds.ket || ''; } });
        else { r.nilai = num(d.nilai); r.ket = d.ket || ''; }
      });
      m.restored = true; m.dirty = true;
    }
    return m;
  });
}
function rowTotal(r) { return r.subs ? r.subs.reduce((a, s) => a + num(s.nilai), 0) : num(r.nilai); }
function rekPagu(sub, rek) { return ((P.rancBy[sub] || []).find(x => x.rek === rek) || {}).pagu || 0; }
function realRekRow(r, i, pagu, prev, rc, tot, sisa, ed) {
  const head = '<td class="sticky1"><span class="code">' + esc(r.rek) + '</span>' + (r.subs ? ' <span class="badge b-info">' + r.subs.length + ' sub uraian</span>' : '') + '<div class="help">' + esc((MI.rek[r.rek] || {}).UraianRekening || '') + '</div></td><td class="n">' + fmt(pagu) + '</td><td class="n">' + fmt(prev) + '</td><td class="n">' + fmt(rc) + '</td>';
  if (r.subs) {
    return '<tr class="row-par" data-i="' + i + '">' + head + '<td class="n b" id="rp-' + i + '">' + fmt(tot) + '</td><td class="n" id="rsp-' + i + '"><span class="' + (sisa < -0.5 ? 'neg' : '') + '">' + fmt(sisa) + '</span></td><td><span class="help">Diisi per sub uraian; total dijumlah otomatis</span></td></tr>';
  }
  return '<tr>' + head + '<td class="n">' + (ed ? '<input class="inp n ' + (sisa < -0.5 ? 'bad' : '') + '" inputmode="decimal" value="' + (r.nilai ? fmt(r.nilai) : '') + '" placeholder="0" data-inp="reNilai" data-chg="reNilaiFmt" data-i="' + i + '" aria-label="Realisasi ' + esc(r.rek) + '">' : fmt(r.nilai)) + '</td>' +
    '<td class="n" id="rs-' + i + '"><span class="' + (sisa < -0.5 ? 'neg' : '') + '">' + fmt(sisa) + '</span></td>' +
    '<td>' + (ed ? '<input class="inp txt" value="' + esc(r.ket) + '" maxlength="300" data-inp="reKet" data-i="' + i + '" placeholder="Keterangan" aria-label="Keterangan ' + esc(r.rek) + '">' : esc(r.ket)) + '</td></tr>';
}
function realSubRow(r, i, s, j, pagu, prev, rc, sisa, ed) {
  return '<tr class="row-sub" data-i="' + i + '" data-j="' + j + '"><td class="sticky1"><div class="sub-ind"><span aria-hidden="true">↳</span><span>' + esc(s.nama) + '</span></div></td><td class="n">' + fmt(pagu) + '</td><td class="n">' + fmt(prev) + '</td><td class="n">' + fmt(rc) + '</td>' +
    '<td class="n">' + (ed ? '<input class="inp n ' + (sisa < -0.5 ? 'bad' : '') + '" inputmode="decimal" value="' + (s.nilai ? fmt(s.nilai) : '') + '" placeholder="0" data-inp="reNilai" data-chg="reNilaiFmt" data-i="' + i + '" data-j="' + j + '" aria-label="Realisasi ' + esc(r.rek + ' ' + s.nama) + '">' : fmt(s.nilai)) + '</td>' +
    '<td class="n" id="rs-' + i + '-' + j + '"><span class="' + (sisa < -0.5 ? 'neg' : '') + '">' + fmt(sisa) + '</span></td>' +
    '<td>' + (ed ? '<input class="inp txt" value="' + esc(s.ket) + '" maxlength="300" data-inp="reKet" data-i="' + i + '" data-j="' + j + '" placeholder="Keterangan" aria-label="Keterangan ' + esc(r.rek + ' ' + s.nama) + '">' : esc(s.ket)) + '</td></tr>';
}
const saveDraftLocal = debounce(() => {
  const st = S.vs.real; if (!st || S.view !== 'realisasi' || !S.user) return;
  const w = realModel(st.bulan, st.sub);
  if (w.dirty) lsSet('draft:' + S.user.email + ':' + S.year + ':' + st.bulan + ':' + st.sub, { ts: Date.now(), rows: w.rows });
}, 500);
function realEditable(b, sub) {
  if (locked(b)) return false;
  if (canK(sub)) return true;
  if (!(P.acc[sub] && P.acc[sub].o)) return false;
  const s = monthStatus(b, sub).st; return s !== ST.WAIT && s !== ST.OK;
}
V.realisasi = function () {
  const st = vstate('real', { sub: '', bulan: defaultMonth() });
  if (!P.subs.length) return head('Input Realisasi', '') + '<div class="card">' + emptyState('inbox', 'Belum ada Sub Kegiatan', 'Hubungi Super Admin untuk mendapat penugasan.') + '</div>';
  if (!st.sub || P.subs.indexOf(st.sub) < 0) st.sub = P.subs[0];
  const sub = st.sub, b = st.bulan, rows = P.rancBy[sub] || [];
  let h = head('Input Realisasi ' + S.year, 'Realisasi keuangan dan progres fisik bulanan. Data operator menunggu verifikasi Ketua Tim.');
  h += '<div class="filters">' + subSelect('re-sub', 'reSub', sub, P.subs) + '</div><div class="mb16">' + subInfoLine(sub) + '</div>';
  h += '<div class="mchips mb16" role="tablist" aria-label="Pilih bulan">' + BLN.map((nm, i) => {
    const ms = monthStatus(i + 1, sub).st, dot = ms === ST.OK ? 'ok' : ms === ST.WAIT ? 'warn' : ms === ST.NO ? 'err' : ms === ST.DRAFT ? 'draft' : '';
    return '<button class="mchip ' + (b === i + 1 ? 'active ' : '') + (locked(i + 1) ? 'locked' : '') + '" data-act="reBulan" data-b="' + (i + 1) + '" role="tab" aria-selected="' + (b === i + 1) + '" title="' + (ms || 'Belum diisi') + (locked(i + 1) ? ' · Terkunci' : '') + '">' + (locked(i + 1) ? ic('lock') : '') + nm + '<span class="dot ' + dot + '"></span></button>';
  }).join('') + '</div>';
  if (!rows.length) return h + '<div class="card">' + emptyState('inbox', 'Rancangan kegiatan belum diisi', 'Ketua Tim perlu mengisi rancangan dan aliran kas terlebih dahulu.') + '</div>';
  const w = realModel(b, sub), ms = monthStatus(b, sub), ed = realEditable(b, sub), lk = locked(b);
  // banner status
  let bn = '';
  if (lk) bn += '<div class="alert a-err">' + ic('lock') + '<div><b>' + BLN_FULL[b - 1] + ' ' + S.year + ' terkunci.</b> ' + esc((P.locks[b - 1] || {}).alasan || 'Input dan perubahan tidak diperbolehkan. Hubungi Super Admin untuk membuka kunci.') + '</div></div>';
  if (ms.st === ST.OK) bn += '<div class="alert a-ok">' + ic('checkc') + '<div><b>Terverifikasi</b> oleh ' + esc(namaOrang(ms.ver)) + ' · ' + waktuId(ms.vat) + '</div></div>';
  else if (ms.st === ST.WAIT) bn += '<div class="alert a-warn">' + ic('clock') + '<div><b>Menunggu verifikasi Ketua Tim.</b> Dikirim oleh ' + esc(namaOrang(ms.by)) + ' · ' + waktuId(ms.at) + (canK(sub) ? '' : ' — data dikunci sampai diverifikasi.') + '</div></div>';
  else if (ms.st === ST.NO) bn += '<div class="alert a-err">' + ic('alert') + '<div><b>Ditolak oleh ' + esc(namaOrang(ms.ver)) + '.</b> Catatan: “' + esc(ms.note) + '”. Perbaiki lalu kirim ulang.</div></div>';
  else if (ms.st === ST.DRAFT) bn += '<div class="alert a-info">' + ic('save') + '<div><b>Draft tersimpan</b> — belum dikirim untuk verifikasi.</div></div>';
  if (w.restored) bn += '<div class="alert a-info">' + ic('info') + '<div>Draft yang belum tersimpan di perangkat ini dipulihkan. Klik <b>Simpan Draft</b> atau <b>Kirim</b>.</div></div>';
  if (!ed && !lk && ms.st && !canK(sub)) bn += '';
  h += '<div class="stack mb16">' + bn + '</div>';

  // Tabel keuangan (rekening ber-sub: baris induk + satu baris input per sub uraian)
  let tp = 0, tprev = 0, tr = 0, tn = 0;
  h += '<div class="card mb16"><div class="card-h"><div><h3>Realisasi Keuangan — ' + BLN_FULL[b - 1] + '</h3><span class="sub">Sisa = Pagu − realisasi s.d. bulan lalu − realisasi bulan ini' + (w.rows.some(r => r.subs) ? ' · dihitung per sub uraian' : '') + '</span></div><div class="flex gap8 wrap">' +
    (ed ? '<button class="btn btn-secondary btn-sm" data-act="reTpl">' + ic('download', 'sm') + 'Template Excel</button><button class="btn btn-secondary btn-sm" data-act="reUp">' + ic('upload', 'sm') + 'Unggah Excel</button><input type="file" id="f-real" class="hidden" accept=".xlsx,.xls,.csv" data-chg="reFile">' : '') + '</div></div>' +
    '<div class="tbl-wrap"><table class="t"><thead><tr><th class="sticky1" style="min-width:230px">Rekening</th><th class="n">Pagu</th><th class="n">Realisasi s.d. Bulan Lalu</th><th class="n">Rencana Kas Bulan Ini</th><th class="n" style="min-width:170px">Realisasi Bulan Ini</th><th class="n">Sisa Anggaran</th><th style="min-width:200px">Keterangan</th></tr></thead><tbody>';
  w.rows.forEach((r, i) => {
    const pagu = rekPagu(sub, r.rek), prev = realRange(sub, r.rek, 1, b - 1, 'cnt'), rc = tgtRange(sub, r.rek, b, b), tot = rowTotal(r), sisa = pagu - prev - tot;
    tp += pagu; tprev += prev; tr += tot; tn += rc;
    h += realRekRow(r, i, pagu, prev, rc, tot, sisa, ed);
    if (r.subs) r.subs.forEach((s, j) => { const ps = paguSubUr(sub, r.rek, s.key), pv = realRangeSubUr(sub, r.rek, s.key, 1, b - 1, 'cnt'); h += realSubRow(r, i, s, j, ps, pv, tgtSubUr(sub, r.rek, s.key, b, b), ps - pv - num(s.nilai), ed); });
  });
  h += '</tbody><tfoot><tr class="tot"><td class="sticky1">Total</td><td class="n">' + fmt(tp) + '</td><td class="n">' + fmt(tprev) + '</td><td class="n">' + fmt(tn) + '</td><td class="n" id="rt-n">' + fmt(tr) + '</td><td class="n" id="rt-s">' + fmt(tp - tprev - tr) + '</td><td></td></tr></tfoot></table></div></div>';

  // Tabel fisik
  const tot = paguSub(sub); let tf = 0;
  h += '<div class="card mb16"><div class="card-h"><div><h3>Realisasi Fisik — ' + BLN_FULL[b - 1] + '</h3><span class="sub">% Fisik Report = (Pagu rekening ÷ Total pagu) × % Progres</span></div></div><div class="tbl-wrap"><table class="t"><thead><tr><th class="sticky1" style="min-width:230px">Rekening</th><th class="n">Bobot</th><th class="n" style="min-width:140px">% Realisasi Fisik (Progres)</th><th class="n">% Realisasi Fisik (Report)</th></tr></thead><tbody>';
  w.rows.forEach((r, i) => {
    const pagu = (P.rancBy[sub].find(x => x.rek === r.rek) || {}).pagu || 0, bo = tot ? pagu / tot : 0; tf += bo * num(r.prog);
    h += '<tr><td class="sticky1"><span class="code">' + esc(r.rek) + '</span><div class="help">' + esc((MI.rek[r.rek] || {}).UraianRekening || '') + '</div></td><td class="n">' + pct(bo) + '</td><td class="n">' + (ed ? '<input class="inp n" inputmode="decimal" value="' + (r.prog ? String(r.prog).replace('.', ',') : '') + '" placeholder="0" data-inp="reProg" data-i="' + i + '" aria-label="Progres fisik ' + esc(r.rek) + '">' : pct100(r.prog)) + '</td><td class="n" id="rf-' + i + '">' + pct100(bo * num(r.prog), 2) + '</td></tr>';
  });
  h += '</tbody><tfoot><tr class="tot"><td class="sticky1">Total (terbobot)</td><td class="n">100,00&nbsp;%</td><td></td><td class="n" id="rf-t">' + pct100(tf, 2) + '</td></tr></tfoot></table></div></div>';

  if (ed) {
    const k = canK(sub);
    h += '<div class="card"><div class="card-b flex gap8 wrap between center"><span class="help">' + (k ? 'Sebagai Ketua Tim/Admin, data yang Anda simpan langsung berstatus <b>Terverifikasi</b>.' : 'Data yang dikirim berstatus <b>Menunggu Verifikasi</b>.') + (validasiStrict() ? ' Realisasi melebihi sisa akan ditolak.' : ' Realisasi melebihi sisa hanya diberi peringatan.') + '</span><div class="flex gap8 wrap">' +
      '<button class="btn btn-secondary" id="re-draft" data-act="reSave" data-submit="0"><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>' + ic('save', 'sm') + 'Simpan Draft</button>' +
      '<button class="btn btn-primary" id="re-send" data-act="reSave" data-submit="1"><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>' + ic(k ? 'checkc' : 'send', 'sm') + (k ? 'Simpan &amp; Verifikasi' : 'Kirim ke Verifikasi') + '</button></div></div></div>';
  }
  return h;
};
CHG.reSub = el => { S.vs.real.sub = el.value; render(); };
ACT.reBulan = el => { S.vs.real.bulan = Number(el.dataset.b); render(); };
function realRecalc() {
  const st = S.vs.real, w = realModel(st.bulan, st.sub), sub = st.sub, b = st.bulan, tot = paguSub(sub);
  const sisaHtml = v => '<span class="' + (v < -0.5 ? 'neg' : '') + '">' + fmt(v) + '</span>';
  let tp = 0, tprev = 0, tr = 0, tf = 0;
  w.rows.forEach((r, i) => {
    const pagu = rekPagu(sub, r.rek), prev = realRange(sub, r.rek, 1, b - 1, 'cnt'), t = rowTotal(r), sisa = pagu - prev - t;
    tp += pagu; tprev += prev; tr += t; tf += (tot ? pagu / tot : 0) * num(r.prog);
    if (r.subs) {
      const c = $('#rp-' + i); if (c) c.textContent = fmt(t);
      const cs = $('#rsp-' + i); if (cs) cs.innerHTML = sisaHtml(sisa);
      r.subs.forEach((s, j) => {
        const sr = paguSubUr(sub, r.rek, s.key) - realRangeSubUr(sub, r.rek, s.key, 1, b - 1, 'cnt') - num(s.nilai);
        const c2 = $('#rs-' + i + '-' + j); if (c2) c2.innerHTML = sisaHtml(sr);
        const inp = $('input[data-inp=reNilai][data-i="' + i + '"][data-j="' + j + '"]'); if (inp) inp.classList.toggle('bad', sr < -0.5);
      });
    } else {
      const c = $('#rs-' + i); if (c) c.innerHTML = sisaHtml(sisa);
      const inp = $('input[data-inp=reNilai][data-i="' + i + '"]'); if (inp) inp.classList.toggle('bad', sisa < -0.5);
    }
    const f = $('#rf-' + i); if (f) f.textContent = pct100((tot ? pagu / tot : 0) * num(r.prog), 2);
  });
  $('#rt-n').textContent = fmt(tr); $('#rt-s').textContent = fmt(tp - tprev - tr); $('#rf-t').textContent = pct100(tf, 2);
}
function realCell(w, el) { const r = w.rows[Number(el.dataset.i)]; return el.dataset.j !== undefined ? r.subs[Number(el.dataset.j)] : r; }
INP.reNilai = el => { const w = realModel(S.vs.real.bulan, S.vs.real.sub); realCell(w, el).nilai = Math.max(0, parseNum(el.value)); w.dirty = true; realRecalc(); saveDraftLocal(); };
CHG.reNilaiFmt = el => { const w = realModel(S.vs.real.bulan, S.vs.real.sub), v = realCell(w, el).nilai; el.value = v ? fmt(v) : ''; };
INP.reKet = el => { const w = realModel(S.vs.real.bulan, S.vs.real.sub); realCell(w, el).ket = el.value; w.dirty = true; saveDraftLocal(); };
INP.reProg = el => { const w = realModel(S.vs.real.bulan, S.vs.real.sub); let v = parseNum(el.value); v = Math.max(0, Math.min(100, v)); w.rows[Number(el.dataset.i)].prog = v; w.dirty = true; el.classList.toggle('bad', parseNum(el.value) > 100); realRecalc(); saveDraftLocal(); };
ACT.reTpl = async () => {
  const st = S.vs.real, w = realModel(st.bulan, st.sub), aoa = [['Kode Rekening', 'Uraian (abaikan)', 'Sub Uraian', 'Realisasi', '% Fisik', 'Keterangan']];
  w.rows.forEach(r => { const u = (MI.rek[r.rek] || {}).UraianRekening || ''; if (r.subs) r.subs.forEach(s => aoa.push([r.rek, u, s.nama, s.nilai, r.prog, s.ket])); else aoa.push([r.rek, u, '', r.nilai, r.prog, r.ket]); });
  const help = [['Petunjuk pengisian'], ['1. Satu baris = satu rekening tanpa sub, atau satu sub uraian.'], ['2. Rekening yang punya sub uraian: Kode Rekening diulang di setiap baris sub; isi Realisasi dan Keterangan per sub.'], ['3. Kolom Sub Uraian harus sama persis dengan nama pada Rancangan Kegiatan.'], ['4. % Fisik tetap per rekening (isi pada salah satu baris sub, atau samakan di semua baris sub rekening itu).'], ['5. Total realisasi rekening dijumlah otomatis dari sub-nya.']];
  await xlsxDownload([{ name: 'Realisasi', aoa: aoa, cols: [16, 44, 32, 16, 10, 40] }, { name: 'Petunjuk', aoa: help, cols: [110] }], 'Template_Realisasi_' + slug(st.sub) + '_' + BLN[st.bulan - 1] + '_' + S.year + '.xlsx');
};
ACT.reUp = () => $('#f-real').click();
CHG.reFile = async el => {
  const f = el.files[0]; el.value = ''; if (!f) return;
  try {
    const rows = await readXlsxFile(f), st = S.vs.real, w = realModel(st.bulan, st.sub), errs = []; let n = 0;
    rows.forEach((r, i) => {
      const kode = String(pickKey(r, ['koderekening', 'nomorrekening', 'kode'])).trim(); if (!kode) return;
      const row = w.rows.find(x => x.rek === kode), nmS = sname(pickKey(r, ['suburaian', 'sub-uraian', 'sub']));
      if (!row) { errs.push('Baris ' + (i + 2) + ': rekening ' + kode + ' tidak ada pada rancangan.'); return; }
      let tgt = row;
      if (row.subs) {
        if (!nmS) { errs.push('Baris ' + (i + 2) + ': rekening ' + kode + ' memiliki sub uraian; isi kolom Sub Uraian.'); return; }
        tgt = row.subs.find(x => x.key === skey(nmS));
        if (!tgt) { errs.push('Baris ' + (i + 2) + ': sub uraian “' + nmS + '” tidak ada pada rekening ' + kode + '.'); return; }
      } else if (nmS) { errs.push('Baris ' + (i + 2) + ': rekening ' + kode + ' tidak memiliki sub uraian “' + nmS + '”.'); return; }
      const v = pickKey(r, ['realisasi', 'realisasibulanini', 'nilai']), fp = pickKey(r, ['fisik', '%fisik', 'progres', 'persenfisik']), kt = pickKey(r, ['keterangan']);
      if (v !== '') { const x = parseNum(v); if (x < 0) { errs.push('Baris ' + (i + 2) + ': realisasi negatif.'); return; } tgt.nilai = x; }
      if (fp !== '') { const x = parseNum(fp); if (x < 0 || x > 100) { errs.push('Baris ' + (i + 2) + ': % fisik harus 0–100.'); return; } row.prog = x; }
      if (kt !== '') tgt.ket = String(kt).substr(0, 300);
      n++;
    });
    w.dirty = true; render(); saveDraftLocal();
    if (errs.length) openModal({ title: 'Hasil unggah', body: '<div class="alert a-warn">' + ic('alert') + '<div>' + n + ' baris dimuat; ' + errs.length + ' catatan:</div></div><ul style="margin:12px 0 0 18px">' + errs.slice(0, 20).map(e => '<li>' + esc(e) + '</li>').join('') + '</ul>', foot: '<button class="btn btn-primary" data-act="closeModal">Mengerti</button>' });
    else toast(n + ' baris dimuat. Periksa lalu simpan.', 'ok');
  } catch (e) { toast('Gagal membaca file: ' + e.message, 'err'); }
};
ACT.reSave = async el => {
  const st = S.vs.real, b = st.bulan, sub = st.sub, submit = el.dataset.submit === '1', w = realModel(b, sub), k = canK(sub);
  const over = [];
  w.rows.forEach(r => {
    if (r.subs) r.subs.forEach(s => { if (paguSubUr(sub, r.rek, s.key) - realRangeSubUr(sub, r.rek, s.key, 1, b - 1, 'cnt') - num(s.nilai) < -0.5) over.push(r.rek + ' › ' + s.nama); });
    else if (rekPagu(sub, r.rek) - realRange(sub, r.rek, 1, b - 1, 'cnt') - num(r.nilai) < -0.5) over.push(r.rek);
  });
  if (over.length && validasiStrict()) { toast('Realisasi melebihi sisa anggaran pada: ' + over.join(', ') + '.', 'err', 7000); return; }
  if (over.length && !(await confirmBox('Realisasi melebihi sisa', 'Baris <b>' + esc(over.join(', ')) + '</b> melebihi sisa anggaran. Tetap simpan?', 'Tetap simpan'))) return;
  if (submit && !w.rows.some(r => rowTotal(r) > 0) && !(await confirmBox('Realisasi kosong', 'Seluruh realisasi bulan ini bernilai 0. Tetap ' + (k ? 'verifikasi' : 'kirim') + '?', 'Ya, lanjutkan'))) return;
  const keu = [];
  w.rows.forEach(r => { if (r.subs) r.subs.forEach(s => keu.push({ rek: r.rek, sub: s.nama, nilai: rnd2(s.nilai), ket: s.ket })); else keu.push({ rek: r.rek, nilai: rnd2(r.nilai), ket: r.ket }); });
  const fis = w.rows.map(r => ({ rek: r.rek, prog: rnd2(r.prog) }));
  const stat = submit ? (k ? ST.OK : ST.WAIT) : ST.DRAFT, nowS = nowIsoLocal(), snap = snapshot();
  const meta = { b: b, sub: sub, st: stat, by: S.user.email, at: nowS, ver: stat === ST.OK ? S.user.email : '', vnote: '', vat: stat === ST.OK ? nowS : '' };
  // Optimistic UI: total per rekening + rincian per sub
  P.rk = P.rk.filter(r => !(r.b === b && r.sub === sub)).concat(w.rows.map(r => Object.assign({ rek: r.rek, v: rnd2(rowTotal(r)), ket: r.subs ? '' : r.ket }, meta)));
  P.rksub = P.rksub.filter(r => !(r.b === b && r.sub === sub));
  w.rows.forEach(r => { if (r.subs) r.subs.forEach(s => P.rksub.push({ b: b, sub: sub, rek: r.rek, nama: s.nama, key: s.key, v: rnd2(s.nilai), ket: s.ket, st: stat })); });
  P.rf = P.rf.filter(r => !(r.b === b && r.sub === sub)).concat(fis.map(x => ({ b: b, sub: sub, rek: x.rek, p: x.prog, st: stat })));
  reindex(P); w.dirty = false; w.restored = false; buildNav(); render();
  const r = await api('apiRealisasiSave', S.year, b, sub, keu, fis, submit);
  if (r.success) {
    applySliceReal(b, sub, r.data); lsDel('draft:' + S.user.email + ':' + S.year + ':' + b + ':' + sub); delete W['real|' + S.year + '|' + b + '|' + sub];
    toast(r.message, 'ok'); (r.warnings || []).forEach(m => toast(m, 'warn', 7000)); buildNav(); render();
  } else { restoreSnap(snap); realModel(b, sub).dirty = true; buildNav(); render(); toast(r.message, 'err', 7000); }
};

/* ============================== VERIFIKASI ================================ */
function verifGroups(status) {
  const g = {};
  P.rk.forEach(r => { if (r.st === status && canK(r.sub)) { const k = r.b + '|' + r.sub; (g[k] = g[k] || { key: k, b: r.b, sub: r.sub, by: r.by, at: r.at, ver: r.ver, vat: r.vat, vnote: r.vnote, rows: [] }).rows.push(r); } });
  return Object.keys(g).map(k => g[k]).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
}
/** Rincian satu rekening pada layar Verifikasi; rekening ber-sub diikuti baris per sub uraian. */
function verifRow(g, r) {
  const pg = (P.rancBy[g.sub] || []).find(x => x.rek === r.rek), pagu = pg ? pg.pagu : 0, prev = realRange(g.sub, r.rek, 1, g.b - 1, 'cnt'), sisa = pagu - prev - r.v, f = P.rfBy[g.b + '|' + g.sub + '|' + r.rek];
  const ss = P.rksub.filter(x => x.b === g.b && x.sub === g.sub && x.rek === r.rek);
  let h = '<tr class="' + (ss.length ? 'row-par' : '') + '"><td><span class="code">' + esc(r.rek) + '</span> ' + esc((MI.rek[r.rek] || {}).UraianRekening || '') + (ss.length ? ' <span class="badge b-info">' + ss.length + ' sub uraian</span>' : '') + '</td><td class="n">' + fmt(pagu) + '</td><td class="n">' + fmt(prev) + '</td><td class="n b">' + fmt(r.v) + '</td><td class="n ' + (sisa < -0.5 ? 'neg' : '') + '">' + fmt(sisa) + '</td><td class="n">' + (f ? pct100(f.p) : '-') + '</td><td>' + esc(r.ket) + '</td></tr>';
  ss.forEach(s => {
    const ps = paguSubUr(g.sub, r.rek, s.key), pv = realRangeSubUr(g.sub, r.rek, s.key, 1, g.b - 1, 'cnt'), sr = ps - pv - s.v;
    h += '<tr class="row-sub"><td><div class="sub-ind"><span aria-hidden="true">↳</span>' + esc(s.nama) + '</div></td><td class="n">' + fmt(ps) + '</td><td class="n">' + fmt(pv) + '</td><td class="n b">' + fmt(s.v) + '</td><td class="n ' + (sr < -0.5 ? 'neg' : '') + '">' + fmt(sr) + '</td><td class="n muted">–</td><td>' + esc(s.ket) + '</td></tr>';
  });
  return h;
}
V.verifikasi = function () {
  const st = vstate('verif', { tab: ST.WAIT, open: {} });
  const tabs = [[ST.WAIT, 'Menunggu'], [ST.OK, 'Terverifikasi'], [ST.NO, 'Ditolak']];
  const cnt = {}; tabs.forEach(t => cnt[t[0]] = verifGroups(t[0]).length);
  const list = verifGroups(st.tab);
  let h = head('Verifikasi Realisasi', 'Tinjau realisasi yang dikirim operator. Hanya data terverifikasi yang masuk laporan.', st.tab === ST.WAIT && list.length > 1 ? '<button class="btn btn-primary" data-act="verifAll">' + ic('checkc', 'sm') + 'Setujui Semua (' + list.length + ')</button>' : '');
  h += '<div class="tabs" role="tablist">' + tabs.map(t => '<button class="tab ' + (st.tab === t[0] ? 'active' : '') + '" role="tab" data-act="vTab" data-t="' + t[0] + '">' + t[1] + ' <span class="badge ' + (t[0] === ST.WAIT && cnt[t[0]] ? 'b-warn' : 'b-gray') + '">' + cnt[t[0]] + '</span></button>').join('') + '</div>';
  if (!list.length) return h + '<div class="card">' + emptyState('checkc', st.tab === ST.WAIT ? 'Tidak ada antrean verifikasi' : 'Belum ada data', st.tab === ST.WAIT ? 'Semua realisasi sudah ditinjau.' : '') + '</div>';
  h += '<div class="stack">' + list.map(g => {
    const total = g.rows.reduce((a, r) => a + r.v, 0), open = !!st.open[g.key];
    let d = '<div class="card"><div class="card-b flex gap12 wrap between center"><div style="min-width:240px;flex:1"><div class="flex gap8 center wrap"><b>' + esc(subLabel(g.sub)) + '</b>' + stBadge(g.rows[0].st) + '<span class="badge b-gray">' + BLN_FULL[g.b - 1] + ' ' + S.year + '</span></div><div class="help mt8">Diinput ' + esc(namaOrang(g.by)) + ' · ' + waktuId(g.at) + (g.ver && g.rows[0].st !== ST.WAIT ? ' · Ditinjau ' + esc(namaOrang(g.ver)) + ' ' + waktuId(g.vat) : '') + '</div>' + (g.rows[0].st === ST.NO && g.vnote ? '<div class="err-text mt8">Catatan: ' + esc(g.vnote) + '</div>' : '') + '</div>' +
      '<div class="right"><div class="lbl">Total realisasi</div><div class="b tnum" style="font-size:18px">' + rp(total) + '</div></div><div class="flex gap8 wrap">' +
      '<button class="btn btn-secondary btn-sm" data-act="vOpen" data-k="' + g.key + '" aria-expanded="' + open + '">' + ic(open ? 'eyeoff' : 'eye', 'sm') + (open ? 'Sembunyikan' : 'Rincian') + '</button>' +
      (g.rows[0].st === ST.WAIT ? '<button class="btn btn-secondary btn-sm" style="color:var(--err-t)" data-act="vTolak" data-k="' + g.key + '">' + ic('x', 'sm') + 'Tolak</button><button class="btn btn-primary btn-sm" data-act="vSetuju" data-k="' + g.key + '">' + ic('check', 'sm') + 'Setujui</button>' : '') + '</div></div>';
    if (open) {
      d += '<div class="tbl-wrap"><table class="t"><thead><tr><th>Rekening / Sub Uraian</th><th class="n">Pagu</th><th class="n">s.d. Bulan Lalu</th><th class="n">Realisasi</th><th class="n">Sisa</th><th class="n">% Fisik</th><th>Keterangan</th></tr></thead><tbody>' +
        g.rows.map(r => verifRow(g, r)).join('') + '</tbody></table></div>';
    }
    return d + '</div>';
  }).join('') + '</div>';
  return h;
};
ACT.vTab = el => { S.vs.verif.tab = el.dataset.t; render(); };
ACT.vOpen = el => { const o = S.vs.verif.open; o[el.dataset.k] = !o[el.dataset.k]; render(); };
async function verifApply(g, aksi, catatan) {
  const target = aksi === 'setuju' ? ST.OK : ST.NO, nowS = nowIsoLocal(), snap = snapshot();
  P.rk.forEach(r => { if (r.b === g.b && r.sub === g.sub && r.st === ST.WAIT) { r.st = target; r.ver = S.user.email; r.vnote = catatan || ''; r.vat = nowS; } });
  P.rf.forEach(r => { if (r.b === g.b && r.sub === g.sub && r.st === ST.WAIT) r.st = target; });
  P.rksub.forEach(r => { if (r.b === g.b && r.sub === g.sub && r.st === ST.WAIT) r.st = target; });
  reindex(P); buildNav(); render();
  const r = await api('apiVerifikasi', S.year, g.b, g.sub, aksi, catatan || '');
  if (r.success) { applySliceReal(g.b, g.sub, r.data); toast(r.message, 'ok'); buildNav(); render(); return true; }
  restoreSnap(snap); buildNav(); render(); toast(r.message, 'err'); return false;
}
ACT.vSetuju = async el => { const g = verifGroups(ST.WAIT).find(x => x.key === el.dataset.k); if (g) await verifApply(g, 'setuju', ''); };
ACT.vTolak = el => {
  const key = el.dataset.k;
  openModal({ title: 'Tolak realisasi', body: '<p class="mb16">Berikan catatan agar operator dapat memperbaiki data.</p><div class="field"><label for="tl-cat">Catatan penolakan (wajib)</label><textarea class="txa" id="tl-cat" maxlength="300" placeholder="Contoh: Nilai belanja perjalanan dinas belum sesuai bukti."></textarea><div class="err-text" id="tl-err"></div></div>',
    foot: '<button class="btn btn-secondary" data-act="closeModal">Batal</button><button class="btn btn-danger" data-act="vTolakGo" data-k="' + esc(key) + '">Tolak Realisasi</button>' });
};
ACT.vTolakGo = async el => {
  const cat = $('#tl-cat').value.trim(); if (!cat) { $('#tl-err').textContent = 'Catatan wajib diisi.'; return; }
  const g = verifGroups(ST.WAIT).find(x => x.key === el.dataset.k); closeModal(); if (g) await verifApply(g, 'tolak', cat);
};
ACT.verifAll = async () => {
  const list = verifGroups(ST.WAIT);
  if (!(await confirmBox('Setujui semua', 'Anda akan menyetujui <b>' + list.length + '</b> laporan realisasi sekaligus. Lanjutkan?', 'Setujui Semua'))) return;
  let ok = 0; for (const g of list) { if (await verifApply(g, 'setuju', '')) ok++; else break; }
  if (ok === list.length) toast(ok + ' laporan disetujui.', 'ok');
};
/* ================================ LAPORAN ================================= */
const TW = [[1, 3], [4, 6], [7, 9], [10, 12]], SEM = [[1, 6], [7, 12]];
function lapSubs(st) { return (st.sub ? [st.sub] : P.subs).filter(s => (P.rancBy[s] || []).length); }
function cellFmt(t, v) { if (v === null || v === undefined) return '<span class="muted">–</span>'; return t === 'rp' ? fmt(v) : t === 'pct' ? pct(v) : t === 'pct100' ? pct100(v) : esc(v); }
function lapPeriode(st) {
  if (st.tab === 'tw') return { from: TW[st.tw - 1][0], to: TW[st.tw - 1][1], label: 'Triwulan ' + ROMAWI[st.tw] + ' Tahun ' + S.year + ' (' + BLN_FULL[TW[st.tw - 1][0] - 1] + ' – ' + BLN_FULL[TW[st.tw - 1][1] - 1] + ')' };
  if (st.tab === 'sem') return { from: SEM[st.sem - 1][0], to: SEM[st.sem - 1][1], label: 'Semester ' + ROMAWI[st.sem] + ' Tahun ' + S.year + ' (' + BLN_FULL[SEM[st.sem - 1][0] - 1] + ' – ' + BLN_FULL[SEM[st.sem - 1][1] - 1] + ')' };
  return { from: st.bulan, to: st.bulan, label: 'Bulan ' + BLN_FULL[st.bulan - 1] + ' Tahun ' + S.year };
}
/** Bangun model laporan (dipakai untuk tampilan HTML dan ekspor Excel). Hanya data Terverifikasi. */
function lapModel(st) {
  const subs = lapSubs(st), per = lapPeriode(st), tab = st.tab, mode = 'ok';
  const m = { tab: tab, per: per.label, cols: [], rows: [], summary: [] };
  const calcs = subs.map(s => subCalc(s, per.from, per.to, mode));
  const sum = k => calcs.reduce((a, c) => a + c[k], 0);
  const pagu = sum('pagu');
  const kegName = s => { const g = kegOfSub(s); return g ? g.NamaKegiatan : ''; };
  const subName = s => s + ' — ' + ((MI.sub[s] || {}).NamaSubKegiatan || '');
  // Rekening ber-sub: baris rekening (total) + rincian sub (tampil bila dibuka)
  const addRow = (c, i, v, dv) => {
    const row = { k: 'row', v: v };
    if (i.subs && i.subs.length) { row.key = c.sub + '|' + i.kode; row.open = lapOpen(row.key); row.det = i.subs.map(sb => ({ v: dv(sb) })); }
    m.rows.push(row);
  };
  if (tab === 'keu') {
    m.title = 'Laporan Realisasi Keuangan';
    m.cols = [{ h: 'Nama Kegiatan', t: 'txt', xl: 1, w: 34 }, { h: 'Kode & Nama Sub Kegiatan', t: 'txt', xl: 1, w: 44 }, { h: 'Kode Rekening', t: 'txt', w: 16 }, { h: 'Uraian', t: 'txt', w: 46 }, { h: 'Pagu', t: 'rp', w: 16 },
      { h: 'Realisasi Bulan Ini', t: 'rp', w: 18 }, { h: 'Realisasi s.d. Bulan Lalu', t: 'rp', w: 20 }, { h: 'Realisasi s.d. Bulan Ini', t: 'rp', w: 20 }, { h: 'Sisa Anggaran', t: 'rp', w: 16 }];
    calcs.forEach(c => {
      m.rows.push({ k: 'grp', label: subName(c.sub) + '  ·  ' + kegName(c.sub) });
      c.items.forEach(i => addRow(c, i, [kegName(c.sub), subName(c.sub), i.kode, i.uraian, i.pagu, i.realPer, i.realPrev, i.realCum, i.sisa],
        sb => [kegName(c.sub), subName(c.sub), i.kode, '↳ ' + sb.nama, sb.pagu, sb.realPer, sb.realPrev, sb.realCum, sb.sisa]));
      m.rows.push({ k: 'sub', v: ['', '', '', 'Subtotal ' + c.sub, c.pagu, c.realPer, c.realPrev, c.realCum, c.sisa] });
    });
    m.rows.push({ k: 'tot', v: ['', '', '', 'TOTAL', pagu, sum('realPer'), sum('realPrev'), sum('realCum'), sum('sisa')] });
    m.summary = [['Total Pagu', rp(pagu)], ['Realisasi Bulan Ini', rp(sum('realPer'))], ['Realisasi s.d. Bulan Lalu', rp(sum('realPrev'))], ['Realisasi s.d. Bulan Ini', rp(sum('realCum'))], ['Total Sisa', rp(sum('sisa'))]];
  } else if (tab === 'fisik') {
    m.title = 'Laporan Realisasi Fisik dan Keuangan';
    m.cols = [{ h: 'Nama Kegiatan', t: 'txt', xl: 1, w: 34 }, { h: 'Kode & Nama Sub Kegiatan', t: 'txt', xl: 1, w: 44 }, { h: 'Kode Rekening', t: 'txt', w: 16 }, { h: 'Uraian', t: 'txt', w: 44 }, { h: 'Pagu', t: 'rp', w: 16 }, { h: 'Realisasi s.d. Bulan Ini', t: 'rp', w: 20 },
      { h: '% Rencana Fisik', t: 'pct', w: 12 }, { h: '% Realisasi Fisik', t: 'pct100', w: 12 }, { h: '% Target Keuangan', t: 'pct', w: 12 }, { h: '% Realisasi Keuangan', t: 'pct', w: 12 }, { h: 'Keterangan', t: 'txt', w: 30 }];
    calcs.forEach(c => {
      m.rows.push({ k: 'grp', label: subName(c.sub) + '  ·  ' + kegName(c.sub) });
      c.items.forEach(i => addRow(c, i, [kegName(c.sub), subName(c.sub), i.kode, i.uraian, i.pagu, i.realCum, i.pTgt, i.prog, i.pTgt, i.pReal, i.ket],
        sb => [kegName(c.sub), subName(c.sub), i.kode, '↳ ' + sb.nama, sb.pagu, sb.realCum, sb.pTgt, null, sb.pTgt, sb.pReal, '']));
      m.rows.push({ k: 'sub', v: ['', '', '', 'Subtotal ' + c.sub, c.pagu, c.realCum, c.pTgt, c.fisik, c.pTgt, c.pReal, ''] });
    });
    const tg = sum('tgtCum'), rc = sum('realCum'), fis = pagu ? calcs.reduce((a, c) => a + c.fisik * c.pagu, 0) / pagu : 0;
    m.rows.push({ k: 'tot', v: ['', '', '', 'TOTAL', pagu, rc, pagu ? tg / pagu : 0, fis, pagu ? tg / pagu : 0, pagu ? rc / pagu : 0, ''] });
    m.summary = [['Total Pagu', rp(pagu)], ['Rencana % Fisik', pct(pagu ? tg / pagu : 0)], ['% Realisasi Fisik (Report)', pct100(fis)], ['Rencana % Keuangan', pct(pagu ? tg / pagu : 0)], ['% Realisasi Keuangan', pct(pagu ? rc / pagu : 0)], ['Sisa Anggaran', rp(sum('sisa'))]];
  } else {
    const len = per.to - per.from + 1, ml = [];
    for (let b = per.from; b <= per.to; b++) ml.push(b);
    m.title = tab === 'tw' ? 'Laporan Realisasi Keuangan per Triwulan' : 'Laporan Realisasi Keuangan per Semester';
    m.cols = [{ h: 'Nama Kegiatan', t: 'txt', xl: 1, w: 34 }, { h: 'Kode & Nama Sub Kegiatan', t: 'txt', xl: 1, w: 44 }, { h: 'Kode Rekening', t: 'txt', w: 16 }, { h: 'Uraian', t: 'txt', w: 40 }, { h: 'Pagu', t: 'rp', w: 16 }]
      .concat(ml.map(b => ({ h: BLN[b - 1], t: 'rp', w: 14 })))
      .concat([{ h: 'Realisasi Periode', t: 'rp', w: 18 }, { h: 'Realisasi s.d. Periode Lalu', t: 'rp', w: 20 }, { h: 'Realisasi s.d. Periode Ini', t: 'rp', w: 20 }, { h: 'Sisa Anggaran', t: 'rp', w: 16 }, { h: '% Realisasi', t: 'pct', w: 11 }]);
    const mv = (sub, rek) => ml.map(b => realOf(sub, rek, b, mode));
    calcs.forEach(c => {
      m.rows.push({ k: 'grp', label: subName(c.sub) + '  ·  ' + kegName(c.sub) });
      const monthTot = Array(len).fill(0);
      c.items.forEach(i => {
        const v = mv(c.sub, i.kode); v.forEach((x, j) => monthTot[j] += x);
        addRow(c, i, [kegName(c.sub), subName(c.sub), i.kode, i.uraian, i.pagu].concat(v, [i.realPer, i.realPrev, i.realCum, i.sisa, i.pReal]),
          sb => [kegName(c.sub), subName(c.sub), i.kode, '↳ ' + sb.nama, sb.pagu].concat(ml.map(b => realOfSubUr(c.sub, i.kode, sb.key, b, mode)), [sb.realPer, sb.realPrev, sb.realCum, sb.sisa, sb.pReal]));
      });
      m.rows.push({ k: 'sub', v: ['', '', '', 'Subtotal ' + c.sub, c.pagu].concat(monthTot, [c.realPer, c.realPrev, c.realCum, c.sisa, c.pReal]) });
    });
    const mt = ml.map(b => calcs.reduce((a, c) => a + c.items.reduce((x, i) => x + realOf(c.sub, i.kode, b, mode), 0), 0));
    m.rows.push({ k: 'tot', v: ['', '', '', 'TOTAL', pagu].concat(mt, [sum('realPer'), sum('realPrev'), sum('realCum'), sum('sisa'), pagu ? sum('realCum') / pagu : 0]) });
    m.summary = [['Total Pagu', rp(pagu)], ['Realisasi Periode', rp(sum('realPer'))], ['Realisasi s.d. Periode Lalu', rp(sum('realPrev'))], ['Realisasi s.d. Periode Ini', rp(sum('realCum'))], ['Total Sisa', rp(sum('sisa'))]];
  }
  const dets = m.rows.filter(r => r.det);
  m.nDet = dets.length; m.allOpen = dets.length > 0 && dets.every(r => r.open);
  return m;
}
function lapSheetHtml(m) {
  const s = S.settings, vis = m.cols.map((c, i) => c.xl ? -1 : i).filter(i => i >= 0);
  let h = '<div class="sheet" id="lap-sheet"><div class="kop">' + (s.LOGO_URL ? '<img alt="" src="' + esc(s.LOGO_URL) + '" crossorigin="anonymous">' : '') + '<div><div class="k1">' + esc(s.NAMA_INSTANSI) + '</div><div class="k2">' + esc(s.ALAMAT_INSTANSI) + '</div></div></div>' +
    '<h4>' + esc(m.title) + '</h4><div class="per">' + esc(m.per) + '</div>' +
    '<div class="sum-grid">' + m.summary.map(x => '<div><small>' + esc(x[0]) + '</small><b>' + esc(x[1]) + '</b></div>').join('') + '</div>' +
    '<div class="tbl-wrap"><table class="t"><thead><tr>' + vis.map(i => '<th class="' + (m.cols[i].t === 'txt' ? '' : 'n') + '">' + esc(m.cols[i].h) + '</th>').join('') + '</tr></thead><tbody>';
  m.rows.forEach(r => {
    if (r.k === 'grp') h += '<tr class="grp"><td colspan="' + vis.length + '">' + esc(r.label) + '</td></tr>';
    else {
      h += '<tr class="' + (r.k === 'tot' || r.k === 'sub' ? 'tot' : '') + (r.det ? ' has-det' : '') + '">' + vis.map(i => '<td class="' + (m.cols[i].t === 'txt' ? '' : 'n') + (m.cols[i].t === 'rp' && r.v[i] < 0 ? ' neg' : '') + '">' + cellFmt(m.cols[i].t, r.v[i]) +
        (r.det && i === 3 ? '<span class="no-print"><button type="button" class="rinc" data-act="lapRinc" data-k="' + esc(r.key) + '" aria-expanded="' + r.open + '">' + (r.open ? '▾' : '▸') + ' Rincian (' + r.det.length + ')</button></span>' : '') + '</td>').join('') + '</tr>';
      if (r.det && r.open) r.det.forEach(d => { h += '<tr class="det">' + vis.map(i => '<td class="' + (m.cols[i].t === 'txt' ? '' : 'n') + (m.cols[i].t === 'rp' && d.v[i] < 0 ? ' neg' : '') + (i === 2 ? ' muted' : '') + '">' + cellFmt(m.cols[i].t, d.v[i]) + '</td>').join('') + '</tr>'; });
    }
  });
  h += '</tbody></table></div><p class="help" style="margin-top:8px">Catatan: hanya data berstatus Terverifikasi yang dimuat dalam laporan ini.</p>' +
    '<div class="ttd"><div>' + esc(s.TTD2_JABATAN || '') + '<div class="sp"></div><b><u>' + esc(s.TTD2_NAMA || '(.....................)') + '</u></b><div>' + (s.TTD2_NIP ? 'NIP. ' + esc(s.TTD2_NIP) : '') + '</div></div>' +
    '<div>' + esc(s.KOTA_TTD ? s.KOTA_TTD + ', ' : '') + S.today.d + ' ' + BLN_FULL[S.today.m - 1] + ' ' + S.today.y + '<br>' + esc(s.TTD1_JABATAN || '') + '<div class="sp"></div><b><u>' + esc(s.TTD1_NAMA || '(.....................)') + '</u></b><div>' + (s.TTD1_NIP ? 'NIP. ' + esc(s.TTD1_NIP) : '') + '</div></div></div></div>';
  return h;
}
V.laporan = function () {
  const st = vstate('lap', { tab: 'keu', sub: '', bulan: defaultMonth(), tw: 1, sem: 1, open: {} });
  if (!P.subs.length) return head('Laporan', '') + '<div class="card">' + emptyState('inbox', 'Belum ada Sub Kegiatan', 'Hubungi Super Admin untuk mendapat penugasan.') + '</div>';
  const tabs = [['keu', 'Realisasi Keuangan'], ['fisik', 'Fisik & Keuangan'], ['tw', 'Per Triwulan'], ['sem', 'Per Semester']];
  let h = head('Laporan ' + S.year, 'Pratinjau laporan resmi. Hanya data terverifikasi yang dimuat.',
    '<button class="btn btn-secondary" data-act="lapXls">' + ic('sheet', 'sm') + 'Excel</button><button class="btn btn-secondary" data-act="lapPrint">' + ic('printer', 'sm') + 'Cetak</button><button class="btn btn-secondary" id="lap-pdf" data-act="lapPdf"><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>' + ic('download', 'sm') + 'PDF</button><button class="btn btn-primary" id="lap-arsip" data-act="lapArsip"><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>' + ic('archive', 'sm') + 'Arsipkan ke Drive</button>');
  h += '<div class="tabs" role="tablist">' + tabs.map(t => '<button class="tab ' + (st.tab === t[0] ? 'active' : '') + '" role="tab" aria-selected="' + (st.tab === t[0]) + '" data-act="lapTab" data-t="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';
  h += '<div class="filters"><div class="field grow"><label for="lp-sub">Sub Kegiatan</label><select class="sel" id="lp-sub" data-chg="lapSub"><option value="">Semua Sub Kegiatan</option>' + P.subs.map(k => '<option value="' + esc(k) + '"' + (k === st.sub ? ' selected' : '') + '>' + esc(subLabel(k)) + '</option>').join('') + '</select></div>';
  if (st.tab === 'keu' || st.tab === 'fisik') h += '<div class="field"><label for="lp-b">Bulan</label><select class="sel" id="lp-b" data-chg="lapB">' + BLN_FULL.map((b, i) => '<option value="' + (i + 1) + '"' + (st.bulan === i + 1 ? ' selected' : '') + '>' + b + '</option>').join('') + '</select></div>';
  if (st.tab === 'tw') h += '<div class="field"><label for="lp-tw">Triwulan</label><select class="sel" id="lp-tw" data-chg="lapTw">' + [1, 2, 3, 4].map(i => '<option value="' + i + '"' + (st.tw === i ? ' selected' : '') + '>Triwulan ' + ROMAWI[i] + '</option>').join('') + '</select></div>';
  if (st.tab === 'sem') h += '<div class="field"><label for="lp-sm">Semester</label><select class="sel" id="lp-sm" data-chg="lapSm">' + [1, 2].map(i => '<option value="' + i + '"' + (st.sem === i ? ' selected' : '') + '>Semester ' + ROMAWI[i] + '</option>').join('') + '</select></div>';
  const m = lapModel(st);
  if (m.nDet) h += '<div class="field no-print" style="align-self:flex-end"><button class="btn btn-secondary" data-act="lapRincAll" aria-pressed="' + m.allOpen + '">' + ic(m.allOpen ? 'eyeoff' : 'eye', 'sm') + (m.allOpen ? 'Sembunyikan' : 'Tampilkan') + ' rincian sub uraian</button></div>';
  h += '</div>';
  if (!m.rows.length) return h + '<div class="card">' + emptyState('inbox', 'Tidak ada data untuk dilaporkan', 'Belum ada rancangan pada Sub Kegiatan yang dipilih.') + '</div>';
  return h + lapSheetHtml(m);
};
ACT.lapTab = el => { S.vs.lap.tab = el.dataset.t; render(); };
ACT.lapRinc = el => { const o = S.vs.lap.open; o[el.dataset.k] = !o[el.dataset.k]; render(); };
ACT.lapRincAll = () => {
  const st = S.vs.lap, m = lapModel(st), keys = m.rows.filter(r => r.det).map(r => r.key);
  if (m.allOpen) st.open = {}; else keys.forEach(k => { st.open[k] = true; });
  render();
};
function lapOpen(key) { return !!(S.vs.lap.open || {})[key]; }
CHG.lapSub = el => { S.vs.lap.sub = el.value; render(); };
CHG.lapB = el => { S.vs.lap.bulan = Number(el.value); render(); };
CHG.lapTw = el => { S.vs.lap.tw = Number(el.value); render(); };
CHG.lapSm = el => { S.vs.lap.sem = Number(el.value); render(); };
ACT.lapPrint = () => { try { window.print(); } catch (e) { toast('Cetak tidak tersedia di tampilan ini. Gunakan tombol PDF.', 'warn'); } };
function lapFileName(ext) { const st = S.vs.lap, p = lapPeriode(st); return 'Laporan_' + st.tab.toUpperCase() + '_' + (st.sub ? slug(st.sub) + '_' : '') + slug(p.label) + '.' + ext; }
ACT.lapXls = async () => {
  const m = lapModel(S.vs.lap); if (!m.rows.length) { toast('Tidak ada data.', 'err'); return; }
  const X = await needXlsx(), s = S.settings, aoa = [[s.NAMA_INSTANSI], [s.ALAMAT_INSTANSI], [], [m.title.toUpperCase()], [m.per], []];
  m.summary.forEach(x => aoa.push([x[0], x[1]]));
  aoa.push([]); const hr = aoa.length; aoa.push(m.cols.map(c => c.h));
  const fmts = [];
  m.rows.forEach(r => {
    if (r.k === 'grp') { aoa.push([r.label]); fmts.push(null); return; }
    const conv = vv => vv.map((v, i) => v === null ? '' : (m.cols[i].t === 'pct100' ? num(v) / 100 : v));
    aoa.push(conv(r.v)); fmts.push(r.k);
    if (r.det && r.open) r.det.forEach(d => { aoa.push(conv(d.v)); fmts.push('det'); });   // Excel: hanya rincian yang sedang dibuka
  });
  const ws = X.utils.aoa_to_sheet(aoa);
  m.cols.forEach((c, ci) => { for (let ri = hr + 1; ri < aoa.length; ri++) { const a = X.utils.encode_cell({ r: ri, c: ci }); if (ws[a] && typeof ws[a].v === 'number') ws[a].z = (c.t === 'pct' || c.t === 'pct100') ? '0.00%' : '#,##0'; } });
  ws['!cols'] = m.cols.map(c => ({ wch: c.w || 14 }));
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Laporan'); await saveXlsx(wb, lapFileName('xlsx'));
  toast('File Excel diunduh.', 'ok');
};
async function lapPdfBlob() {
  const H = await needH2P(), el = $('#lap-sheet'); if (!el) throw new Error('Tidak ada laporan untuk dibuat PDF.');
  const opt = { margin: [8, 8, 8, 8], filename: lapFileName('pdf'), image: { type: 'jpeg', quality: 0.96 }, html2canvas: { scale: 2, useCORS: true, scrollX: 0, scrollY: 0, windowWidth: 1280 }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }, pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' } };
  el.classList.add('pdf-mode');            // sembunyikan tombol layar (Rincian) selama PDF dibuat
  try { return await H().set(opt).from(el).outputPdf('blob'); } finally { el.classList.remove('pdf-mode'); }
}
ACT.lapPdf = async el => {
  busyBtn(el, true);
  try { const b = await lapPdfBlob(); downloadBlob(b, lapFileName('pdf')); toast('PDF diunduh.', 'ok'); }
  catch (e) { toast('Gagal membuat PDF: ' + e.message, 'err'); } finally { busyBtn(el, false); }
};
ACT.lapArsip = async el => {
  busyBtn(el, true);
  try {
    const b = await lapPdfBlob();
    const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error('Gagal membaca PDF')); fr.readAsDataURL(b); });
    const r = await api('apiArsip', b64, lapFileName('pdf'), S.year);
    if (r.success) openModal({ title: 'Laporan diarsipkan', body: '<div class="alert a-ok">' + ic('check') + '<div>Berkas tersimpan di Google Drive (folder <b>Arsip Laporan</b>).</div></div><p class="mt16"><a href="' + esc(r.data.url) + '" target="_blank" rel="noopener">' + esc(r.data.name) + '</a></p>', foot: '<button class="btn btn-primary" data-act="closeModal">Selesai</button>' });
    else toast(r.message, 'err');
  } catch (e) { toast('Gagal mengarsipkan: ' + e.message, 'err'); } finally { busyBtn(el, false); }
};

/* ============================ PERBANDINGAN TAHUN ========================== */
function withYear(y, fn) { const old = P; P = YC[y]; try { return fn(); } finally { P = old; } }
function yearMetrics(y, sub) {
  return withYear(y, () => {
    const subs = (sub ? [sub] : P.subs).filter(s => (P.rancBy[s] || []).length);
    const d = dashData(subs, 12);
    return { y: y, pagu: d.pagu, tgt: d.tgtCum, real: d.realCum, fisik: d.fisik, sisa: d.pagu - d.realCum, serap: d.pagu ? d.realCum / d.pagu : 0, nSub: subs.length };
  });
}
async function loadYears(list) {
  S._loadingY = true;
  for (const y of list) { if (YC[y]) continue; const r = await api('apiYear', y); if (r.success) setYear(y, r.data); }
  S._loadingY = false; if (S.view === 'banding') render();
}
V.banding = function () {
  const ys = S.years.slice().sort(), st = vstate('banding', { sub: '', from: ys[0], to: ys[ys.length - 1] });
  if (ys.indexOf(st.from) < 0) st.from = ys[0]; if (ys.indexOf(st.to) < 0) st.to = ys[ys.length - 1];
  if (st.from > st.to) { const t = st.from; st.from = st.to; st.to = t; }
  const range = ys.filter(y => y >= st.from && y <= st.to), missing = range.filter(y => !YC[y]);
  if (missing.length && !S._loadingY) loadYears(missing);
  const allSubs = Object.keys(MI.subAny).sort();
  let h = head('Perbandingan Kinerja Antar Tahun', 'Bandingkan pagu, realisasi, dan capaian fisik untuk Sub Kegiatan yang sama.',
    '<button class="btn btn-secondary" data-act="bdXls"' + (missing.length ? ' disabled' : '') + '>' + ic('sheet', 'sm') + 'Excel</button>');
  h += '<div class="filters"><div class="field grow"><label for="bd-sub">Sub Kegiatan</label><select class="sel" id="bd-sub" data-chg="bdSub"><option value="">Semua Sub Kegiatan</option>' + allSubs.map(k => '<option value="' + esc(k) + '"' + (k === st.sub ? ' selected' : '') + '>' + esc(subLabel(k)) + '</option>').join('') + '</select></div>' +
    '<div class="field"><label for="bd-f">Dari tahun</label><select class="sel" id="bd-f" data-chg="bdFrom">' + ys.map(y => '<option' + (y === st.from ? ' selected' : '') + '>' + y + '</option>').join('') + '</select></div>' +
    '<div class="field"><label for="bd-t">Sampai tahun</label><select class="sel" id="bd-t" data-chg="bdTo">' + ys.map(y => '<option' + (y === st.to ? ' selected' : '') + '>' + y + '</option>').join('') + '</select></div></div>';
  if (missing.length) return h + '<div class="card card-b"><div class="skel" style="height:260px"></div><p class="help mt8">Memuat data tahun ' + missing.join(', ') + '…</p></div>';
  const rows = range.map(y => yearMetrics(y, st.sub));
  S._bd = rows;
  h += '<div class="card mb16"><div class="card-h"><h3>Grafik Perbandingan</h3><span class="sub">Batang = pagu &amp; realisasi · garis = % serapan</span></div><div class="card-b">' +
    chartBars(range, [{ name: 'Pagu', color: C_GRAY, vals: rows.map(r => r.pagu) }, { name: 'Realisasi', color: C_NAVY, vals: rows.map(r => r.real) }], rows.map(r => r.serap), '% serapan') + '</div></div>';
  h += '<div class="card"><div class="tbl-wrap"><table class="t"><thead><tr><th>Tahun</th><th class="n">Jumlah Sub</th><th class="n">Pagu</th><th class="n">Rencana Kas</th><th class="n">Realisasi</th><th class="n">% Serapan</th><th class="n">% Fisik (terbobot)</th><th class="n">Sisa</th><th class="n">Δ Realisasi vs Tahun Lalu</th></tr></thead><tbody>' +
    rows.map((r, i) => { const prev = rows[i - 1], dl = prev && prev.real ? (r.real - prev.real) / prev.real : null;
      return '<tr><td class="b">' + r.y + '</td><td class="n">' + r.nSub + '</td><td class="n">' + fmt(r.pagu) + '</td><td class="n">' + fmt(r.tgt) + '</td><td class="n">' + fmt(r.real) + '</td><td class="n b">' + pct(r.serap) + '</td><td class="n">' + pct100(r.fisik) + '</td><td class="n">' + fmt(r.sisa) + '</td><td class="n">' + (dl === null ? '—' : '<span class="' + (dl < 0 ? 'neg' : '') + '">' + (dl > 0 ? '+' : '') + pct(dl) + '</span>') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  return h;
};
CHG.bdSub = el => { S.vs.banding.sub = el.value; render(); };
CHG.bdFrom = el => { S.vs.banding.from = el.value; render(); };
CHG.bdTo = el => { S.vs.banding.to = el.value; render(); };
ACT.bdXls = async () => {
  const rows = S._bd || [], st = S.vs.banding;
  await xlsxDownload([{ name: 'Perbandingan', aoa: [['Perbandingan Kinerja Antar Tahun — ' + (st.sub ? subLabel(st.sub) : 'Semua Sub Kegiatan')], [], ['Tahun', 'Jumlah Sub', 'Pagu', 'Rencana Kas', 'Realisasi', '% Serapan', '% Fisik (terbobot)', 'Sisa']].concat(rows.map(r => [r.y, r.nSub, r.pagu, r.tgt, r.real, r.serap, r.fisik / 100, r.sisa])), cols: [10, 12, 18, 18, 18, 12, 16, 18] }], 'Perbandingan_Tahun_' + st.from + '-' + st.to + '.xlsx');
};

/* ================================ ANALISIS AI ============================= */
V.ai = function () {
  const st = vstate('ai', { sub: '', tipe: 'bulan', n: defaultMonth(), res: null });
  if (!P.subsK.length) return head('Analisis AI', '') + '<div class="card">' + emptyState('inbox', 'Tidak ada Sub Kegiatan', 'Analisis AI hanya untuk Ketua Tim dan Super Admin.') + '</div>';
  if (!st.sub || P.subsK.indexOf(st.sub) < 0) st.sub = P.subsK[0];
  const maxN = st.tipe === 'bulan' ? 12 : st.tipe === 'triwulan' ? 4 : st.tipe === 'semester' ? 2 : 1;
  if (st.n > maxN) st.n = maxN; if (st.n < 1) st.n = 1;
  const q = S.ai || { used: 0, max: 0 }, hab = q.used >= q.max;
  let h = head('Analisis & Laporan AI', 'Narasi analisis, deteksi deviasi, dan rekomendasi dari data terverifikasi.', '<span class="badge ' + (hab ? 'b-err' : 'b-info') + '" title="Kuota harian">' + ic('sparkles', 'sm') + 'Kuota hari ini: ' + q.used + '/' + q.max + '</span>');
  h += '<div class="card mb16"><div class="card-b"><div class="filters" style="margin:0">' + subSelect('ai-sub', 'aiSub', st.sub, P.subsK) +
    '<div class="field"><label>Periode</label><div class="seg" role="group">' + [['bulan', 'Bulan'], ['triwulan', 'Triwulan'], ['semester', 'Semester'], ['tahun', 'Tahun']].map(t => '<button class="' + (st.tipe === t[0] ? 'active' : '') + '" data-act="aiTipe" data-t="' + t[0] + '">' + t[1] + '</button>').join('') + '</div></div>' +
    (st.tipe !== 'tahun' ? '<div class="field"><label for="ai-n">' + (st.tipe === 'bulan' ? 'Bulan' : st.tipe === 'triwulan' ? 'Triwulan' : 'Semester') + '</label><select class="sel" id="ai-n" data-chg="aiN">' + Array.from({ length: maxN }, (_, i) => i + 1).map(i => '<option value="' + i + '"' + (st.n === i ? ' selected' : '') + '>' + (st.tipe === 'bulan' ? BLN_FULL[i - 1] : ROMAWI[i]) + '</option>').join('') + '</select></div>' : '') +
    '<div class="field"><label class="sr-only">Aksi</label><button class="btn btn-primary" id="ai-go" data-act="aiGo"><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>' + ic('sparkles', 'sm') + 'Buat Analisis</button></div></div>' +
    '<p class="help mt8">Hasil identik untuk data yang sama diambil dari cache dan tidak memakai kuota. Hanya data berstatus Terverifikasi yang dianalisis.</p></div></div>';
  const r = st.res;
  if (!r) return h + '<div class="card">' + emptyState('sparkles', 'Belum ada analisis', 'Pilih Sub Kegiatan dan periode, lalu klik <b>Buat Analisis</b>.') + '</div>';
  const m = r.metrik, sk = m.skor, col = sk >= 80 ? C_OK : sk >= 60 ? C_WARN : C_ERR;
  h += '<div class="card mb16"><div class="card-b flex gap16 wrap center" style="gap:20px"><div class="ai-score" style="--p:' + sk + ';--c:' + col + '" role="img" aria-label="Skor kinerja ' + sk + ' dari 100"><span>' + sk + '</span></div><div style="flex:1;min-width:240px"><div class="flex gap8 wrap center"><h3 style="font-size:18px">' + esc(subLabel(r.sub)) + '</h3><span class="badge b-gray">' + esc(r.periode) + '</span><span class="badge ' + (r.sumber === 'gemini' ? 'b-gold' : 'b-info') + '">' + (r.sumber === 'gemini' ? 'Gemini AI' : 'Berbasis aturan') + '</span>' + (r.cached ? '<span class="badge b-gray">Dari cache</span>' : '') + '</div><p class="help mt8">Skor kinerja (0–100) dihitung dari deviasi serapan dan jumlah temuan. Dibuat ' + waktuId(r.dibuat) + '.</p></div></div></div>';
  h += '<div class="grid g4 mb16">' + [['Pagu', rp(m.pagu)], ['Rencana Periode', rp(m.targetPeriode)], ['Realisasi Periode', rp(m.realisasiPeriode)], ['Serapan Periode', m.targetPeriode > 0 ? pct(m.serapanPeriode) : '—'], ['Realisasi Kumulatif', rp(m.realisasiKumulatif)], ['Serapan thd Pagu', pct(m.serapanTerhadapPagu)], ['Fisik Terbobot', pct100(m.fisikTerbobot)], ['Deviasi Total', m.targetPeriode > 0 ? (m.deviasiTotal > 0 ? '+' : '') + pct(m.deviasiTotal) : '—']].map(x => '<div class="card kpi"><div class="l">' + x[0] + '</div><div class="v" style="font-size:18px">' + x[1] + '</div></div>').join('') + '</div>';
  h += '<div class="g-main"><div class="stack"><div class="card"><div class="card-h"><h3>Narasi Analisis</h3><button class="btn btn-ghost btn-sm" data-act="aiCopy">' + ic('copy', 'sm') + 'Salin</button></div><div class="card-b stack">' + r.narasi.map(p => '<p>' + esc(p) + '</p>').join('') + '</div></div>' +
    '<div class="card"><div class="card-h"><h3>Rekomendasi</h3></div><div class="card-b stack">' + r.rekomendasi.map((x, i) => '<div class="flex gap12"><span class="avatar" style="width:28px;height:28px;font-size:12px;background:var(--gold);color:#291800">' + (i + 1) + '</span><div><b>' + esc(x.judul) + '</b><div class="help" style="font-size:13px;color:var(--text)">' + esc(x.uraian) + '</div></div></div>').join('') + '</div></div></div>' +
    '<div class="card"><div class="card-h"><h3>Deteksi Deviasi</h3><span class="badge b-gray">' + r.deviasi.length + ' temuan</span></div><div class="card-b stack">' + (r.deviasi.length ? r.deviasi.map(d => '<div class="dev ' + esc(d.tingkat) + '"><span class="badge ' + (d.tingkat === 'Tinggi' ? 'b-err' : d.tingkat === 'Sedang' ? 'b-warn' : 'b-info') + '">' + esc(d.tingkat) + '</span><div><b>' + esc(d.judul) + '</b><div class="help" style="font-size:13px;color:var(--muted-d)">' + esc(d.deskripsi) + '</div></div></div>').join('') : '<div class="alert a-ok">' + ic('check') + '<div>Tidak ada deviasi signifikan.</div></div>') + '</div></div></div>';
  return h;
};
CHG.aiSub = el => { S.vs.ai.sub = el.value; S.vs.ai.res = null; render(); };
ACT.aiTipe = el => { S.vs.ai.tipe = el.dataset.t; S.vs.ai.n = el.dataset.t === 'bulan' ? defaultMonth() : 1; S.vs.ai.res = null; render(); };
CHG.aiN = el => { S.vs.ai.n = Number(el.value); S.vs.ai.res = null; render(); };
ACT.aiGo = async el => {
  const st = S.vs.ai; busyBtn(el, true);
  const r = await api('apiAnalisisAI', S.year, st.sub, st.tipe, st.n, false);
  if (r.success) { st.res = r.data; if (r.data.quota) S.ai = r.data.quota; } else { toast(r.message, 'err'); }
  render();
};
ACT.aiCopy = async () => {
  const r = S.vs.ai.res; if (!r) return;
  const txt = 'ANALISIS ' + r.periode + ' — ' + subLabel(r.sub) + '\n\n' + r.narasi.join('\n\n') + '\n\nREKOMENDASI\n' + r.rekomendasi.map((x, i) => (i + 1) + '. ' + x.judul + ': ' + x.uraian).join('\n');
  try { await navigator.clipboard.writeText(txt); toast('Analisis disalin.', 'ok'); }
  catch (e) { const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); toast('Analisis disalin.', 'ok'); } catch (e2) { toast('Gagal menyalin.', 'err'); } t.remove(); }
};
/* ============================== RIWAYAT DATA ============================== */
const MODUL = ['Perencanaan', 'Realisasi', 'Master Data', 'Pengaturan', 'Pengguna', 'Laporan', 'Analisis AI', 'Migrasi'];
const AKSI = ['Tambah', 'Ubah', 'Revisi', 'Hapus', 'Simpan Draft', 'Kirim', 'Verifikasi', 'Tolak', 'Kunci', 'Buka Kunci', 'Impor', 'Migrasi'];
function aksiBadge(a) { const m = { Tambah: 'b-ok', Ubah: 'b-info', Revisi: 'b-info', Hapus: 'b-err', Verifikasi: 'b-ok', Tolak: 'b-err', Kirim: 'b-warn', 'Buka Kunci': 'b-warn', Kunci: 'b-gray', Impor: 'b-gold', Migrasi: 'b-gold' }; return '<span class="badge ' + (m[a] || 'b-gray') + '">' + esc(a) + '</span>'; }
function riwFilter(st) { return { q: st.q, modul: st.modul, user: st.user, aksi: st.aksi, sub: st.sub, tahun: st.tahun, from: st.from, to: st.to, page: st.page, size: st.size }; }
let riwSeq = 0;
async function riwLoad(force) {
  const st = S.vs.riw, f = riwFilter(st), key = JSON.stringify(f);
  if (!force && S.riw && S.riw.key === key) return;
  const my = ++riwSeq; S.riw = Object.assign(S.riw || {}, { key: key, loading: true }); riwPaint();
  const r = await api('apiRiwayat', f);
  if (my !== riwSeq) return;
  S.riw.loading = false;
  if (r.success) { S.riw.res = r.data; S.riw.err = ''; if (r.data.users) S.riw.users = Object.assign(S.riw.users || {}, r.data.users); } else S.riw.err = r.message;
  riwPaint();
}
function riwPaint() { const el = $('#riw-res'); if (el && S.view === 'riwayat') { el.innerHTML = riwResult(); hydrateIcons(el); } }
V.riwayat = function () {
  const st = vstate('riw', { q: '', modul: '', user: '', aksi: '', sub: '', tahun: '', from: '', to: '', page: 1, size: 15 });
  const users = (S.riw && S.riw.users) || {};
  let h = head('Riwayat Data', 'Jejak audit perubahan perencanaan, realisasi, dan pengaturan — siapa, kapan, nilai lama dan baru.', '<button class="btn btn-secondary" data-act="riwXls">' + ic('sheet', 'sm') + 'Ekspor Excel</button>');
  h += '<div class="card mb16"><div class="card-b"><div class="filters" style="margin:0"><div class="field grow"><label for="rw-q">Cari</label><div class="search" style="max-width:none">' + ic('search', 'sm') + '<input class="inp" id="rw-q" data-inp="riwQ" value="' + esc(st.q) + '" placeholder="Cari detail, pengguna, atau kode sub kegiatan"></div></div>' +
    '<div class="field"><label for="rw-m">Modul</label><select class="sel" id="rw-m" data-chg="riwF" data-k="modul"><option value="">Semua</option>' + MODUL.map(x => '<option' + (st.modul === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></div>' +
    '<div class="field"><label for="rw-a">Aksi</label><select class="sel" id="rw-a" data-chg="riwF" data-k="aksi"><option value="">Semua</option>' + AKSI.map(x => '<option' + (st.aksi === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></div>' +
    '<div class="field"><label for="rw-u">Pengguna</label><select class="sel" id="rw-u" data-chg="riwF" data-k="user"><option value="">Semua</option>' + Object.keys(users).map(e => '<option value="' + esc(e) + '"' + (st.user === e ? ' selected' : '') + '>' + esc(users[e]) + '</option>').join('') + '</select></div>' +
    '<div class="field"><label for="rw-s">Sub Kegiatan</label><select class="sel" id="rw-s" data-chg="riwF" data-k="sub"><option value="">Semua</option>' + (isAdmin() ? subKodeTahun(S.year) : P.subs).map(k => '<option value="' + esc(k) + '"' + (st.sub === k ? ' selected' : '') + '>' + esc(k) + '</option>').join('') + '</select></div>' +
    '<div class="field"><label for="rw-f">Dari tanggal</label><input class="inp" id="rw-f" type="date" data-chg="riwF" data-k="from" value="' + esc(st.from) + '"></div><div class="field"><label for="rw-t">Sampai</label><input class="inp" id="rw-t" type="date" data-chg="riwF" data-k="to" value="' + esc(st.to) + '"></div>' +
    '<div class="field"><label class="sr-only">Reset</label><button class="btn btn-secondary" data-act="riwReset">Reset</button></div></div></div></div>';
  h += '<div id="riw-res">' + riwResult() + '</div>';
  setTimeout(() => riwLoad(false), 0);
  return h;
};
function riwResult() {
  const R = S.riw || {}, res = R.res;
  if (R.err) return '<div class="alert a-err">' + ic('alert') + '<div>' + esc(R.err) + '</div></div>';
  if (!res) return '<div class="card card-b"><div class="skel" style="height:220px"></div></div>';
  const st = S.vs.riw, pages = Math.max(1, Math.ceil(res.total / res.size));
  let h = '<div class="grid g4 mb16">' + [['Total Aktivitas', res.stats.total, 'history'], ['Hari Ini', res.stats.hariIni, 'clock'], ['Buka Kunci', res.stats.bukaKunci, 'unlock'], ['Penghapusan', res.stats.hapus, 'trash']].map(x => '<div class="card kpi"><span class="ico">' + ic(x[2]) + '</span><div class="l">' + x[0] + '</div><div class="v">' + fmt(x[1]) + '</div></div>').join('') + '</div>';
  h += '<div class="card" style="' + (R.loading ? 'opacity:.6' : '') + '"><div class="tbl-wrap"><table class="t"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Modul</th><th>Aksi</th><th>Sub Kegiatan</th><th style="min-width:280px">Detail</th><th></th></tr></thead><tbody>' +
    (res.rows.length ? res.rows.map((r, i) => '<tr><td class="nowrap">' + waktuId(r.Timestamp) + '</td><td>' + esc(r.User) + '<div class="help">' + esc(r.Email) + '</div></td><td>' + esc(r.Modul) + '</td><td>' + aksiBadge(r.Aksi) + '</td><td class="code">' + esc(r.KodeSubKegiatan || '-') + (r.Tahun ? '<div class="help">' + esc(r.Tahun) + '</div>' : '') + '</td><td>' + esc(r.Detail) + '</td><td>' + ((r.DataLama || r.DataBaru) ? '<button class="btn btn-ghost btn-sm" data-act="riwView" data-i="' + i + '">' + ic('eye', 'sm') + 'Bandingkan</button>' : '') + '</td></tr>').join('') : '<tr><td colspan="7">' + emptyState('history', 'Tidak ada riwayat', 'Ubah filter pencarian.') + '</td></tr>') +
    '</tbody></table></div><div class="pager"><span>Menampilkan ' + (res.total ? (res.page - 1) * res.size + 1 : 0) + '–' + Math.min(res.total, res.page * res.size) + ' dari ' + fmt(res.total) + '</span><div class="flex gap8 center"><select class="sel sm" style="width:auto" data-chg="riwSize" aria-label="Baris per halaman">' + [15, 30, 50, 100].map(n => '<option' + (st.size === n ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>' +
    '<button class="btn btn-secondary btn-sm btn-icon" data-act="riwPage" data-d="-1" ' + (res.page <= 1 ? 'disabled' : '') + ' aria-label="Sebelumnya">' + ic('left', 'sm') + '</button><span>Hal ' + res.page + '/' + pages + '</span><button class="btn btn-secondary btn-sm btn-icon" data-act="riwPage" data-d="1" ' + (res.page >= pages ? 'disabled' : '') + ' aria-label="Berikutnya">' + ic('right', 'sm') + '</button></div></div></div>';
  return h;
}
const riwQDebounced = debounce(() => { S.vs.riw.page = 1; riwLoad(false); }, 350);
INP.riwQ = el => { S.vs.riw.q = el.value; riwQDebounced(); };
CHG.riwF = el => { S.vs.riw[el.dataset.k] = el.value; S.vs.riw.page = 1; riwLoad(false); };
CHG.riwSize = el => { S.vs.riw.size = Number(el.value); S.vs.riw.page = 1; riwLoad(false); };
ACT.riwPage = el => { S.vs.riw.page = Math.max(1, S.vs.riw.page + Number(el.dataset.d)); riwLoad(false); };
ACT.riwReset = () => { S.vs.riw = { q: '', modul: '', user: '', aksi: '', sub: '', tahun: '', from: '', to: '', page: 1, size: S.vs.riw.size }; render(); };
ACT.riwView = async el => {
  const r = S.riw.res.rows[Number(el.dataset.i)]; if (!r) return;
  if (r.rid && r.DataLama === undefined) {          // kolom berat dimuat sesuai kebutuhan
    busyBtn(el, true); const d = await api('apiRiwayatDetail', r.rid); busyBtn(el, false);
    if (!d.success) { toast(d.message, 'err'); return; }
    r.DataLama = d.data.DataLama; r.DataBaru = d.data.DataBaru;
  }
  openModal({ title: 'Detail Perubahan', wide: true, body: '<dl class="kv mb16"><dt>Waktu</dt><dd>' + waktuId(r.Timestamp) + '</dd><dt>Pengguna</dt><dd>' + esc(r.User) + ' (' + esc(r.Email) + ')</dd><dt>Modul / Aksi</dt><dd>' + esc(r.Modul) + ' · ' + aksiBadge(r.Aksi) + '</dd><dt>Sub Kegiatan</dt><dd>' + esc(r.KodeSubKegiatan || '-') + ' ' + esc(r.Tahun) + '</dd><dt>Keterangan</dt><dd>' + esc(r.Detail) + '</dd></dl>' +
    '<div class="diff"><div><div class="lbl mb16" style="margin-bottom:6px">Nilai lama</div><pre class="old">' + esc(jsonPretty(r.DataLama)) + '</pre></div><div><div class="lbl" style="margin-bottom:6px">Nilai baru</div><pre class="new">' + esc(jsonPretty(r.DataBaru)) + '</pre></div></div>', foot: '<button class="btn btn-primary" data-act="closeModal">Tutup</button>' });
};
ACT.riwXls = async el => {
  busyBtn(el, true);
  const f = riwFilter(S.vs.riw); f.all = true;
  const r = await api('apiRiwayat', f); busyBtn(el, false);
  if (!r.success) { toast(r.message, 'err'); return; }
  await xlsxDownload([{ name: 'Riwayat', aoa: [['Waktu', 'Pengguna', 'Email', 'Modul', 'Aksi', 'Tahun', 'Sub Kegiatan', 'Detail', 'Data Lama', 'Data Baru']].concat(r.data.rows.map(x => [x.Timestamp, x.User, x.Email, x.Modul, x.Aksi, x.Tahun, x.KodeSubKegiatan, x.Detail, x.DataLama, x.DataBaru])), cols: [20, 22, 28, 14, 14, 8, 14, 60, 40, 40] }], 'Riwayat_Data_' + S.today.y + '.xlsx');
  toast(r.data.rows.length + ' baris diekspor.', 'ok');
};

/* =============================== MASTER DATA ============================== */
const optProg = () => S.masters.program.map(p => ({ v: p.KodeProgram, l: p.KodeProgram + ' — ' + p.NamaProgram }));
const optKeg = () => S.masters.kegiatan.map(p => ({ v: p.KodeKegiatan, l: p.KodeKegiatan + ' — ' + p.NamaKegiatan }));
const optSub = (th) => S.masters.sub.filter(p => subBerlaku(p, th || S.year)).map(p => ({ v: p.KodeSubKegiatan, l: p.KodeSubKegiatan + ' — ' + p.NamaSubKegiatan }));
const optYearSub = () => [{ v: '', l: 'Semua tahun' }].concat(optYear());
const optTim = () => [{ v: '', l: '— tanpa tim —' }].concat(S.masters.tim.map(p => ({ v: p.IDTim, l: p.IDTim + ' — ' + p.NamaTim })));
const optUser = () => [{ v: '', l: '— belum ditentukan —' }].concat((S.masters.users || []).filter(u => u.Status === 'Aktif').map(u => ({ v: u.Email, l: u.Nama + ' (' + u.Email + ')' })));
const optYear = () => S.masters.tahun.map(t => ({ v: String(t.Tahun), l: String(t.Tahun) }));
const ENT = {
  tahun: { l: 'Tahun', f: [{ k: 'Tahun', l: 'Tahun', key: 1, ph: '2027' }, { k: 'StatusAktif', l: 'Status', opt: () => [{ v: 'Aktif', l: 'Aktif' }, { v: 'Nonaktif', l: 'Nonaktif' }] }], imp: 1, desc: 'Hanya satu tahun berstatus Aktif.' },
  program: { l: 'Program', f: [{ k: 'KodeProgram', l: 'Kode Program', key: 1 }, { k: 'NamaProgram', l: 'Nama Program' }], imp: 1 },
  kegiatan: { l: 'Kegiatan', f: [{ k: 'KodeKegiatan', l: 'Kode Kegiatan', key: 1 }, { k: 'KodeProgram', l: 'Program', opt: optProg }, { k: 'NamaKegiatan', l: 'Nama Kegiatan' }], imp: 1 },
  sub: { l: 'Sub Kegiatan', f: [{ k: 'KodeSubKegiatan', l: 'Kode Sub Kegiatan', key: 1 }, { k: 'KodeKegiatan', l: 'Kegiatan', opt: optKeg }, { k: 'NamaSubKegiatan', l: 'Nama Sub Kegiatan' }, { k: 'Output', l: 'Output', area: 1 }, { k: 'Hasil', l: 'Hasil', area: 1 }, { k: 'Tahun', l: 'Tahun berlaku', key: 1, free: 1, opt: optYearSub }], imp: 1, desc: 'Sub Kegiatan hanya muncul pada pilihan tahun yang sesuai. Kode yang sama dapat didaftarkan untuk beberapa tahun; “Semua tahun” untuk data lama.' },
  rekening: { l: 'Kode Rekening', f: [{ k: 'NomorRekening', l: 'Nomor Rekening', key: 1, ph: '5.1.02.01.01.0024' }, { k: 'UraianRekening', l: 'Uraian Rekening' }], imp: 1 },
  tim: { l: 'Tim Kerja', f: [{ k: 'IDTim', l: 'ID Tim', key: 1 }, { k: 'NamaTim', l: 'Nama Tim' }, { k: 'KetuaTim', l: 'Ketua Tim', opt: optUser }], imp: 1 },
  users: { l: 'Pengguna', f: [{ k: 'Nama', l: 'Nama' }, { k: 'Email', l: 'Email', key: 1 }, { k: 'Role', l: 'Role', opt: () => [ROLE.ADMIN, ROLE.KETUA, ROLE.OPERATOR].map(x => ({ v: x, l: x })) }, { k: 'Tim', l: 'Tim', opt: optTim }, { k: 'Status', l: 'Status', opt: () => [{ v: 'Aktif', l: 'Aktif' }, { v: 'Nonaktif', l: 'Nonaktif' }] }, { k: 'Pin', l: 'PIN (kosongkan bila tidak diubah atau bila hanya masuk dengan Google)', pin: 1, hide: 1 }], desc: 'Peran “Ketua Tim” ditentukan lewat Tim Kerja; satu orang bisa Ketua di satu tim dan Operator di tim lain.' },
  akses: { l: 'Penugasan', f: [{ k: 'KodeSubKegiatan', l: 'Sub Kegiatan', opt: optSub }, { k: 'Tahun', l: 'Tahun', opt: optYear }, { k: 'Tim', l: 'Tim (Ketua Tim)', opt: optTim }, { k: 'Operator', l: 'Operator', opt: optUser }], desc: 'Hak akses per Sub Kegiatan dan tahun: Tim menentukan Ketua, Operator menentukan penginput.' }
};
function entRows(e) { const M = S.masters; return (e === 'users' ? M.users : e === 'akses' ? M.akses : M[e]) || []; }
function entKey(e, r) { return e === 'akses' ? r.ID : ENT[e].f.filter(f => f.key).map(f => String(r[f.k] == null ? '' : r[f.k]).trim()).join('|'); }
function cellView(e, f, r) {
  const v = r[f.k];
  if (e === 'users' && f.k === 'Role') return '<span class="badge ' + (v === ROLE.ADMIN ? 'b-gold' : v === ROLE.KETUA ? 'b-info' : 'b-gray') + '">' + esc(v) + '</span>';
  if (f.k === 'Status' || f.k === 'StatusAktif') return '<span class="badge ' + (v === 'Aktif' ? 'b-ok' : 'b-gray') + '">' + esc(v) + '</span>';
  if (f.k === 'KetuaTim' || f.k === 'Operator') return v ? esc(namaOrang(v)) + '<div class="help">' + esc(v) + '</div>' : '<span class="muted">—</span>';
  if (f.k === 'KodeSubKegiatan' && e === 'akses') return '<span class="code">' + esc(v) + '</span><div class="help">' + esc((MI.sub[v] || {}).NamaSubKegiatan || '') + '</div>';
  if (e === 'sub' && f.k === 'Tahun') return v ? esc(v) : '<span class="badge b-gray">Semua tahun</span>';
  if (f.key) return '<span class="code">' + esc(v) + '</span>';
  return esc(v == null ? '' : v);
}
V.master = function () {
  const st = vstate('master', { tab: 'tahun', q: '', page: 1 });
  let h = head('Master Data', 'Kelola data induk, pengguna, tim kerja, dan penugasan akses.');
  h += '<div class="tabs" role="tablist">' + Object.keys(ENT).map(k => '<button class="tab ' + (st.tab === k ? 'active' : '') + '" role="tab" aria-selected="' + (st.tab === k) + '" data-act="mTab" data-t="' + k + '">' + ENT[k].l + '</button>').join('') + '</div>';
  h += '<div class="card"><div class="toolbar"><div class="search">' + ic('search', 'sm') + '<input class="inp" id="m-q" data-inp="mQ" value="' + esc(st.q) + '" placeholder="Cari ' + esc(ENT[st.tab].l.toLowerCase()) + '…" aria-label="Cari"></div><div class="grow"></div>' +
    (ENT[st.tab].imp ? '<button class="btn btn-secondary btn-sm" data-act="mTpl">' + ic('download', 'sm') + 'Template</button><button class="btn btn-secondary btn-sm" data-act="mUp">' + ic('upload', 'sm') + 'Impor Excel</button><input type="file" id="f-master" class="hidden" accept=".xlsx,.xls,.csv" data-chg="mFile">' : '') +
    '<button class="btn btn-primary btn-sm" data-act="mNew">' + ic('plus', 'sm') + 'Tambah</button></div>' + (ENT[st.tab].desc ? '<div class="card-b" style="padding-bottom:0"><div class="alert a-info">' + ic('info') + '<div>' + esc(ENT[st.tab].desc) + '</div></div></div>' : '') + '<div id="m-tbl">' + masterTable() + '</div></div>';
  return h;
};
function masterTable() {
  const st = S.vs.master, e = st.tab, cfg = ENT[e], q = lc(st.q), size = 20;
  const all = entRows(e).filter(r => !q || cfg.f.some(f => lc(r[f.k]).indexOf(q) >= 0 || (f.k === 'Operator' || f.k === 'KetuaTim') && lc(namaOrang(r[f.k])).indexOf(q) >= 0));
  const pages = Math.max(1, Math.ceil(all.length / size)); if (st.page > pages) st.page = pages;
  const rows = all.slice((st.page - 1) * size, st.page * size), cols = cfg.f.filter(f => !f.hide);
  S._mrows = rows;
  return '<div class="tbl-wrap"><table class="t"><thead><tr>' + cols.map(f => '<th>' + esc(f.l) + '</th>').join('') + '<th style="width:110px"></th></tr></thead><tbody>' +
    (rows.length ? rows.map((r, i) => '<tr>' + cols.map(f => '<td>' + cellView(e, f, r) + '</td>').join('') + '<td class="nowrap"><button class="btn btn-ghost btn-sm btn-icon" data-act="mEdit" data-i="' + i + '" aria-label="Ubah">' + ic('edit', 'sm') + '</button><button class="btn btn-ghost btn-sm btn-icon" style="color:var(--err)" data-act="mDel" data-i="' + i + '" aria-label="Hapus">' + ic('trash', 'sm') + '</button></td></tr>').join('') : '<tr><td colspan="' + (cols.length + 1) + '">' + emptyState('database', 'Belum ada data', 'Klik “Tambah” atau impor dari Excel.') + '</td></tr>') +
    '</tbody></table></div><div class="pager"><span>' + fmt(all.length) + ' data</span><div class="flex gap8 center"><button class="btn btn-secondary btn-sm btn-icon" data-act="mPage" data-d="-1" ' + (st.page <= 1 ? 'disabled' : '') + ' aria-label="Sebelumnya">' + ic('left', 'sm') + '</button><span>Hal ' + st.page + '/' + pages + '</span><button class="btn btn-secondary btn-sm btn-icon" data-act="mPage" data-d="1" ' + (st.page >= pages ? 'disabled' : '') + ' aria-label="Berikutnya">' + ic('right', 'sm') + '</button></div></div>';
}
ACT.mTab = el => { S.vs.master.tab = el.dataset.t; S.vs.master.q = ''; S.vs.master.page = 1; render(); };
INP.mQ = debounce(el => { S.vs.master.q = el.value; S.vs.master.page = 1; $('#m-tbl').innerHTML = masterTable(); hydrateIcons($('#m-tbl')); }, 200);
ACT.mPage = el => { S.vs.master.page += Number(el.dataset.d); $('#m-tbl').innerHTML = masterTable(); hydrateIcons($('#m-tbl')); };
function masterForm(e, rec, edit) {
  return '<form id="m-form" class="stack" autocomplete="off">' + ENT[e].f.map(f => {
    const v = rec ? rec[f.k] : '', ro = edit && f.key && !f.free, id = 'mf-' + f.k;
    let inp;
    if (f.opt) inp = '<select class="sel" id="' + id + '" data-k="' + f.k + '" ' + (ro ? 'disabled' : '') + (e === 'akses' && f.k === 'Tahun' ? ' data-chg="aksesTahun"' : '') + '>' + f.opt(rec && rec.Tahun).map(o => '<option value="' + esc(o.v) + '"' + (String(v == null ? '' : v) === String(o.v) ? ' selected' : '') + '>' + esc(o.l) + '</option>').join('') + '</select>';
    else if (f.area) inp = '<textarea class="txa" id="' + id + '" data-k="' + f.k + '">' + esc(v) + '</textarea>';
    else inp = '<input class="inp" id="' + id + '" data-k="' + f.k + '" type="' + (f.pin ? 'password' : 'text') + '" value="' + (f.pin ? '' : esc(v)) + '" ' + (ro ? 'readonly' : '') + ' placeholder="' + esc(f.ph || '') + '" ' + (f.pin ? 'autocomplete="new-password"' : '') + '>';
    return '<div class="field" style="margin:0"><label for="' + id + '">' + esc(f.l) + (ro ? ' <span class="muted">(kunci, tidak dapat diubah)</span>' : '') + '</label>' + inp + '</div>';
  }).join('') + '<div class="err-text" id="m-err"></div></form>';
}
CHG.aksesTahun = el => {
  const s = $('#mf-KodeSubKegiatan'); if (!s) return; const cur = s.value;
  s.innerHTML = optSub(el.value).map(o => '<option value="' + esc(o.v) + '"' + (o.v === cur ? ' selected' : '') + '>' + esc(o.l) + '</option>').join('');
};
function masterReadForm(e) { const o = {}; ENT[e].f.forEach(f => { const el = $('#mf-' + f.k); if (el) o[f.k] = el.value; }); return o; }
ACT.mNew = () => {
  const e = S.vs.master.tab, d = {};
  if (e === 'tahun') d.StatusAktif = 'Nonaktif'; if (e === 'users') { d.Role = ROLE.OPERATOR; d.Status = 'Aktif'; } if (e === 'akses') d.Tahun = S.year; if (e === 'sub') d.Tahun = S.year;
  openModal({ title: 'Tambah ' + ENT[e].l, body: masterForm(e, d, false), foot: '<button class="btn btn-secondary" data-act="closeModal">Batal</button><button class="btn btn-primary" data-act="mSave" data-mode="new"><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>Simpan</button>' });
};
ACT.mEdit = el => {
  const e = S.vs.master.tab, r = S._mrows[Number(el.dataset.i)]; S._medit = r;
  openModal({ title: 'Ubah ' + ENT[e].l, body: masterForm(e, r, true), foot: '<button class="btn btn-secondary" data-act="closeModal">Batal</button><button class="btn btn-primary" data-act="mSave" data-mode="edit"><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>Simpan</button>' });
};
function masterApply(d) { if (d && d.masters) { S.masters = d.masters; buildMasterIdx(); if (P) reindex(P); persistBoot(); } }
ACT.mSave = async el => {
  const e = S.vs.master.tab, rec = masterReadForm(e), mode = el.dataset.mode;
  if (mode === 'edit' && S._medit) { if (e === 'akses') rec.ID = S._medit.ID; ENT[e].f.forEach(f => { if (f.key && !f.free) rec[f.k] = S._medit[f.k]; }); if (e === 'sub') rec.TahunLama = S._medit.Tahun || ''; }
  busyBtn(el, true);
  const r = await api('apiMasterSave', e, rec, mode); busyBtn(el, false);
  if (r.success) { masterApply(r.data); closeModal(); buildNav(); render(); toast(r.message, 'ok'); if (e === 'akses' || e === 'tim') refreshYear(S.year, true); }
  else { const er = $('#m-err'); if (er) er.textContent = r.message; }
};
ACT.mDel = async el => {
  const e = S.vs.master.tab, r = S._mrows[Number(el.dataset.i)], key = entKey(e, r);
  if (!(await confirmBox('Hapus ' + ENT[e].l, 'Hapus data <b>' + esc(e === 'akses' ? (r.KodeSubKegiatan + ' / ' + r.Tahun) : key) + '</b>? Tindakan ini tidak dapat dibatalkan.', 'Hapus', true))) return;
  const x = await api('apiMasterDelete', e, key);
  if (x.success) { masterApply(x.data); buildNav(); render(); toast(x.message, 'ok'); } else toast(x.message, 'err');
};
ACT.mTpl = async () => { const e = S.vs.master.tab, f = ENT[e].f.filter(x => !x.hide); await xlsxDownload([{ name: ENT[e].l, aoa: [f.map(x => x.k)].concat(entRows(e).slice(0, 2000).map(r => f.map(x => r[x.k]))), cols: f.map(() => 28) }], 'Template_' + slug(ENT[e].l) + '.xlsx'); };
ACT.mUp = () => $('#f-master').click();
CHG.mFile = async el => {
  const f = el.files[0]; el.value = ''; if (!f) return; const e = S.vs.master.tab;
  try {
    const raw = await readXlsxFile(f);
    const rows = raw.map(r => { const o = {}; ENT[e].f.filter(x => !x.hide).forEach(x => { o[x.k] = String(pickKey(r, [lc(x.k)])).trim(); }); return o; }).filter(o => Object.keys(o).some(k => o[k] !== ''));
    if (!rows.length) { toast('File tidak berisi data.', 'err'); return; }
    S._mimp = { e: e, rows: rows };
    const r = await api('apiMasterImport', e, rows, true);
    if (!r.success) { toast(r.message, 'err'); return; }
    const d = r.data, res = d.result || {};
    openModal({ title: 'Pratinjau impor ' + ENT[e].l, wide: true, body: '<div class="grid g3 mb16"><div class="card kpi"><div class="l">Baru</div><div class="v">' + fmt(res.inserted || 0) + '</div></div><div class="card kpi"><div class="l">Diperbarui</div><div class="v">' + fmt(res.updated || 0) + '</div></div><div class="card kpi"><div class="l">Baris bermasalah</div><div class="v">' + fmt(d.errorCount || 0) + '</div></div></div>' +
      (d.errors && d.errors.length ? '<div class="alert a-err">' + ic('alert') + '<div><b>Baris berikut dilewati:</b><ul style="margin:6px 0 0 18px">' + d.errors.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div></div>' : '<div class="alert a-ok">' + ic('check') + '<div>Semua baris valid.</div></div>') + '<p class="help mt16">Impor bersifat idempoten: data dengan kunci yang sama diperbarui, tidak digandakan.</p>',
      foot: '<button class="btn btn-secondary" data-act="closeModal">Batal</button><button class="btn btn-primary" data-act="mImpGo"' + ((res.inserted || res.updated) ? '' : ' disabled') + '><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>Jalankan Impor</button>' });
  } catch (x) { toast('Gagal membaca file: ' + x.message, 'err'); }
};
ACT.mImpGo = async el => {
  const m = S._mimp; if (!m) return; busyBtn(el, true);
  const r = await api('apiMasterImport', m.e, m.rows, false); busyBtn(el, false);
  if (r.success) { masterApply(r.data); closeModal(); buildNav(); render(); toast(r.message + ' (+' + ((r.data.result || {}).inserted || 0) + ' baru, ' + ((r.data.result || {}).updated || 0) + ' diperbarui)', 'ok'); } else toast(r.message, 'err');
};

/* =============================== PENGATURAN =============================== */
const SET_GRUP = [
  ['Identitas Instansi', [['APP_NAME', 'Nama aplikasi'], ['NAMA_INSTANSI', 'Nama instansi (kop laporan)'], ['ALAMAT_INSTANSI', 'Alamat instansi'], ['LOGO_URL', 'URL logo (opsional, https)'], ['KOTA_TTD', 'Kota tanda tangan']]],
  ['Penandatangan Laporan', [['TTD1_JABATAN', 'Jabatan penandatangan 1'], ['TTD1_NAMA', 'Nama penandatangan 1'], ['TTD1_NIP', 'NIP penandatangan 1'], ['TTD2_JABATAN', 'Jabatan penandatangan 2'], ['TTD2_NAMA', 'Nama penandatangan 2'], ['TTD2_NIP', 'NIP penandatangan 2']]],
  ['Validasi & Kunci Bulan', [['VALIDASI_REALISASI', 'Validasi realisasi melebihi sisa', ['TOLAK', 'PERINGATAN']], ['GRACE_HARI', 'Toleransi hari setelah akhir bulan (kunci otomatis)']]],
  ['Login dengan Google (OAuth 2.0)', [['GOOGLE_CLIENT_ID', 'Google Client ID (kosongkan untuk menonaktifkan)'], ['GOOGLE_DOMAIN', 'Batasi domain email (opsional, mis. instansi.go.id)']]],
  ['Analisis AI', [['AI_KUOTA_HARIAN', 'Kuota analisis per pengguna per hari'], ['AI_MODEL', 'Model Gemini']]]
];
V.pengaturan = function () {
  const st = vstate('set', { tab: 'umum' });
  const tabs = [['umum', 'Umum'], ['kunci', 'Kunci Bulan'], ['migrasi', 'Migrasi Data'], ['tautan', 'Tautan & Sistem']];
  let h = head('Pengaturan', 'Konfigurasi aplikasi, kunci periode, dan migrasi data.');
  h += '<div class="tabs" role="tablist">' + tabs.map(t => '<button class="tab ' + (st.tab === t[0] ? 'active' : '') + '" role="tab" aria-selected="' + (st.tab === t[0]) + '" data-act="sTab" data-t="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';
  if (st.tab === 'umum') {
    h += '<form id="set-form" class="stack">' + SET_GRUP.map(g => '<div class="card"><div class="card-h"><h3>' + g[0] + '</h3></div><div class="card-b"><div class="grid g2">' + g[1].map(f => '<div class="field" style="margin:0"><label for="st-' + f[0] + '">' + f[1] + '</label>' + (f[2] ? '<select class="sel" id="st-' + f[0] + '" data-k="' + f[0] + '">' + f[2].map(o => '<option' + (S.settings[f[0]] === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>' : '<input class="inp" id="st-' + f[0] + '" data-k="' + f[0] + '" value="' + esc(S.settings[f[0]] || '') + '">') + '</div>').join('') + '</div>' +
      (g[0] === 'Login dengan Google (OAuth 2.0)' ? '<div class="alert a-info mt16">' + ic('info') + '<div>Di Google Cloud Console, tambahkan alamat ini pada <b>Authorized JavaScript origins</b>: <code>' + esc(location.origin) + '</code>. Pengguna tetap harus didaftarkan di <b>Master Data → Pengguna</b> (PIN boleh dikosongkan bila hanya masuk dengan Google).</div></div>' : '') +
      (g[0] === 'Analisis AI' ? '<div class="field mt16" style="margin-bottom:0"><label for="st-gem">Kunci API Gemini ' + (S.setInfo ? (S.setInfo.hasGemini ? '<span class="badge b-ok">Tersimpan' + (S.setInfo.geminiMask ? ' · ' + esc(S.setInfo.geminiMask) : '') + '</span>' : '<span class="badge b-gray">Belum diatur</span>') : '') + '</label><input class="inp" id="st-gem" type="password" autocomplete="new-password" placeholder="Kosongkan jika tidak diubah"><span class="help">Disimpan aman di Script Properties, tidak pernah dikirim ke browser. Tanpa kunci, analisis memakai mesin aturan.</span>' + (S.setInfo && S.setInfo.hasGemini ? '<div><button type="button" class="btn btn-ghost btn-sm mt8" style="color:var(--err)" data-act="gemDel">Hapus kunci tersimpan</button></div>' : '') + '</div>' : '') + '</div></div>').join('') +
      '<div class="flex" style="justify-content:flex-end"><button class="btn btn-primary" type="button" data-act="setSave"><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>' + ic('save', 'sm') + 'Simpan Pengaturan</button></div></form>';
  } else if (st.tab === 'kunci') {
    h += '<div class="card"><div class="card-h"><div><h3>Kunci Bulan ' + esc(S.year) + '</h3><span class="sub">Bulan terkunci otomatis setelah akhir bulan (+ toleransi). Admin dapat membuka kunci dengan alasan wajib; tercatat di riwayat.</span></div></div><div class="card-b"><div class="grid g3">' +
      P.locks.map((l, i) => '<div class="card card-b" style="box-shadow:none"><div class="flex between center"><b>' + BLN_FULL[i] + '</b><span class="badge ' + (l.locked ? 'b-err' : 'b-ok') + '">' + ic(l.locked ? 'lock' : 'unlock', 'sm') + (l.locked ? 'Terkunci' : 'Terbuka') + '</span></div><div class="help mt8">' + (l.manual ? 'Diatur manual' : 'Otomatis') + (l.alasan ? ' · ' + esc(l.alasan) : '') + '</div><div class="mt8">' +
        (l.locked ? '<button class="btn btn-secondary btn-sm" data-act="kBuka" data-b="' + (i + 1) + '">' + ic('unlock', 'sm') + 'Buka Kunci</button>' : '<button class="btn btn-secondary btn-sm" data-act="kKunci" data-b="' + (i + 1) + '">' + ic('lock', 'sm') + 'Kunci</button>') + '</div></div>').join('') + '</div></div></div>';
  } else if (st.tab === 'migrasi') {
    h += '<div class="card"><div class="card-h"><div><h3>Migrasi dari Spreadsheet Lama</h3><span class="sub">Menyalin master, rancangan, aliran kas, dan realisasi tanpa menyentuh spreadsheet lama. Idempoten — aman dijalankan berulang.</span></div></div><div class="card-b stack">' +
      '<div class="field" style="margin:0"><label for="mg-src">URL atau ID spreadsheet sumber</label><input class="inp" id="mg-src" placeholder="https://docs.google.com/spreadsheets/d/…" value="' + esc(st.src || '') + '" data-inp="mgSrc"></div>' +
      '<div class="flex gap8 wrap"><button class="btn btn-secondary" id="mg-scan" data-act="mgRun" data-dry="1"><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>' + ic('search', 'sm') + 'Pindai (tanpa menulis)</button><button class="btn btn-primary" id="mg-go" data-act="mgRun" data-dry="0"><svg class="ic sm spin" viewBox="0 0 24 24">' + ICONS.loader + '</svg>' + ic('database', 'sm') + 'Jalankan Migrasi</button></div>' +
      '<div class="alert a-info">' + ic('info') + '<div>Selalu jalankan <b>Pindai</b> lebih dulu untuk melihat jumlah data yang akan ditambah/diperbarui.</div></div>' +
      (st.mg ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>Sheet</th><th>Ditemukan</th><th class="n">Baru</th><th class="n">Diperbarui</th><th class="n">Dilewati</th></tr></thead><tbody>' + st.mg.laporan.map(x => '<tr><td>' + esc(x.sheet) + '</td><td>' + (x.ada ? '<span class="badge b-ok">Ya</span>' : '<span class="badge b-gray">Tidak ada</span>') + '</td><td class="n">' + fmt(x.inserted) + '</td><td class="n">' + fmt(x.updated) + '</td><td class="n">' + fmt(x.skipped || 0) + '</td></tr>').join('') + '</tbody></table></div><p class="help">' + (st.mg.dryRun ? 'Hasil pindai — belum ada data ditulis.' : 'Migrasi selesai.') + '</p>' : '') + '</div></div>';
  } else {
    h += '<div class="grid g2"><div class="card"><div class="card-h"><h3>Tautan Penyimpanan</h3></div><div class="card-b stack">' + (S.urls ? '<a class="btn btn-secondary" target="_blank" rel="noopener" href="' + esc(S.urls.sheet) + '">' + ic('sheet', 'sm') + 'Buka Spreadsheet Database</a><a class="btn btn-secondary" target="_blank" rel="noopener" href="' + esc(S.urls.folder) + '">' + ic('archive', 'sm') + 'Buka Folder Drive E-MONEV</a>' : '<span class="muted">Tautan tidak tersedia.</span>') + '</div></div>' +
      '<div class="card"><div class="card-h"><h3>Sistem</h3></div><div class="card-b"><dl class="kv"><dt>Versi aplikasi</dt><dd>' + esc(S.version || '-') + '</dd><dt>Pengguna</dt><dd>' + esc(S.user.email) + '</dd><dt>Tahun aktif</dt><dd>' + esc(S.year) + '</dd><dt>Gemini AI</dt><dd>' + (S.setInfo ? (S.setInfo.hasGemini ? 'Aktif' : 'Belum diatur (mesin aturan)') : 'memuat…') + '</dd></dl><button class="btn btn-secondary mt16" data-act="clearLocal">' + ic('trash', 'sm') + 'Bersihkan cache lokal</button></div></div></div>';
  }
  return h;
};
V_after.pengaturan = async () => { if (!S.setInfo && !S._setLoading) { S._setLoading = true; const r = await api('apiSettingsInfo'); S._setLoading = false; if (r.success) { S.setInfo = r.data; if (S.view === 'pengaturan') render(); } } };
ACT.sTab = el => { S.vs.set.tab = el.dataset.t; render(); };
INP.mgSrc = el => { S.vs.set.src = el.value; };
ACT.setSave = async el => {
  const kv = {}; $$('#set-form [data-k]').forEach(i => { kv[i.dataset.k] = i.value; });
  const gem = ($('#st-gem') || {}).value || '';
  busyBtn(el, true); const r = await api('apiSettingsSave', kv, gem); busyBtn(el, false);
  if (r.success) { S.settings = r.data.settings; S.setInfo = Object.assign(S.setInfo || {}, { hasGemini: r.data.hasGemini, geminiMask: r.data.geminiMask }); applyBrand(); persistBoot(); toast(r.message, 'ok'); refreshYear(S.year, true); render(); } else toast(r.message, 'err');
};
ACT.gemDel = async () => {
  if (!(await confirmBox('Hapus kunci Gemini', 'Analisis AI akan memakai mesin aturan sampai kunci baru diatur.', 'Hapus', true))) return;
  const r = await api('apiSettingsSave', {}, '__HAPUS__'); if (r.success) { S.setInfo = Object.assign(S.setInfo || {}, { hasGemini: false, geminiMask: '' }); render(); toast('Kunci dihapus.', 'ok'); } else toast(r.message, 'err');
};
async function kunciGo(b, aksi, alasan) {
  const old = P.locks.map(l => Object.assign({}, l));
  P.locks[b - 1] = { locked: aksi === 'kunci', manual: true, alasan: alasan || '' }; render(); // optimistic
  const r = await api('apiKunci', S.year, b, aksi, alasan || '');
  if (r.success) { P.locks = r.data.locks; P._sig = ''; persistYear(); render(); toast(r.message, 'ok'); }
  else { P.locks = old; render(); toast(r.message, 'err'); }
}
ACT.kKunci = el => kunciGo(Number(el.dataset.b), 'kunci', '');
ACT.kBuka = el => {
  const b = Number(el.dataset.b);
  openModal({ title: 'Buka kunci ' + BLN_FULL[b - 1] + ' ' + S.year, body: '<div class="alert a-warn mb16">' + ic('alert') + '<div>Membuka kunci memungkinkan perubahan data periode lampau. Tindakan ini dicatat di riwayat.</div></div><div class="field" style="margin:0"><label for="kb-al">Alasan (wajib)</label><textarea class="txa" id="kb-al" maxlength="300"></textarea><div class="err-text" id="kb-er"></div></div>',
    foot: '<button class="btn btn-secondary" data-act="closeModal">Batal</button><button class="btn btn-primary" data-act="kBukaGo" data-b="' + b + '">Buka Kunci</button>' });
};
ACT.kBukaGo = el => { const a = $('#kb-al').value.trim(); if (!a) { $('#kb-er').textContent = 'Alasan wajib diisi.'; return; } closeModal(); kunciGo(Number(el.dataset.b), 'buka', a); };
ACT.mgRun = async el => {
  const st = S.vs.set, src = (st.src || '').trim(), dry = el.dataset.dry === '1';
  if (!src) { toast('Isi URL/ID spreadsheet sumber.', 'err'); return; }
  if (!dry && !(await confirmBox('Jalankan migrasi', 'Data dari spreadsheet sumber akan ditambahkan/diperbarui ke database aplikasi ini. Lanjutkan?', 'Jalankan'))) return;
  busyBtn(el, true); const r = await api('apiMigrasi', src, dry); busyBtn(el, false);
  if (!r.success) { toast(r.message, 'err'); return; }
  st.mg = r.data; render(); toast(r.message, 'ok');
  if (!dry) { const b = await api('apiBoot', S.year); if (b.success) { ingestBoot(b.data); fillYearSel(); buildNav(); render(); } }
};
ACT.clearLocal = () => { try { Object.keys(localStorage).filter(k => k.indexOf(LS_PREFIX) === 0 && k !== LS_PREFIX + 'tokenp').forEach(k => localStorage.removeItem(k)); } catch (e) { /* abaikan */ } toast('Cache lokal dibersihkan.', 'ok'); };

/* ================================= INISIALISASI =========================== */
window.addEventListener('resize', debounce(() => { if (window.innerWidth >= 768) closeDrawer(); }, 150));
window.addEventListener('online', () => { S.online = true; setSync(); if (S.ready) refreshYear(S.year, true); });
window.addEventListener('offline', () => { S.online = false; setSync(); });
$('#btn-menu').dataset.act = 'toggleMenu';
$('#user-btn').dataset.act = 'userMenu';
$('#backdrop').dataset.act = 'closeDrawer';

/* Status PWA — dideklarasikan paling awal karena dipakai oleh init() */
let deferredInstall = null, swReg = null;

/* ================================= LOGIN GOOGLE (GIS) ======================= */
/* Google Identity Services dimuat malas hanya bila Client ID diatur. ID token dikirim ke server untuk
   diverifikasi (aud, iss, masa berlaku, email terdaftar); klien tidak pernah memutuskan sendiri. */
let gsiPromise = null, gInit = null;
function loadGsi() {
  if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
  if (gsiPromise) return gsiPromise;
  gsiPromise = new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.defer = true;
    const to = setTimeout(() => rej(new Error('timeout')), 10000);
    sc.onload = () => { clearTimeout(to); res(); };
    sc.onerror = () => { clearTimeout(to); rej(new Error('gagal dimuat')); };
    document.head.appendChild(sc);
  }).catch(e => { gsiPromise = null; throw e; });
  return gsiPromise;
}
function setGoogleClient(cid) { S.gCid = String(cid || ''); renderGoogleBtn(); }
async function renderGoogleBtn() {
  const wrap = $('#google-wrap'); if (!wrap) return;
  const sub = $('#login-sub');
  if (!S.gCid) { wrap.classList.add('hidden'); if (sub) sub.textContent = 'Gunakan email dan PIN Anda.'; return; }
  wrap.classList.remove('hidden');
  if (sub) sub.textContent = 'Gunakan email dan PIN, atau akun Google Anda.';
  if ($('#login').classList.contains('hidden')) return;      // tombol dirender saat layar login tampil (butuh lebar nyata)
  try {
    await loadGsi();
    if (gInit !== S.gCid) { google.accounts.id.initialize({ client_id: S.gCid, callback: onGoogleCred, auto_select: false, cancel_on_tap_outside: true, ux_mode: 'popup', itp_support: true }); gInit = S.gCid; }
    const box = $('#google-btn'); box.innerHTML = '';
    google.accounts.id.renderButton(box, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', logo_alignment: 'left', locale: 'id', width: Math.max(200, Math.min(360, wrap.clientWidth || 320)) });
    $('#google-note').textContent = 'Hanya akun Google yang emailnya sudah didaftarkan Super Admin.';
  } catch (e) {
    $('#google-btn').innerHTML = '';
    $('#google-note').textContent = 'Masuk dengan Google tidak dapat dimuat. Anda tetap dapat masuk dengan email dan PIN.';
  }
}
async function onGoogleCred(resp) {
  if (!resp || !resp.credential) return;
  const wrap = $('#google-wrap'); wrap.classList.add('busy'); $('#login-err').classList.add('hidden');
  const r = await srv('apiLoginGoogle', [resp.credential]);
  wrap.classList.remove('busy');
  if (!r.success) { showLoginErr(r.message || 'Gagal masuk dengan Google.'); return; }
  finishLogin(r.data);
}

/* ================================= BRAND PUBLIK ============================ */
/** Identitas tampilan login (nama aplikasi, instansi, logo) — dari cache lokal dulu, lalu dari server. */
function applyPublicBrand(d) {
  if (!d) return;
  const nm = d.APP_NAME || 'E-MONEV KEUANGAN';
  $$('.app-name').forEach(e => { e.textContent = nm; });
  const sn = $('#side-name'); if (sn) sn.textContent = nm;
  document.title = nm;
  const logo = d.LOGO_URL;
  const lm = $('#login-mark'); if (lm) lm.innerHTML = logo ? '<img alt="" src="' + esc(logo) + '">' : 'EM';
  if (d.GOOGLE_CLIENT_ID !== undefined) setGoogleClient(d.GOOGLE_CLIENT_ID);
}
function showSetup(title, html) {
  $('#setup-title').textContent = title; $('#setup-msg').innerHTML = html;
  showOnly('setup');
}
/** Pemanasan: satu GET ringan membangunkan container GAS saat pengguna masih mengetik email & PIN. */
async function warmAndBrand() {
  if (!gasConfigured()) return;
  try {
    const res = await fetch(GAS_URL + '?action=publicInfo', { credentials: 'omit', redirect: 'follow' });
    const js = await res.json();
    if (js && js.success && js.data) {
      if (js.data.setupNeeded) { if (!S.ready) showSetup('Server belum di-setup', 'Buka editor Apps Script, jalankan fungsi <b>setupAppEnvironment</b>, lalu muat ulang halaman ini. PIN awal Super Admin tampil di <i>Eksekusi → Log</i>.'); return; }
      lsSet('brand', js.data); applyPublicBrand(js.data); S.online = true; setSync();
    }
  } catch (e) { /* offline / belum siap — abaikan, login tetap bisa dicoba */ }
}

/* ================================= INISIALISASI =========================== */
window.addEventListener('resize', debounce(() => { if (window.innerWidth >= 768) closeDrawer(); }, 150));
window.addEventListener('online', () => { S.online = true; setSync(); if (S.ready) refreshYear(S.year, true, true); });
window.addEventListener('offline', () => { S.online = false; setSync(); });
window.addEventListener('popstate', () => { const id = (location.hash || '').slice(1); if (S.ready && V[id]) go(id, null, true); });
$('#btn-menu').dataset.act = 'toggleMenu';
$('#user-btn').dataset.act = 'userMenu';
$('#backdrop').dataset.act = 'closeDrawer';

(async function init() {
  hydrateIcons(document);
  applyPublicBrand(lsGet('brand'));
  registerSW();
  if (!gasConfigured()) {
    showSetup('Alamat server belum diisi', 'Buka berkas <code>js/config.js</code> lalu isi <code>GAS_URL</code> dengan URL Web App Google Apps Script (berakhiran <code>/exec</code>), simpan, dan unggah ulang ke GitHub.');
    return;
  }
  // Pengguna yang kembali: tampil INSTAN dari cache lokal, sinkron di latar belakang (stale-while-revalidate)
  const tok = tokGet(), last = lsGet('lastEmail'), cb = last && lsGet('boot:' + last), cy = cb && lsGet('year:' + last + ':' + cb.year);
  if (tok && cb && cy && cy.p) {
    S.token = tok; S.user = cb.user; S.settings = cb.settings; S.masters = cb.masters; S.years = cb.years; S.year = cb.year; S.today = cb.today; S.ai = cb.ai; S.urls = cb.urls;
    buildMasterIdx(); setYear(cb.year, cy.p); startApp();
    const r = await api('apiBoot', S.year);          // sinkron di latar belakang
    if (r.success) { const keep = S.view; ingestBoot(r.data); fillYearSel(); applyBrand(); buildNav(); if (!formDirty()) render(); S.view = keep; }
    return;
  }
  if (tok) {
    const r = await srv('apiBoot', [tok, null]);
    if (r.success) { S.token = tok; ingestBoot(r.data); startApp(); return; }
    if (r.code === 'NET') { showLogin('Tidak dapat terhubung ke server. Periksa koneksi internet lalu muat ulang.'); return; }
    tokSet(null);
  }
  showLogin();
  warmAndBrand();
})();

/* ================================= PWA ===================================== */
function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function pwaCanInstall() { return !isStandalone() && (!!deferredInstall || isIOS()); }
function pwaRefreshUi() { const b = $('#pwa-banner'); if (b) b.classList.toggle('hidden', !pwaCanInstall() || !!lsGet('pwaDismiss')); }
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; pwaRefreshUi(); });
window.addEventListener('appinstalled', () => { deferredInstall = null; pwaRefreshUi(); toast('Aplikasi terpasang di perangkat Anda.', 'ok'); });
ACT.pwaDismiss = () => { lsSet('pwaDismiss', 1); pwaRefreshUi(); };
ACT.pwaInstall = async () => {
  closeUserMenu();
  if (deferredInstall) {
    deferredInstall.prompt();
    try { await deferredInstall.userChoice; } catch (e) { /* abaikan */ }
    deferredInstall = null; pwaRefreshUi(); return;
  }
  if (isIOS()) {
    openModal({ title: 'Pasang di iPhone / iPad', body: '<ol class="stack" style="padding-left:18px"><li>Buka halaman ini di <b>Safari</b>.</li><li>Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas) di bagian bawah layar.</li><li>Gulir lalu pilih <b>Tambah ke Layar Utama</b>.</li><li>Ketuk <b>Tambah</b>. Ikon E-MONEV muncul di layar utama.</li></ol>', foot: '<button class="btn btn-primary" data-act="closeModal">Mengerti</button>' });
  } else {
    openModal({ title: 'Pasang aplikasi', body: '<p>Buka menu browser (<b>⋮</b>) lalu pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>.</p>', foot: '<button class="btn btn-primary" data-act="closeModal">Mengerti</button>' });
  }
};

/* Service worker: shell aplikasi tersimpan → terbuka instan & tetap tampil saat offline.
   Versi baru tidak mengganti aplikasi di tengah pekerjaan: pengguna memilih kapan memuat ulang. */
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloading) return; reloading = true; location.reload(); });
  navigator.serviceWorker.register('./sw.js').then(reg => {
    swReg = reg;
    const watch = w => { if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdateBar(); }); };
    if (reg.waiting && navigator.serviceWorker.controller) showUpdateBar();
    reg.addEventListener('updatefound', () => watch(reg.installing));
    setInterval(() => { reg.update().catch(() => { }); }, 60 * 60 * 1000);
  }).catch(() => { /* PWA opsional — aplikasi tetap berjalan */ });
}
function showUpdateBar() {
  if ($('#upd-bar')) return;
  const d = document.createElement('div'); d.id = 'upd-bar'; d.className = 'upd-bar'; d.setAttribute('role', 'status');
  d.innerHTML = '<div class="t"><b>Versi baru tersedia</b>Muat ulang untuk memakai pembaruan.</div><button class="btn-gold" data-act="swUpdate">Muat ulang</button>';
  document.body.appendChild(d);
}
ACT.swUpdate = async () => {
  if (formDirty() && !(await confirmBox('Ada perubahan belum disimpan', 'Memuat ulang akan membuang isian yang belum disimpan. Lanjutkan?', 'Muat ulang', true))) return;
  if (swReg && swReg.waiting) swReg.waiting.postMessage('SKIP_WAITING'); else location.reload();
};
