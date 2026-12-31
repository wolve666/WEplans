// WEplans: interfaccia dell'app.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const Cap = window.Capacitor;
const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const Plugins = (Cap && Cap.Plugins) || {};
const store = {
  get(k, d) { try { const v = localStorage.getItem('wp:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('wp:' + k, JSON.stringify(v)); } catch (e) {} },
};

const ICONS = {
  home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12 18 6"/><circle cx="12" cy="12" r="1.2"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 21l1.5-4M15 21l-1.5-4"/><circle cx="9" cy="14" r=".7"/><circle cx="15" cy="14" r=".7"/>',
  gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  heart: '<path d="M12 20s-7.5-4.6-9.2-9.4A4.9 4.9 0 0 1 12 7.3a4.9 4.9 0 0 1 9.2 3.3C19.5 15.4 12 20 12 20z"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  mood: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5s1.3 2 3.5 2 3.5-2 3.5-2M9 9.5h.01M15 9.5h.01"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  ig: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8"/>',
  crown: '<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.5M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5M20 20v-4h-4"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 0 4v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4a2 2 0 0 0 0-4V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z"/><path d="M14 4v14" stroke-dasharray="2 2"/>',
};
const ic = (n, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24">${ICONS[n]}</svg>`;

/* ---------- Stato ---------- */
const [wkFrom, wkTo] = D.weekend();
const state = {
  tab: 'home',
  draft: store.get('draft', null) || { who: 'couple', cityA: 'roma', cityB: '', from: wkFrom, to: wkTo, mood: 'quiet', interests: [], budget: 2, avoid: true, when: 'wk' },
  plan: null,
  strikes: null, strikesErr: false,
  update: null, latest: null,
  radar: { city: store.get('home', 'roma'), date: D.today() },
  follows: store.get('follows', ['Coez']),
  saved: store.get('saved', []),
  plans: store.get('plans', []),
  tier: store.get('tier', 'free'),
  geo: store.get('geo', null),      // { lat, lng, at }
  radius: store.get('radius', 50),  // km, estendibile
  eventsAt: null, eventsTo: null,
};
if (state.radar.city === 'near' && !state.geo) state.radar.city = 'roma';
// le date salvate nella bozza non devono restare nel passato
if (state.draft.from < D.today()) Object.assign(state.draft, { from: wkFrom, to: wkTo, when: 'wk' });
weLoad();
const saveDraft = () => store.set('draft', state.draft);

/* ---------- Ricerche free / premium ---------- */
const monthKey = () => 'q:' + D.today().slice(0, 7);
const searchesLeft = () => state.tier !== 'free' ? Infinity : Math.max(0, FREE_SEARCHES - store.get(monthKey(), 0));
function useSearch() {
  if (state.tier !== 'free') return true;
  if (searchesLeft() <= 0) return false;
  store.set(monthKey(), store.get(monthKey(), 0) + 1);
  return true;
}

/* ---------- Pila del tasto indietro (fisico e a schermo) ---------- */
const backStack = [];
const pushBack = fn => backStack.push(fn);
const popBack = fn => { const i = backStack.lastIndexOf(fn); if (i >= 0) backStack.splice(i, 1); };
function goBack() {
  if (backStack.length) { backStack.pop()(); return true; }
  if (state.tab === 'strikes') { showTab('radar'); return true; }
  if (state.tab !== 'home') { showTab('home'); return true; }
  return false;
}
if (isNative && Plugins.App) Plugins.App.addListener('backButton', () => { if (!goBack()) Plugins.App.exitApp(); });
window.addEventListener('keydown', e => { if (e.key === 'Escape') goBack(); });
const backBtn = () => `<button class="back tap" data-back aria-label="Indietro">${ic('back')}</button>`;

/* ---------- Toast, dialog, foglio, livelli ---------- */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
function dialog(html, onClose) {
  const d = $('#dlg'); d.querySelector('.box').innerHTML = html; d.classList.add('on');
  const close = () => { popBack(close); d.classList.remove('on'); onClose && onClose(); };
  pushBack(close);
  d.onclick = e => { if (e.target === d) close(); };
  $$('[data-back]', d).forEach(b => b.onclick = close);
  return { d, close };
}
/** Chiede conferma prima di togliere qualcosa che non si può recuperare. */
function confirmDel(title, text) {
  return new Promise(res => {
    let yes = false;
    const { d, close } = dialog(`<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="btns"><button class="btn ghost tap" data-back>Annulla</button><button class="btn danger tap" id="cyes">Elimina</button></div>`, () => res(yes));
    $('#cyes', d).onclick = () => { yes = true; close(); };
  });
}
// I fogli si possono aprire uno sopra l'altro (evento -> luogo): "indietro" riporta al precedente.
const GRAB = '<div class="grab"></div>';
let sheetClose = null;
function sheet(html, onClose) {
  const s = $('#sheet'), box = s.querySelector('.box');
  const under = s.classList.contains('on') && sheetClose ? { nodes: [...box.childNodes], top: box.scrollTop, close: sheetClose } : null;
  if (under) box.replaceChildren();
  box.innerHTML = GRAB + html; box.scrollTop = 0; box.style.transform = ''; s.classList.add('on');
  const close = () => {
    popBack(close);
    if (under) { box.replaceChildren(...under.nodes); box.scrollTop = under.top; sheetClose = under.close; }
    else { s.classList.remove('on'); sheetClose = null; }
    onClose && onClose();
  };
  sheetClose = close;
  pushBack(close);
  $$('[data-back]', box).forEach(b => b.onclick = close);
  return { box, close };
}
// Tocco fuori dal foglio, oppure maniglia trascinata verso il basso: si chiude
(() => {
  const s = $('#sheet'), box = s.querySelector('.box');
  let y0 = null, dy = 0;
  s.addEventListener('click', e => { if (e.target === s && sheetClose) sheetClose(); });
  box.addEventListener('touchstart', e => { y0 = e.target.closest('.grab') ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  box.addEventListener('touchmove', e => {
    if (y0 == null) return;
    e.preventDefault(); dy = Math.max(0, e.touches[0].clientY - y0);
    box.style.transition = 'none'; box.style.transform = `translateY(${dy}px)`;
  }, { passive: false });
  const end = () => { if (y0 == null) return; y0 = null; box.style.transition = ''; box.style.transform = ''; if (dy > 90 && sheetClose) sheetClose(); };
  box.addEventListener('touchend', end); box.addEventListener('touchcancel', end);
})();
function layer(id, html) {
  const l = $('#' + id); l.innerHTML = html; l.scrollTop = 0;
  requestAnimationFrame(() => l.classList.add('on'));
  const close = () => { popBack(close); l.classList.remove('on'); };
  pushBack(close);
  $$('[data-back]', l).forEach(b => b.onclick = close);
  return { l, close };
}

/* ---------- Aperture esterne e condivisione ---------- */
function openExternal(url) { window.open(url, '_system') || (location.href = url); }
const mapsUrl = (lat, lng, name) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name ? name : lat + ',' + lng)}&query_place_id=&center=${lat},${lng}`;
async function share(text, title = 'WE/PLAN/S') {
  try {
    if (isNative && Plugins.Share) { await Plugins.Share.share({ title, text, dialogTitle: 'Condividi' }); return; }
    if (navigator.share) { await navigator.share({ title, text }); return; }
  } catch (e) { return; }
  openExternal('https://wa.me/?text=' + encodeURIComponent(text));
}

/* ---------- Piccoli componenti ---------- */
const calm = (lvl, loud) => `<span class="calm ${loud ? 'loud' : ''}" title="Livello di folla">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= lvl ? 'f' : ''}"></i>`).join('')}</span>`;
// Rilegatura dell'agenda: la spirale dorata entra nei fori della pagina
const RING = '<i><svg viewBox="0 0 20 34"><ellipse class="hole" cx="10" cy="25" rx="7.5" ry="5.5"/><rect class="wire" x="4.6" y="1.5" width="4" height="25" rx="2"/><rect class="wire" x="11.4" y="1.5" width="4" height="25" rx="2"/></svg></i>';
const rings = n => `<div class="rings" aria-hidden="true">${RING.repeat(n)}</div>`;
const plur = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const sentence = t => { t = String(t || '').trim(); return t && t === t.toUpperCase() ? t[0] + t.slice(1).toLowerCase() : t; };
const placeTxt = n => ['', 'quieto', 'tranquillo', 'vivace', 'affollato', 'pienone'][n] || '';
// Ridisegna senza far saltare le file di pulsanti che scorrono di lato: restano dov'erano e la scelta attiva torna in vista
function keepRows(root, draw) {
  const before = $$('.scrollx', root).map(x => x.scrollLeft);
  draw();
  $$('.scrollx', root).forEach((row, i) => {
    row.scrollLeft = before[i] || 0;
    const on = $('.on', row); if (!on) return;
    const a = on.getBoundingClientRect(), b = row.getBoundingClientRect();
    if (a.left < b.left + 16 || a.right > b.right - 16) row.scrollTo({ left: row.scrollLeft + a.left - b.left - (b.width - a.width) / 2, behavior: before.length ? 'smooth' : 'auto' });
  });
}
const euro = n => n === 0 ? 'Gratis' : '€'.repeat(n);
const crowdTxt = n => ['', 'intimo', 'raccolto', 'vivace', 'affollato', 'pienone'][n] || '';
const people = n => !n ? 'grande afflusso' : n >= 1000 ? `~${Math.round(n / 1000)}mila persone` : `~${n} persone`;
function placeCard(p, extra = '', cls = '') {
  const c = CAT[p.cat] || CAT.relax;
  return `<button class="pc tap ${cls}" data-place="${p.id}">
    <div class="sw c-${p.cat}">${c.e}</div>
    <div class="grow"><h4>${esc(p.name)}</h4><p>${esc(p.zone)} · ${esc(p.desc)}</p>
      <div class="meta"><span class="chip cat c-${p.cat}">${c.l}</span><span class="chip">${euro(p.price)}</span><span class="chip">${calm(p.mood, p.mood >= 4)} ${placeTxt(p.mood)}</span></div>${extra}</div>
  </button>`;
}
function hotCard(h) {
  return `<button class="hot tap" data-hot="${h.id}">
    <div class="pulse"></div><small>${fmtDay(h.date)}${hasHour(h) ? ' · ' + hr(h) : ''}</small>
    <h4>${esc(h.venue)}</h4><p>${esc(h.title)}${h.artist ? ' · ' + esc(h.artist) : ''}</p>
    <p style="margin-top:6px;font-weight:700">${people(h.people)} · evita ~${dec(h.radius)} km intorno</p>${h.km != null ? `<p style="margin-top:2px">📍 a ${kmTxt(h.km)} da te · ${esc(cityName(h))}</p>` : ''}
    <div class="meter">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= h.crowd ? 'f' : ''}"></i>`).join('')}</div></button>`;
}
function ticket(e, actions = '', tag = '') {
  const d = D.parse(e.date);
  const info = [e.venue, hasHour(e) && hr(e), cityName(e)].filter(Boolean).join(' · ');
  return `<div class="ticket ${e.crowd >= 4 ? 'loud' : ''}"><div class="stub"><span>${GG[d.getDay()]}</span><b>${d.getDate()}</b><span>${MESI[d.getMonth()]}</span></div>
    <div class="body"><h4>${esc(e.title)}</h4><p>${esc(info)}</p>
    <div class="meta" style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px">${tag}${e.crowd ? `<span class="chip ${e.crowd >= 4 ? 'red' : 'green'}">${crowdTxt(e.crowd)}</span>` : ''}${e.km != null ? `<span class="chip teal">📍 ${kmTxt(e.km)}</span>` : ''}${e.demo ? '<span class="chip demo">DEMO</span>' : ''}</div>
    ${actions ? `<div class="acts">${actions}</div>` : ''}</div></div>`;
}

/* ---------- Navigazione ---------- */
const TABS = [['home', 'home', 'Home'], ['we', 'people', 'Il tuo WE'], null, ['radar', 'radar', 'Radar'], ['follow', 'heart', 'Seguiti']];
function renderNav() {
  $('#nav').innerHTML = `<div class="row">${TABS.map(t => t ? `<button class="t tap ${state.tab === t[0] || (t[0] === 'radar' && state.tab === 'strikes') ? 'on' : ''}" data-tab="${t[0]}">${ic(t[1])}${t[2]}<span class="dot"></span></button>`
    : `<button class="sunbtn tap" id="plan-btn" aria-label="Lancia un Plan">${ic('plus')}</button>`).join('')}</div>`;
  $$('[data-tab]', $('#nav')).forEach(b => b.onclick = () => showTab(b.dataset.tab));
  $('#plan-btn').onclick = openLaunch;
}
function showTab(tab) {
  state.tab = tab;
  $$('.screen').forEach(s => s.classList.toggle('on', s.id === 's-' + tab));
  renderNav();
  if (tab === 'we') { renderWe(); weSyncAll(); }
  if (tab === 'radar') renderRadar();
  if (tab === 'strikes') renderStrikes();
  if (tab === 'follow') renderFollow();
  if (tab === 'home') renderHome(true);
}

/* ---------- Posizione (GPS) e raggio ---------- */
async function locate(manual) {
  try {
    let pos;
    const G = Plugins.Geolocation;
    if (isNative && G) {
      let perm = await G.checkPermissions();
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') perm = await G.requestPermissions({ permissions: ['location', 'coarseLocation'] });
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') throw new Error('perm');
      pos = await G.getCurrentPosition({ enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60 * 1000 });
    } else {
      pos = await new Promise((res, rej) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(res, rej, { timeout: 12000, maximumAge: 600000 }) : rej(new Error('no')));
    }
    state.geo = { lat: pos.coords.latitude, lng: pos.coords.longitude, at: Date.now() };
    store.set('geo', state.geo);
    if (manual) toast(`📍 Trovata: vicino a ${geoPoint(state.geo).near.name}`);
    return state.geo;
  } catch (e) {
    if (manual) toast(String(e && e.message) === 'perm' ? 'Serve il permesso di posizione' : 'Posizione non disponibile, riprova all\'aperto');
    return null;
  }
}
const areaRadar = (date, a = area()) => chaos(a.near ? { lat: a.lat, lng: a.lng } : a.town || a.city, date, state.strikes, state.eventsTo);
const areaOn = (id, a) => !a.near && id === state.radar.city;
// "Area" attiva per home e radar: una città del catalogo oppure "intorno a me" entro il raggio
const isNear = () => state.radar.city === 'near' && !!state.geo;
function area() {
  if (isNear()) { const g = geoPoint(state.geo); return { near: true, lat: g.lat, lng: g.lng, name: `entro ${state.radius} km da te`, short: 'Intorno a te', city: g.near }; }
  const c = spot(state.radar.city) || city('roma'); if (!city(c.id)) return { near: false, town: c, lat: c.lat, lng: c.lng, name: c.name, short: c.name, city: nearestCity(c.lat, c.lng).c };
  return { near: false, lat: c.lat, lng: c.lng, name: c.name, short: c.name, city: c };
}
function areaHot(from, to) { const a = area(); return a.near || a.town ? hotspotsNear(a.lat, a.lng, a.near ? state.radius : 25, from, to) : hotspots(a.city.id, from, to); }
function areaPlaces() { const a = area(); return a.near || a.town ? placesNear(a.lat, a.lng, a.near ? state.radius : 70).map(x => x.p) : PLACES.filter(p => p.city === a.city.id); }
async function pickNear() {
  if (!state.geo && !(await locate(true))) return false;
  state.radar.city = 'near'; store.set('home', 'near'); return true;
}
const dec = n => String(Math.round(n * 10) / 10).replace('.', ','); // 0,8 e non 0.8
const kmTxt = k => k < 1 ? `${Math.round(k * 1000)} m` : `${k < 10 ? dec(k) : Math.round(k)} km`;
const RADII = [10, 25, 50, 100, 200, 300, 500];
const cityChips = (attr, a) => [...CITIES, ...TOWNS].map(c => `<button class="opt tap ${areaOn(c.id, a) ? 'on' : ''}" ${attr}="${c.id}">${c.name}</button>`).join('');
function openRadius(after) {
  let r = state.radius;
  const html = () => `<h2 class="wq">Quanto <i>lontano</i> guardiamo?</h2><p class="wsub">Eventi, zone calde e posti tranquilli entro questa distanza da te.</p>
    <div style="text-align:center;margin:6px 0 10px"><span class="disp" style="font-size:54px;font-weight:900;color:var(--ocean)" id="rv">${r}</span><span class="disp" style="font-size:22px"> km</span></div>
    <input type="range" class="range" id="rr" aria-label="Raggio in chilometri" min="5" max="500" step="5" value="${r}">
    <div class="chips" style="margin-top:14px;justify-content:center">${RADII.map(x => `<button class="opt sunny tap ${x === r ? 'on' : ''}" data-rad="${x}">${x} km</button>`).join('')}</div>
    <div class="wnav"><button class="btn ghost tap" data-back>Annulla</button><button class="btn coral tap" id="rok">Usa ${r} km</button></div>`;
  const { box, close } = sheet(html());
  const bind = () => {
    $$('[data-back]', box).forEach(b => b.onclick = close);
    const rr = $('#rr', box);
    rr.oninput = () => { r = +rr.value; $('#rv', box).textContent = r; $('#rok', box).textContent = `Usa ${r} km`; $$('[data-rad]', box).forEach(b => b.classList.toggle('on', +b.dataset.rad === r)); };
    $$('[data-rad]', box).forEach(b => b.onclick = () => { r = +b.dataset.rad; box.innerHTML = GRAB + html(); bind(); });
    $('#rok', box).onclick = () => { state.radius = r; store.set('radius', r); close(); toast(`Raggio impostato: ${r} km`); after ? after() : rerender(); };
  };
  bind();
}
function rerender() { if (state.tab === 'home') renderHome(); if (state.tab === 'radar') renderRadar(); if (state.tab === 'follow') renderFollow(); if (state.tab === 'we') renderWe(); }
const radiusChip = () => `<button class="opt tap rad-chip" data-radius>📏 ${state.radius} km</button>`;
const nearChip = (attr, on) => `<button class="opt tap ${on ? 'on' : ''}" ${attr}="near" style="flex:none">📍 Intorno a me</button>`;

/* ---------- Home ---------- */
function draftLabels() {
  const d = state.draft, w = WHO.find(x => x.id === d.who), m = MOODS.find(x => x.id === d.mood);
  const A = resolveStart(d.cityA, state.geo) || city('roma'), B = d.cityB && city(d.cityB);
  const an = A.id === 'geo' ? `📍 La tua posizione (vicino a ${A.near.name})` : A.name;
  return {
    where: B && B.id !== (A.near || A).id ? `${A.id === 'geo' ? '📍 Tu' : A.name} + ${B.name} → a metà strada` : an,
    when: d.from === d.to ? fmtDay(d.from) : `${d.from.slice(0, 7) === d.to.slice(0, 7) ? fmtDay(d.from).replace(/ \S+$/, '') : fmtDay(d.from)} → ${fmtDay(d.to).replace(/ /g, '\u00a0')}`,
    who: `${w.e} ${w.l}`, mood: `${m.e} ${m.l}`,
  };
}
// Versione sempre accanto al nome, con "verifica aggiornamenti" integrata (compatta nella testata)
const verText = short => `v${APP_VERSION} · ${state.update ? 'Aggiorna!' : short ? '⟳ verifica' : '⟳ Verifica aggiornamenti'}`;
function verPill(cls = '', short = false) {
  return `<button class="ver tap ${cls} ${state.update ? 'upd' : ''}" data-ver ${short ? 'data-short' : ''} aria-label="Verifica aggiornamenti">${verText(short)}</button>`;
}
function renderHome(enter) { keepRows($('#s-home'), () => drawHome(enter === true)); }
function drawHome(enter) {
  const L = draftLabels(), AR = area();
  const [ws, we] = D.weekend();
  const hot = areaHot(D.today(), D.add(D.today(), 7));
  const quiet = areaPlaces().filter(p => p.mood <= 1).slice(0, 6);
  const upcoming = state.saved.filter(e => e.date >= D.today()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const nearStrikes = (state.strikes || []).filter(s => s.end >= D.today() && s.start <= D.add(D.today(), 10) && /ferrov|pubblico|aereo/i.test(s.sector) && (/nazionale/i.test(s.relevance) || /italia/i.test(s.region)));
  const left = searchesLeft();
  $('#s-home').innerHTML = `
    <div class="hero">
      <div class="sunrise" aria-hidden="true"><i class="glow"></i><i class="rays"></i><i class="disc"></i></div>
      <div class="brand">${LOGO}${verPill('', true)}<span style="flex:1"></span>
        <button class="round tap" id="prof" style="background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.2);color:#fff" aria-label="Profilo">${ic('user')}</button></div>
      <h1>Vivi il weekend,<br><i>salta il caos.</i></h1>
      <p class="sub">Decidete con uno swipe. Scioperi e folla li controlliamo noi.</p>
    </div>
    <div class="capsule two2 ${enter ? 'in' : ''}">
      ${rings(6)}
      <button class="q tap" data-step="0"><div class="k">${ic('people')}</div><div><small>Chi</small><span>${esc(L.who)}</span></div></button>
      <button class="q tap" data-step="1"><div class="k">${ic('pin')}</div><div><small>Dove</small><span>${esc(L.where)}</span></div></button>
      <button class="q tap" data-step="2"><div class="k">${ic('cal')}</div><div><small>Quando</small><span>${esc(L.when)}</span></div></button>
      <button class="q tap" data-step="3"><div class="k">${ic('mood')}</div><div><small>Che mood</small><span>${esc(L.mood)}</span></div></button>
      <button class="go tap" id="go">Trova il nostro piano</button>
    </div>
    <div class="quota">${state.tier === 'free' ? `Ricerche gratuite questo mese: <b>${left}/${FREE_SEARCHES}</b> · <a href="#" id="gopro">Premium</a>` : 'Premium attivo: ricerche illimitate'}</div>
    ${homeWe()}
    ${nearStrikes.length ? `<button class="banner tap" style="margin-top:22px;width:100%;text-align:left" id="strk-b"><div class="bi">${ic('train')}</div><div><b>Occhio agli scioperi</b><p>${esc(nearStrikes[0].sector)} · ${fmtDay(nearStrikes[0].start)}${nearStrikes[0].end !== nearStrikes[0].start ? ' → ' + fmtDay(nearStrikes[0].end) : ''}${nearStrikes.length > 1 ? (nearStrikes.length === 2 ? ' e un altro' : ` e altri ${nearStrikes.length - 1}`) : ''}. Tocca per i dettagli.</p></div></button>` : ''}
    <div class="sec"><h3>Radar <i>Caos</i></h3><button class="more" id="to-radar">Apri →</button></div>
    <div class="row cityrow scrollx">${nearChip('data-home', AR.near)}${AR.near ? radiusChip() : ''}${cityChips('data-home', AR)}</div>
    <button class="tap rwrap" id="hr">${radarBox(areaRadar(ws), 'span')}</button><p class="rcap">${esc(AR.short)}, ${fmtDay(ws)}</p>
    ${hot.length ? `<div class="hscroll">${hot.map(hotCard).join('')}</div>` : `<div class="banner green"><div class="bi">${ic('check')}</div><div><b>Settimana tranquilla ${AR.near ? esc(AR.name) : 'a ' + esc(AR.name)}</b><p>Nessun grande evento in vista nei prossimi 7 giorni.</p></div></div>`}
    <div class="sec"><h3>Angoli <i>tranquilli</i></h3><span class="muted" style="font-size:13px">${esc(AR.short)}</span></div>
    <div class="hscroll">${quiet.map(p => placeCard(p, '', 'mini')).join('')}</div>
    ${upcoming.length ? `<div class="sec"><h3>I tuoi <i>prossimi</i> eventi</h3><button class="more" data-tab2="follow">Tutti →</button></div>${upcoming.map(e => ticket(e, '', countdown(e))).join('')}` : ''}
    <div class="card" style="margin-top:26px;background:var(--mint);border:0">
      <p class="quote">Anche se non apri Instagram, non resti fuori dal giro.</p>
      <p class="muted" style="margin:8px 0 12px;font-size:13.5px">Segui artisti, locali e profili: ti avvisiamo noi quando c'è qualcosa, e lo giri al gruppo in un tocco.</p>
      <button class="btn sm" data-tab2="follow">${ic('heart')} I miei seguiti</button>
    </div>`;
  const h = $('#s-home');
  $$('[data-step]', h).forEach(b => b.onclick = () => openWizard(+b.dataset.step));
  $('#go', h).onclick = runPlan;
  $('#prof', h).onclick = openProfile;
  const gp = $('#gopro', h); if (gp) gp.onclick = e => { e.preventDefault(); openPremium(); };
  $('#to-radar', h).onclick = () => showTab('radar');
  $('#hr', h).onclick = () => { state.radar.date = ws; showTab('radar'); };
  const hw = $('#hwe', h); if (hw) hw.onclick = () => showTab('we');
  $$('[data-hplan]', h).forEach(b => b.onclick = () => { const sp = WE.list.find(x => x.id === b.dataset.hs); openWePlan(sp, sp.items.find(p => p.id === b.dataset.hplan)); });
  const sb = $('#strk-b', h); if (sb) sb.onclick = () => showTab('strikes');
  $$('[data-home]', h).forEach(b => b.onclick = async () => { if (b.dataset.home === 'near') { if (await pickNear()) renderHome(); return; } state.radar.city = b.dataset.home; store.set('home', b.dataset.home); renderHome(); });
  $$('[data-radius]', h).forEach(b => b.onclick = () => openRadius());
  $$('[data-tab2]', h).forEach(b => b.onclick = () => showTab(b.dataset.tab2));
  bindCommon(h);
}
// Il WE in home: cosa c'è da votare e il prossimo Plan confermato, con il suo semaforo
function homeWe() {
  if (!WE.list.length) return `<div class="sec"><h3>Il tuo <i>WE</i></h3></div><button class="wecta tap" id="hwe"><span class="avs"><span class="av" style="background:#85ced1">A</span><span class="av" style="background:#ef8879">B</span></span><span class="grow"><b>Decidete insieme</b><small>Crea uno spazio per voi due o per il gruppo</small></span><span class="go2">${ic('plus')}</span></button>`;
  const todo = WE.list.reduce((n, s) => n + (s.here[0] ? deck(s, s.me).length : 0), 0);
  const next = WE.list.flatMap(s => s.items.filter(p => p.type === 'plan' && p.date && !isPast(p) && planStatus(s, p) === 'match').map(p => ({ s, p }))).sort((a, b) => a.p.date.localeCompare(b.p.date))[0];
  return `<div class="sec"><h3>Il tuo <i>WE</i></h3><button class="more" id="hwe">Apri →</button></div>
    ${next ? planCard(next.s, next.p, 'match').replace('data-plan=', `data-hs="${next.s.id}" data-hplan=`) : ''}
    ${todo ? `<button class="wecta tap" data-tab2="we"><span class="num">${todo}</span><span class="grow"><b>${todo === 1 ? 'Un\'idea aspetta' : 'Idee che aspettano'} il tuo swipe</b><small>${esc(WE.list.filter(s => deck(s, s.me).length).map(s => s.name).join(', '))}</small></span></button>` : next ? '' : `<button class="wecta tap" data-tab2="we"><span class="num">✓</span><span class="grow"><b>Tutto votato</b><small>Lancia un Plan con il tasto +</small></span></button>`}`;
}
function countdown(e) {
  const n = D.diff(D.today(), e.date);
  return `<span class="chip coral">${n === 0 ? 'Oggi!' : n === 1 ? 'Domani' : `Tra ${n} giorni`}</span>`;
}
function bindCommon(root) {
  $$('[data-place]', root).forEach(b => b.onclick = () => openPlace(PLACES.find(p => p.id === b.dataset.place), b.dataset.date));
  $$('[data-hot]', root).forEach(b => b.onclick = () => openEvent(allEvents().find(e => e.id === b.dataset.hot)));
  $$('[data-ver]', root).forEach(b => b.onclick = e => { e.stopPropagation(); checkUpdate(true); });
}

/* ---------- Wizard "stile Airbnb" ---------- */
let wizClose = null, wizStep = -1;
function openWizard(step) {
  const d = state.draft;
  const total = 4;
  const body = () => {
    if (step === 0) return `<h2 class="wq">Chi si <i>organizza?</i></h2><p class="wsub">Così scegliamo posti e ritmi giusti.</p>
      <div class="grid2">${WHO.map(w => `<button class="who tap ${d.who === w.id ? 'on' : ''}" data-who="${w.id}"><span class="e">${w.e}</span><b>${w.l}</b><small>${w.s}</small></button>`).join('')}</div>`;
    if (step === 1) {
      const split = d.who === 'distance' || d.who === 'friends' || !!d.cityB;
      const opts = (sel, key) => CITIES.map(c => `<button class="opt tap ${sel === c.id ? 'on' : ''}" data-${key}="${c.id}">${c.name}</button>`).join('');
      return `<h2 class="wq">${split ? 'Da dove <i>partite?</i>' : 'Dove <i>andiamo?</i>'}</h2>
        <p class="wsub">${split ? 'Se partite da due città diverse, troviamo noi il punto d\'incontro più equo.' : 'Scegli la città del tuo weekend.'}</p>
        <span class="field">${split ? 'Io parto da' : 'Città'}</span><div class="chips"><button class="opt sunny tap ${d.cityA === 'geo' ? 'on' : ''}" data-ca="geo">📍 La mia posizione${d.cityA === 'geo' && state.geo ? ' · vicino a ' + esc(geoPoint(state.geo).near.name) : ''}</button>${opts(d.cityA, 'ca')}</div>
        ${d.cityA === 'geo' && !split ? `<p class="muted" style="font-size:13px;margin:10px 2px 0">Ti mostriamo gli eventi entro <b>${state.radius} km</b> · <a href="#" id="wrad">cambia raggio</a></p>` : ''}
        ${split ? `<span class="field">${d.who === 'friends' ? 'Gli altri partono da' : 'Tu (l\'altra metà) parti da'}</span><div class="chips"><button class="opt tap ${!d.cityB ? 'on' : ''}" data-cb="">Stessa città</button>${opts(d.cityB, 'cb')}</div>` :
          `<button class="toggle tap" id="split"><div><b>Partite da città diverse?</b><small>Relazione a distanza, amici sparsi…</small></div><span class="sw"></span></button>`}`;
    }
    if (step === 2) {
      const [w1a, w1b] = D.weekend(), [w2a, w2b] = D.weekend(1), t = D.today();
      const presets = [['wk', 'Questo weekend', w1a, w1b], ['nwk', 'Prossimo weekend', w2a, w2b], ['today', 'Oggi', t, t], ['tom', 'Domani', D.add(t, 1), D.add(t, 1)]];
      return `<h2 class="wq">Quando <i>vi vedete?</i></h2><p class="wsub">Controlliamo eventi affollati e scioperi proprio in quei giorni.</p>
        <div class="chips">${presets.map(p => `<button class="opt sunny tap ${d.when === p[0] ? 'on' : ''}" data-when="${p[0]}" data-f="${p[2]}" data-t="${p[3]}">${p[1]}</button>`).join('')}</div>
        <span class="field">Oppure scegli le date</span>
        <div class="two"><input class="inp" type="date" id="df" aria-label="Dal giorno" value="${d.from}" min="${t}"><input class="inp" type="date" id="dt" aria-label="Al giorno" value="${d.to}" min="${t}"></div>`;
    }
    return `<h2 class="wq">Che <i>mood</i> avete?</h2><p class="wsub">Diteci quanta folla volete intorno.</p>
      <div style="display:grid;gap:10px">${MOODS.map(m => `<button class="who tap ${d.mood === m.id ? 'on' : ''}" data-mood="${m.id}" style="flex-direction:row;align-items:center;min-height:0"><span class="e">${m.e}</span><div><b>${m.l}</b><br><small>${m.s}</small></div></button>`).join('')}</div>
      <button class="toggle tap ${d.avoid ? 'on' : ''}" id="avoid"><div><b>Evita le zone affollate</b><small>Concerti, partite, cortei: ti portiamo altrove</small></div><span class="sw"></span></button>
      <span class="field">Cosa vi piace</span>
      <div class="chips">${Object.entries(CAT).filter(([k]) => PLACES.some(p => p.cat === k)).map(([k, c]) => `<button class="opt tap ${d.interests.includes(k) ? 'on' : ''}" data-int="${k}">${c.e} ${c.l}</button>`).join('')}</div>
      <span class="field">Budget</span>
      <div class="chips">${[0, 1, 2, 3].map(n => `<button class="opt sunny tap ${d.budget === n ? 'on' : ''}" data-bud="${n}">${n === 0 ? 'Solo gratis' : '€'.repeat(n)}</button>`).join('')}</div>`;
  };
  let fresh = true; // le animazioni d'ingresso solo quando cambia il passo, non a ogni tocco
  const html = () => `<div class="steps">${Array.from({ length: total }, (_, i) => `<i class="${i <= step ? 'f' : ''}"></i>`).join('')}</div>
    <div class="${fresh ? 'in' : ''}">${body()}</div>
    <div class="wnav">${step > 0 ? `<button class="btn ghost tap" id="wprev">${ic('back')} Indietro</button>` : `<button class="btn ghost tap" data-back>Chiudi</button>`}
    ${step < total - 1 ? `<button class="btn tap" id="wnext">Avanti</button>` : `<button class="btn coral tap" id="wgo">Trova il piano</button>`}</div>`;
  let box, top = 0;
  if (wizClose && $('#sheet').classList.contains('on')) { box = $('#sheet .box'); fresh = wizStep !== step; top = fresh ? 0 : box.scrollTop; box.innerHTML = GRAB + html(); box.scrollTop = top; }
  else { const s = sheet(html(), () => { wizClose = null; saveDraft(); if (state.tab === 'home') renderHome(); }); box = s.box; wizClose = s.close; }
  wizStep = step;
  const re = () => openWizard(step);
  $$('[data-back]', box).forEach(b => b.onclick = wizClose);
  const prev = $('#wprev', box); if (prev) prev.onclick = () => { step--; re(); };
  const next = $('#wnext', box); if (next) next.onclick = () => { step++; re(); };
  const go = $('#wgo', box); if (go) go.onclick = () => { wizClose(); runPlan(); };
  $$('[data-who]', box).forEach(b => b.onclick = () => { d.who = b.dataset.who; if (d.who !== 'distance' && d.who !== 'friends') d.cityB = ''; step = 1; re(); });
  $$('[data-ca]', box).forEach(b => b.onclick = async () => { if (b.dataset.ca === 'geo' && !state.geo && !(await locate(true))) return; d.cityA = b.dataset.ca; re(); });
  const wr = $('#wrad', box); if (wr) wr.onclick = e => { e.preventDefault(); openRadius(() => openWizard(1)); };
  $$('[data-cb]', box).forEach(b => b.onclick = () => { d.cityB = b.dataset.cb; re(); });
  const sp = $('#split', box); if (sp) sp.onclick = () => { const a = resolveStart(d.cityA, state.geo); d.cityB = CITIES.find(c => c.id !== (a ? (a.near || a).id : '')).id; re(); };
  $$('[data-when]', box).forEach(b => b.onclick = () => { d.when = b.dataset.when; d.from = b.dataset.f; d.to = b.dataset.t; re(); });
  const df = $('#df', box), dt = $('#dt', box);
  if (df) df.onchange = () => { d.from = df.value || d.from; if (d.to < d.from) d.to = d.from; d.when = 'custom'; re(); };
  if (dt) dt.onchange = () => { d.to = dt.value < d.from ? d.from : dt.value; d.when = 'custom'; re(); };
  $$('[data-mood]', box).forEach(b => b.onclick = () => { d.mood = b.dataset.mood; re(); });
  const av = $('#avoid', box); if (av) av.onclick = () => { d.avoid = !d.avoid; re(); };
  $$('[data-int]', box).forEach(b => b.onclick = () => { const k = b.dataset.int; d.interests = d.interests.includes(k) ? d.interests.filter(x => x !== k) : [...d.interests, k]; re(); });
  $$('[data-bud]', box).forEach(b => b.onclick = () => { d.budget = +b.dataset.bud; re(); });
  saveDraft();
}

/* ---------- Piano ---------- */
async function runPlan() {
  if (state.draft.cityA === 'geo' && !state.geo && !(await locate(true))) { openWizard(1); return; }
  if (!useSearch()) { openPremium('Hai usato le ricerche gratuite di questo mese.'); return; }
  state.draft.radius = state.radius;
  state.plan = buildPlan(state.draft, state.strikes || [], state.geo);
  renderHome();
  openPlan(state.plan);
}
function planText(pl) {
  const lines = [`WE/PLAN/S · ${pl.city.name}`, pl.meet ? `Punto d'incontro: ${pl.city.name}` : ''];
  pl.days.forEach(d => { lines.push('', `📅 ${fmtDay(d.date)}`); d.items.forEach(it => lines.push(`${SLOTS.find(s => s.id === it.slot).e} ${it.p.name} (${it.p.zone})`)); });
  if (pl.hot.length) lines.push('', '🚧 Da evitare: ' + pl.hot.map(h => `${h.venue} (${fmtDay(h.date)}, ${hr(h)})`).join('; '));
  if (pl.strikes.length) lines.push('', '🚆 Scioperi: ' + pl.strikes.map(s => `${s.sector} ${fmtDay(s.start)}`).join('; '));
  return lines.filter(x => x !== '').join('\n').replace(/\n📅/g, '\n\n📅');
}
function openPlan(pl) {
  const r = pl.req, who = WHO.find(w => w.id === r.who), m = MOODS.find(x => x.id === r.mood);
  const html = `
    <div class="head">${backBtn()}<div class="grow"><small>Il vostro piano</small><h2>${esc(pl.city.name)}</h2></div><button class="round tap" id="pshare" aria-label="Condividi">${ic('share')}</button></div>
    <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:-6px"><span class="chip teal">${who.e} ${who.l}</span><span class="chip coral">${m.e} ${m.l}</span><span class="chip">${r.from === r.to ? fmtDay(r.from) : fmtDay(r.from) + ' → ' + fmtDay(r.to)}</span>${usingDemo() ? '<span class="chip demo">EVENTI DEMO</span>' : ''}</div>
    ${pl.meet ? `<div class="banner teal" style="margin-top:16px"><div class="bi">${ic('pin')}</div><div><b>Vi vedete a ${esc(pl.city.name)}</b><p>È il punto più equo: circa ${pl.meet.da} km da ${esc(pl.meet.a.name)} e ${pl.meet.db} km da ${esc(pl.meet.b.name)}.</p></div></div>` : ''}
    ${pl.start ? `<div class="banner teal" style="margin-top:16px"><div class="bi">${ic('pin')}</div><div><b>Parti dalla tua posizione</b><p>Il programma è a ${esc(pl.city.name)} (a circa ${pl.start.km} km da te). Gli eventi sono quelli entro ${pl.radius} km. <a href="#" id="prad">Cambia raggio</a></p></div></div>` : ''}
    ${pl.strikes.map(s => `<div class="banner" style="margin-top:12px"><div class="bi">${ic('train')}</div><div><b>Sciopero ${esc(s.sector.toLowerCase())} · ${s.start === s.end ? fmtDay(s.start) : fmtDay(s.start) + ' → ' + fmtDay(s.end)}</b><p>${esc(sentence(s.mode))}${s.mode ? ' · ' : ''}${esc(s.relevance)}. ${esc(s.tip)}</p></div></div>`).join('')}
    ${state.strikes == null ? `<div class="banner coral" style="margin-top:12px"><div class="bi">${ic('info')}</div><div><b>Scioperi non ancora verificati</b><p>Apri Radar Caos, Scioperi, con la connessione attiva per incrociarli con le tue date.</p></div></div>` : ''}
    ${pl.hot.length ? `<div class="banner" style="margin-top:12px;background:var(--card)"><div class="bi">${ic('alert')}</div><div><b>Dove c'è casino in quei giorni</b><p>${pl.hot.map(h => `<b style="display:inline;font-size:13.5px">${esc(h.venue)}</b> ${fmtDay(h.date)}, ${hr(h)} (${people(h.people)})`).join('<br>')}</p>
      <p style="margin-top:6px">${r.avoid ? 'Il piano vi tiene alla larga da queste zone quando si riempiono.' : 'Hai scelto di non evitarle: occhio a traffico e mezzi pieni.'}</p></div></div>` : `<div class="banner green" style="margin-top:12px"><div class="bi">${ic('check')}</div><div><b>Nessuna folla in vista</b><p>Niente grandi eventi in zona in quei giorni.</p></div></div>`}
    ${pl.days.map(day => {
      const d = D.parse(day.date);
      return `<div class="page in">${rings(6)}
        <div class="top"><div class="dnum">${d.getDate()}</div><div class="dtxt grow"><b>${GG_L[d.getDay()]}</b><span>${MESI_L[d.getMonth()]} · ${plur(day.items.length, 'tappa', 'tappe')}${day.hot.length ? ' · ⚠ ' + plur(day.hot.length, 'evento affollato', 'eventi affollati') : ''}</span></div></div>
        ${day.items.length ? day.items.map(it => {
          const sl = SLOTS.find(s => s.id === it.slot);
          const st = it.hot ? `<div class="sticker">${ic('alert', 'ic')} A ${dec(it.hot.km)} km da ${esc(it.hot.ev.venue)} (${hr(it.hot.ev)})</div>`
            : (day.hot.length ? `<div class="sticker ok">${ic('check', 'ic')} Lontano dalla folla</div>` : '');
          return `<div class="slot"><div class="tl"><div class="s">${sl.e}</div><div class="ln"></div></div><div class="grow"><div class="lbl">${sl.l}</div>${placeCard(it.p, st).replace('data-place=', `data-date="${day.date}" data-place=`)}</div></div>`;
        }).join('') : `<div class="empty"><div class="big">🧭</div><b>Giornata libera</b>Con questi filtri non troviamo tappe: prova un budget più alto o più interessi.</div>`}
      </div>`;
    }).join('')}
    ${pl.events.length ? `<div class="sec"><h3>Eventi <i>adatti</i> a voi</h3>${pl.start ? `<span class="muted" style="font-size:13px">entro ${pl.radius} km</span>` : ''}</div>${pl.events.map(e => ticket(e, `<button class="btn sm ghost tap" data-save="${e.id}">${ic('bell')} Ricordamelo</button>`)).join('')}` : ''}
    <div class="btns"><button class="btn ghost tap" id="psave">${ic('heart')} Salva</button><button class="btn coral tap" id="pwa">${ic('people')} Proponi nel WE</button></div>
    <p class="muted" style="font-size:12px;text-align:center;margin-top:18px">${usingDemo() ? 'Eventi dimostrativi: collegati a internet per scaricare quelli reali.' : 'Eventi da calendari sportivi, Ticketmaster, Eventfrog e community. Scioperi dal MIT.'}</p>`;
  const { l } = layer('l-plan', html);
  bindCommon(l);
  $('#pshare', l).onclick = () => share(planText(pl), 'Il nostro piano');
  $('#pwa', l).onclick = () => proposePlan({ emoji: '🧳', title: `${r.from === r.to ? 'Giornata' : 'Weekend'} a ${pl.city.name}`, date: r.from, spot: pl.city.id, note: pl.days.map(d => `${fmtDay(d.date)}: ${d.items.map(i => i.p.name).join(', ') || 'libero'}`).join('\n').slice(0, 400) });
  const prad = $('#prad', l); if (prad) prad.onclick = e => { e.preventDefault(); openRadius(() => { goBack(); state.draft.radius = state.radius; state.plan = buildPlan(state.draft, state.strikes || [], state.geo); setTimeout(() => openPlan(state.plan), 80); }); };
  $('#psave', l).onclick = () => { state.plans = [{ at: Date.now(), req: pl.req, city: pl.city.id }, ...state.plans].slice(0, 20); store.set('plans', state.plans); toast('Piano salvato nel profilo ✓'); };
  $$('[data-save]', l).forEach(b => b.onclick = () => saveEvent(allEvents().find(e => e.id === b.dataset.save)));
}

/* ---------- Schede luogo ed evento ---------- */
function openPlace(p, date) {
  if (!p) return;
  const c = CAT[p.cat];
  const d = date || D.today();
  const nh = nearHot(p, d, hotspots(p.city, d));
  sheet(`<div class="head" style="margin-top:0">${backBtn()}<div class="grow"><small>${c.e} ${c.l} · ${esc(p.zone)}</small><h2 style="font-size:25px">${esc(p.name)}</h2></div></div>
    <p class="quote" style="font-size:16px">${esc(p.desc)}</p>
    <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:14px"><span class="chip">${euro(p.price)}</span><span class="chip">Folla abituale ${calm(p.mood, p.mood >= 4)}</span><span class="chip teal">Ideale: ${p.slot === 'tutto' ? 'tutto il giorno' : p.slot}</span>${p.tags.map(t => `<span class="chip">#${esc(t)}</span>`).join('')}</div>
    ${nh ? `<div class="banner" style="margin-top:14px"><div class="bi">${ic('alert')}</div><div><b>${fmtDay(d)}: zona calda</b><p>A ${dec(nh.km)} km c'è «${esc(nh.ev.title)}» (${hr(nh.ev)}, ${people(nh.ev.people)}). Meglio andarci di mattina.</p></div></div>`
      : `<div class="banner green" style="margin-top:14px"><div class="bi">${ic('check')}</div><div><b>${fmtDay(d)}: zona tranquilla</b><p>Nessun grande evento nei dintorni.</p></div></div>`}
    <div class="btns"><button class="btn tap" id="pmap">${ic('map')} Portami lì</button><button class="btn ghost tap" id="psh">${ic('people')} Proponi nel WE</button></div>`);
  $('#pmap').onclick = () => openExternal(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`);
  $('#psh').onclick = () => proposePlan({ emoji: c.e, title: p.name, place: p.zone, spot: p.city, lat: p.lat, lng: p.lng, date: date || '', note: p.desc });
}
function openEvent(e) {
  if (!e) return;
  const quiet = PLACES.filter(p => p.city === e.city && p.mood <= 2)
    .map(p => ({ p, km: km(p.lat, p.lng, e.lat, e.lng) })).filter(x => x.km > e.radius * 1.5).sort((a, b) => b.km - a.km).slice(0, 3);
  sheet(`<div class="head" style="margin-top:0">${backBtn()}<div class="grow"><small>${fmtDay(e.date)} · ${hr(e)}</small><h2 style="font-size:25px">${esc(e.title)}</h2></div></div>
    <div class="row" style="flex-wrap:wrap;gap:6px"><span class="chip red">${people(e.people)}</span><span class="chip">${esc(e.venue)}, ${esc(e.zone)}</span>${e.demo ? '<span class="chip demo">DEMO</span>' : ''}</div>
    <div class="banner" style="margin-top:14px"><div class="bi">${ic('alert')}</div><div><b>Zona da evitare</b><p>Circa ${dec(e.radius)} km intorno a ${esc(e.venue)}, da un paio d'ore prima dell'inizio fino a tarda sera: traffico, mezzi pieni, locali presi d'assalto.</p>${e.note ? `<p style="margin-top:6px;font-weight:600">${esc(e.note)}</p>` : ''}</div></div>
    ${quiet.length ? `<div class="sec" style="margin-top:20px"><h3>Se cerchi <i>calma</i>, vai qui</h3></div>${quiet.map(x => placeCard(x.p, `<div class="sticker ok">${ic('check', 'ic')} a ${dec(x.km)} km dal caos</div>`)).join('<div style="height:10px"></div>')}` : ''}
    <div class="btns wrap">${e.link ? `<button class="btn tap" id="elink">${ic('ticket')} ${e.source === 'Ticketmaster' ? 'Biglietti' : 'Dettagli'}</button>` : ''}<button class="btn ghost tap" id="esave">${ic('bell')} Ricordamelo</button><button class="btn ghost tap" id="eprop">${ic('people')} Proponi</button></div>
    ${e.source ? `<p class="muted" style="font-size:12px;margin-top:12px">Fonte: ${esc(e.source)}${e.people ? ' · folla stimata dalla capienza' : ''}</p>` : ''}`);
  bindCommon($('#sheet .box'));
  $('#esave').onclick = () => saveEvent(e);
  $('#eprop').onclick = () => proposePlan({ emoji: (CAT[e.cat] || {}).e || '🎟️', title: e.title.slice(0, 90), date: e.date, time: e.time || (hasHour(e) && Number.isInteger(+e.hour) ? String(e.hour).padStart(2, '0') + ':00' : ''), place: [e.venue, cityName(e)].filter(Boolean).join(', '), spot: e.city || '', lat: e.lat, lng: e.lng });
  const el = $('#elink'); if (el) el.onclick = () => openExternal(e.link);
}

/* ---------- Radar ---------- */
let map = null, mapLayer = null, baseMap = null;
// Sfondo della mappa: OpenFreeMap (dati OpenStreetMap), gratis e senza chiave.
// MapLibre pesa 1 MB: si carica solo quando si apre il Radar. Se manca la rete restano i segnaposto e si riprova alla prossima apertura.
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/';
const script = src => new Promise((ok, ko) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = ko; document.head.append(e); });
async function addBaseMap() {
  if (baseMap) return;
  baseMap = true;
  const off = v => $('#radarmap').classList.toggle('nomap', v);
  try {
    if (!window.maplibregl) await script('lib/maplibre-gl.js');
    if (!L.maplibreGL) await script('lib/leaflet-maplibre-gl.js');
    await new Promise(ok => map.whenReady(ok)); // Leaflet crea lo sfondo solo quando la mappa ha un centro
    const layer = baseMap = L.maplibreGL({ style: MAP_STYLE + (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'liberty') }).addTo(map);
    const gl = layer.getMaplibreMap();
    // Nomi in italiano (Milano, non Milan); se manca l'italiano, il nome del posto
    gl.once('style.load', () => gl.getStyle().layers.forEach(l => {
      if (l.type === 'symbol' && /name/.test(JSON.stringify(l.layout && l.layout['text-field'] || ''))) gl.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:it'], ['get', 'name:latin'], ['get', 'name']]);
    }));
    gl.once('load', () => off(false));
    gl.on('error', () => { if (!gl.getStyle()) off(true); if (baseMap === layer && !gl.getStyle()) { baseMap = null; setTimeout(() => layer.remove()); } });
  } catch (e) { baseMap = null; off(true); console.warn('Mappa non disponibile', e); }
}
const seg = on => `<div class="seg" role="tablist">${[['radar', 'Folla ed eventi'], ['strikes', 'Scioperi']].map(([k, l]) => `<button role="tab" aria-selected="${k === on}" class="${k === on ? 'on' : ''}" data-seg="${k}">${l}</button>`).join('')}</div>`;
const bindSeg = root => $$('[data-seg]', root).forEach(b => b.onclick = () => showTab(b.dataset.seg));
function renderRadar() { keepRows($('#s-radar'), drawRadar); }
function drawRadar() {
  if (state.radar.date < D.today()) state.radar.date = D.today(); // app rimasta aperta dal giorno prima
  const R = state.radar, AR = area(), c = AR.city;
  const days = D.range(D.today(), D.add(D.today(), 13));
  const hotAll = areaHot(days[0], days[days.length - 1]);
  const hot = hotAll.filter(h => h.date === R.date);
  const quiet = areaPlaces().filter(p => p.mood <= 2 && !nearHot(p, R.date, hot)).slice(0, 12)
    .map(p => ({ p, d: hot.length ? Math.min(...hot.map(h => km(p.lat, p.lng, h.lat, h.lng))) : null }))
    .sort((a, b) => (b.d || 0) - (a.d || 0));
  const s = $('#s-radar');
  if (!$('#radarmap', s)) {
    s.innerHTML = `<div id="radarmap"></div><div class="radar-top scrollx" id="rcity"></div>${seg('radar')}<div id="rbody"></div>`;
    map = L.map('radarmap', { zoomControl: false, attributionControl: true });
    mapLayer = L.layerGroup().addTo(map);
  }
  addBaseMap();
  bindSeg(s);
  $('#rcity', s).innerHTML = nearChip('data-rc', AR.near) + (AR.near ? radiusChip() : '') + cityChips('data-rc', AR);
  $$('[data-rc]', s).forEach(b => b.onclick = async () => { if (b.dataset.rc === 'near') { if (await pickNear()) renderRadar(); return; } R.city = b.dataset.rc; store.set('home', R.city); renderRadar(); });
  $$('[data-radius]', s).forEach(b => b.onclick = () => openRadius());
  $('#rbody', s).innerHTML = `
    <div class="days scrollx">${days.map(dd => { const d = D.parse(dd); return `<button class="day tap ${dd === R.date ? 'on' : ''}" data-rd="${dd}"><small>${dd === D.today() ? 'oggi' : GG[d.getDay()]}</small><b>${d.getDate()}</b><span class="hd ${hotAll.some(h => h.date === dd) ? 'y' : ''}"></span></button>`; }).join('')}</div>
    <div class="rwrap">${radarBox(areaRadar(R.date))}</div>
    <div class="legend"><span><i style="background:var(--red)"></i>Zona calda</span><span><i style="background:var(--green)"></i>Rifugio tranquillo</span>${usingDemo() ? '<span class="chip demo" style="margin-left:auto">EVENTI DEMO</span>' : `<span class="chip teal" style="margin-left:auto">EVENTI REALI</span>`}</div>
    <div class="sec"><h3>${hot.length ? `Da <i>evitare</i> · ${fmtDay(R.date)}` : `${fmtDay(R.date)}: tutto <i>calmo</i>`}</h3></div>
    ${hot.length ? `<div class="hscroll">${hot.map(hotCard).join('')}</div>` : `<div class="banner green"><div class="bi">${ic('check')}</div><div><b>Nessun grande evento ${AR.near ? esc(AR.name) : 'a ' + esc(AR.name)}</b><p>Giornata ideale per girare senza calca.</p></div></div>`}
    <div class="sec"><h3>Rifugi <i>tranquilli</i></h3></div>
    ${quiet.map(x => placeCard(x.p, x.d != null && !AR.town ? `<div class="sticker ok">${ic('check', 'ic')} a ${dec(x.d)} km dal caos</div>` : '').replace('data-place=', `data-date="${R.date}" data-place=`)).join('<div style="height:10px"></div>')}`;
  $$('[data-rd]', s).forEach(b => b.onclick = () => { R.date = b.dataset.rd; renderRadar(); });
  bindCommon(s);
  // mappa
  mapLayer.clearLayers();
  const pts = [];
  if (AR.near) {
    L.circle([AR.lat, AR.lng], { radius: state.radius * 1000, color: '#1d7a81', weight: 2, dashArray: '6 6', fill: false, interactive: false }).addTo(mapLayer);
    L.marker([AR.lat, AR.lng], { icon: L.divIcon({ className: '', html: '<div class="me-pin"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }) }).bindPopup('<b>Sei qui</b>').addTo(mapLayer);
  }
  hot.forEach(h => {
    L.circle([h.lat, h.lng], { radius: h.radius * 1000, color: '#d9383a', weight: 1.5, fillColor: '#d9383a', fillOpacity: .18 }).addTo(mapLayer);
    L.marker([h.lat, h.lng], { icon: L.divIcon({ className: '', html: '<div class="hot-pin"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }) })
      .bindPopup(`<b>${esc(h.venue)}</b><br>${esc(h.title)} · ${hr(h)}<br>${people(h.people)}`).addTo(mapLayer);
    pts.push([h.lat, h.lng]);
  });
  quiet.forEach(x => {
    L.marker([x.p.lat, x.p.lng], { icon: L.divIcon({ className: '', html: '<div class="calm-pin"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }) })
      .bindPopup(`<b>${esc(x.p.name)}</b><br>${esc(x.p.zone)} · ${CAT[x.p.cat].l}`).addTo(mapLayer);
    pts.push([x.p.lat, x.p.lng]);
  });
  setTimeout(() => {
    map.invalidateSize();
    if (AR.near) map.fitBounds(L.latLng(AR.lat, AR.lng).toBounds(state.radius * 2000), { padding: [20, 50] });
    else if (pts.length > 1) map.fitBounds(pts, { padding: [40, 60], maxZoom: 14 }); else map.setView([AR.lat, AR.lng], 12);
  }, 60);
}

/* ---------- Scioperi ---------- */
let strikeFilter = 'all', strikeLoading = null;
async function loadStrikes(force) {
  if (state.strikes && !force) return state.strikes;
  if (strikeLoading) return strikeLoading;
  strikeLoading = (async () => {
    const url = 'https://scioperi.mit.gov.it/feed';
    try {
      let xml;
      if (isNative && Plugins.CapacitorHttp) {
        const r = await Plugins.CapacitorHttp.get({ url, responseType: 'text' });
        if (r.status >= 400) throw new Error(r.status);
        xml = r.data;
      } else {
        const r = await fetch(url); if (!r.ok) throw new Error(r.status); xml = await r.text();
      }
      state.strikes = parseStrikes(xml).filter(s => s.end >= D.today());
      state.strikesErr = false;
      store.set('strikes', { at: Date.now(), list: state.strikes });
    } catch (e) {
      const c = store.get('strikes', null);
      if (c && !state.strikes) state.strikes = c.list.filter(s => s.end >= D.today());
      state.strikesErr = true;
    } finally { strikeLoading = null; }
    return state.strikes;
  })();
  return strikeLoading;
}
const SECTORS = [['all', 'Tutti'], ['ferrov', '🚆 Treni'], ['pubblico locale', '🚌 Mezzi locali'], ['aereo', '✈️ Aerei'], ['marittimo', '⛴️ Navi'], ['other', 'Altro']];
function sectorMatch(s, f) {
  if (f === 'all') return true;
  if (f === 'other') return !/ferrov|pubblico locale|aereo|marittimo/i.test(s.sector);
  return new RegExp(f, 'i').test(s.sector);
}
async function renderStrikes() {
  const s = $('#s-strikes');
  const head = `<div class="head">${backBtn()}<div class="grow"><small>Radar Caos</small><h2>Scioperi</h2></div><button class="round tap" id="sref" aria-label="Aggiorna">${ic('refresh')}</button></div>${seg('strikes')}`;
  if (state.strikes == null) { s.innerHTML = head + '<div class="sk"></div><div class="sk"></div><div class="sk"></div>'; await loadStrikes(); }
  const list = (state.strikes || []).filter(x => sectorMatch(x, strikeFilter));
  const d = state.draft;
  const mine = strikesFor(state.strikes || [], d.from, d.to, [resolveStart(d.cityA, state.geo) || city('roma'), d.cityB && city(d.cityB)]);
  let lastM = '';
  keepRows(s, () => { s.innerHTML = head + `
    <div class="card" style="background:var(--ocean);color:#fff;border:0">
      <div class="row"><div class="grow"><small style="opacity:.75;font-weight:700;font-size:11.5px;letter-spacing:1px;text-transform:uppercase">Le tue date</small>
      <div class="disp" style="font-size:20px;margin-top:2px">${d.from === d.to ? fmtDay(d.from) : fmtDay(d.from) + ' → ' + fmtDay(d.to)}</div></div><button class="btn sm coral tap" id="schg">Cambia</button></div>
      <p style="margin:10px 0 0;font-size:14px;opacity:.92">${mine.length ? `⚠ ${plur(mine.length, 'sciopero tocca', 'scioperi toccano')} il tuo viaggio. ${esc(mine[0].tip)}` : '✓ Nessuno sciopero rilevante per i tuoi spostamenti.'}</p>
    </div>
    ${state.strikesErr ? `<div class="banner coral" style="margin-top:12px"><div class="bi">${ic('info')}</div><div><b>Non riesco a raggiungere il MIT</b><p>${state.strikes && state.strikes.length ? 'Ti mostro l\'ultimo elenco salvato.' : 'Controlla la connessione e riprova.'} <a href="#" id="smit">Apri il sito ufficiale</a></p></div></div>` : ''}
    <div class="row scrollx" style="gap:8px;overflow-x:auto;margin:16px -16px 0;padding:0 16px;scrollbar-width:none">${SECTORS.map(([k, l]) => `<button class="opt tap ${strikeFilter === k ? 'on' : ''}" data-sf="${k}" style="flex:none;padding:8px 12px;font-size:13px">${l}</button>`).join('')}</div>
    ${list.length ? list.map(x => {
      const st = D.parse(x.start), m = MESI_L[st.getMonth()] + ' ' + st.getFullYear();
      const mh = m !== lastM ? `<div class="month">${m}</div>` : ''; lastM = m;
      const days = D.diff(x.start, x.end) + 1;
      return mh + `<div class="card strike"><div class="when"><small>${GG[st.getDay()]}</small><b>${st.getDate()}</b><small>${days > 1 ? days + ' gg' : MESI[st.getMonth()]}</small></div>
        <div class="grow"><h4>${esc(sentence(x.sector.toUpperCase()))}</h4><p>${esc(x.category ? sentence(x.category) : x.unions)}</p>
        <div class="row" style="flex-wrap:wrap;gap:5px;margin-top:8px"><span class="chip ${/nazionale/i.test(x.relevance) ? 'red' : ''}">${esc(x.relevance)}</span>${x.region ? `<span class="chip">${esc(x.region)}${x.province && !/tutte/i.test(x.province) ? ' · ' + esc(x.province) : ''}</span>` : ''}${x.mode ? `<span class="chip coral">${esc(sentence(x.mode))}</span>` : ''}</div>
        ${days > 1 ? `<p style="margin-top:6px">Fine: <b>${fmtDay(x.end)}</b></p>` : ''}</div></div>`;
    }).join('') : `<div class="empty"><div class="big">🚆</div><b>Nessuno sciopero in elenco</b>Per questo filtro non c'è nulla in programma.</div>`}
    <p class="muted" style="font-size:12px;text-align:center;margin-top:18px">Fonte: Calendario Scioperi del Ministero delle Infrastrutture e dei Trasporti. Informazioni orientative: verifica sempre con chi gestisce il servizio.</p>`; });
  bindSeg(s); $('[data-back]', s).onclick = goBack;
  $('#sref', s).onclick = async () => { $('#sref', s).style.opacity = .4; await loadStrikes(true); renderStrikes(); toast(state.strikesErr ? 'Connessione non disponibile' : 'Elenco aggiornato ✓'); };
  $('#schg', s).onclick = () => openWizard(2);
  const mit = $('#smit', s); if (mit) mit.onclick = e => { e.preventDefault(); openExternal('https://scioperi.mit.gov.it/scioperi'); };
  $$('[data-sf]', s).forEach(b => b.onclick = () => { strikeFilter = b.dataset.sf; renderStrikes(); });
}

/* ---------- Segnala un evento alla community (issue GitHub, approvata da WEplans) ---------- */
const REPORT_URL = 'https://github.com/wolve666/WEplans/issues/new?template=evento.yml';
function reportEvent(pre = {}) {
  const q = new URLSearchParams();
  if (pre.title) { q.set('titolo', pre.title); q.set('title', 'Evento: ' + pre.title); }
  if (pre.date) q.set('data', pre.date);
  if (pre.hour) q.set('ora', String(pre.hour));
  if (pre.place) q.set('luogo', pre.place);
  if (pre.link) q.set('link', pre.link);
  openExternal(REPORT_URL + (q.toString() ? '&' + q.toString() : ''));
}

/* ---------- Seguiti e "richiami" ---------- */
function matchFollow(e) {
  const hay = `${e.title} ${e.venue} ${e.artist}`.toLowerCase();
  return state.follows.find(f => hay.includes(f.toLowerCase().replace(/^@/, '')));
}
let followAll = false;
function renderFollow() {
  const s = $('#s-follow');
  const g = state.geo;
  const forYou = allEvents().filter(e => e.date >= D.today() && matchFollow(e))
    .map(e => g ? { ...e, km: km(g.lat, g.lng, e.lat, e.lng) } : e)
    .sort((a, b) => ((a.km || 0) > state.radius) - ((b.km || 0) > state.radius) || a.date.localeCompare(b.date));
  const saved = state.saved.filter(e => e.date >= D.today()).sort((a, b) => a.date.localeCompare(b.date));
  s.innerHTML = `<div class="head"><div class="grow"><small>Mai più "a saperlo venivo"</small><h2>Seguiti</h2></div><button class="round tap" id="fadd" aria-label="Aggiungi evento">${ic('plus')}</button></div>
    <div class="card">
      <b class="disp" style="font-size:17px">Chi segui</b>
      <p class="muted" style="margin:4px 0 12px;font-size:13.5px">Artisti, locali o profili Instagram. Quando passano dalle tue parti, te lo diciamo noi.</p>
      <div class="chips" id="flist">${state.follows.map(f => `<button class="opt on tap" data-unf="${esc(f)}" aria-label="Non seguire più ${esc(f)}">${esc(f)} ✕</button>`).join('')}</div>
      <div class="row" style="margin-top:12px"><input class="inp" id="fin" aria-label="Chi vuoi seguire" placeholder="es. Coez, @circolo.locale, Blue Note" enterkeyhint="done"><button class="btn tap" id="fok" aria-label="Segui">${ic('plus')}</button></div>
    </div>
    <div class="sec"><h3>Per <i>te</i></h3>${g ? radiusChip() : `<button class="more" id="fgeo">📍 Usa la mia posizione</button>`}</div>
    ${forYou.length ? forYou.slice(0, followAll ? undefined : 5).map(e => (e.km > state.radius ? '<div style="opacity:.55">' : '<div>') + ticket(e, `<button class="btn sm ghost tap" data-save="${e.id}">${ic('bell')} Ricordamelo</button><button class="btn sm wa tap" data-tell="${e.id}">${ic('share')} Avvisa</button>`, `<span class="chip teal">♡ ${esc(matchFollow(e))}</span>`) + (e.km > state.radius ? `<p class="muted" style="font-size:12px;margin:4px 6px 0">Fuori dal tuo raggio di ${state.radius} km</p>` : '') + '</div>').join('') + (!followAll && forYou.length > 5 ? `<button class="btn ghost wide tap" id="fall" style="margin-top:12px">Mostra tutti (${forYou.length})</button>` : '')
      : `<div class="empty"><div class="big">🎟️</div><b>Ancora niente in vista</b>Aggiungi qualcuno da seguire, o salva un evento visto in giro.</div>`}
    <div class="sec"><h3>I miei <i>eventi</i></h3></div>
    ${saved.length ? saved.map(e => ticket(e, `${e.link ? `<button class="btn sm ghost tap" data-poster="${esc(e.uid)}">${ic('ig')} Locandina</button>` : ''}<button class="btn sm wa tap" data-tells="${esc(e.uid)}">${ic('share')} Avvisa</button><button class="btn sm ghost tap" data-del="${esc(e.uid)}" aria-label="Elimina">${ic('x')}</button>`, countdown(e))).join('')
      : `<div class="card" style="background:var(--coral-l);border:0"><p class="quote" style="font-size:16px">Hai visto una locandina su Instagram? Salvala qui con il <b>+</b>: ti ricordiamo l'evento il giorno prima e la giri al gruppo, anche a chi Instagram non ce l'ha.</p></div>`}
    <div class="card" style="margin-top:22px">
      <div class="row"><div class="grow"><b class="disp" style="font-size:17px">🎪 Conosci una sagra o una festa di paese?</b>
      <p class="muted" style="margin:4px 0 0;font-size:13.5px">Segnalala a tutti: dopo un controllo compare nel Radar Caos di chi è in zona. Vale anche per concerti nei paesi, mostre ed eventi nei parchi.</p></div></div>
      <button class="btn coral wide tap" id="frep" style="margin-top:12px">${ic('plus')} Segnala un evento</button>
    </div>`;
  const add = () => { const v = $('#fin', s).value.trim(); if (!v) return; if (!state.follows.some(f => f.toLowerCase() === v.toLowerCase())) state.follows.push(v); store.set('follows', state.follows); renderFollow(); };
  $('#fok', s).onclick = add;
  $('#fin', s).onkeydown = e => { if (e.key === 'Enter') add(); };
  $$('[data-unf]', s).forEach(b => b.onclick = () => { state.follows = state.follows.filter(f => f !== b.dataset.unf); store.set('follows', state.follows); renderFollow(); });
  $('#fadd', s).onclick = () => addEventSheet();
  const fa = $('#fall', s); if (fa) fa.onclick = () => { followAll = true; renderFollow(); };
  $('#frep', s).onclick = () => reportEvent();
  $$('[data-radius]', s).forEach(b => b.onclick = () => openRadius());
  const fg = $('#fgeo', s); if (fg) fg.onclick = async () => { if (await locate(true)) renderFollow(); };
  $$('[data-save]', s).forEach(b => b.onclick = () => saveEvent(allEvents().find(e => e.id === b.dataset.save)));
  $$('[data-tell]', s).forEach(b => b.onclick = () => tellFriends(allEvents().find(e => e.id === b.dataset.tell)));
  $$('[data-tells]', s).forEach(b => b.onclick = () => tellFriends(state.saved.find(e => e.uid === b.dataset.tells)));
  $$('[data-poster]', s).forEach(b => b.onclick = () => openExternal(state.saved.find(e => e.uid === b.dataset.poster).link));
  $$('[data-del]', s).forEach(b => b.onclick = async () => { const e = state.saved.find(x => x.uid === b.dataset.del); if (!(await confirmDel(`Tolgo «${e.title}»?`, 'Sparisce dai tuoi eventi, insieme al promemoria.'))) return; cancelReminder(e); state.saved = state.saved.filter(x => x !== e); store.set('saved', state.saved); renderFollow(); toast('Evento rimosso'); });
}
function tellFriends(e) {
  if (!e) return;
  const c = city(e.city);
  share(`Ehi! ${fmtDay(e.date)}${hasHour(e) ? ' alle ' + (e.time || e.hour) : ''} c'è «${e.title}»${e.venue ? ' a ' + e.venue : ''}${c ? ', ' + c.name : ''}. Vieni? 🎶${e.link ? '\n' + e.link : ''}\n\n(organizzato con WE/PLAN/S)`, e.title);
}
function addEventSheet() {
  const t = D.today();
  const { box, close } = sheet(`<h2 class="wq">Salva un <i>evento</i></h2><p class="wsub">Incolla il link della locandina o del post Instagram: lo ritrovi qui, con il promemoria.</p>
    <label class="field" for="ae-t">Cosa</label><input class="inp" id="ae-t" placeholder="es. Concerto dei Marlene al Monk">
    <label class="field" for="ae-l">Link locandina / post (facoltativo)</label><input class="inp" id="ae-l" placeholder="https://www.instagram.com/p/…" inputmode="url">
    <div class="two"><div><label class="field" for="ae-d">Giorno</label><input class="inp" type="date" id="ae-d" value="${t}" min="${t}"></div><div><label class="field" for="ae-h">Ora</label><input class="inp" type="time" id="ae-h" value="21:00"></div></div>
    <span class="field">Città</span><div class="chips">${CITIES.map(c => `<button class="opt tap ${c.id === (isNear() ? geoPoint(state.geo).near.id : state.radar.city) ? 'on' : ''}" data-aec="${c.id}">${c.name}</button>`).join('')}</div>
    <button class="toggle tap" id="ae-pub"><div><b>Segnalalo anche a tutti</b><small>Sagre, feste, concerti nei paesi: dopo un controllo entra nel Radar Caos di tutti</small></div><span class="sw"></span></button>
    <div class="wnav"><button class="btn ghost tap" data-back>Annulla</button><button class="btn coral tap" id="ae-ok">${ic('bell')} Salva</button></div>`);
  let pub = false;
  $('#ae-pub', box).onclick = () => { pub = !pub; $('#ae-pub', box).classList.toggle('on', pub); };
  let cid = isNear() ? geoPoint(state.geo).near.id : state.radar.city;
  $$('[data-aec]', box).forEach(b => b.onclick = () => { cid = b.dataset.aec; $$('[data-aec]', box).forEach(x => x.classList.toggle('on', x === b)); });
  $('#ae-ok', box).onclick = () => {
    const title = $('#ae-t', box).value.trim();
    if (!title) { toast('Dagli almeno un nome'); return; }
    let link = $('#ae-l', box).value.trim(); if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
    const date = $('#ae-d', box).value || t, hour = $('#ae-h', box).value || '';
    close();
    saveEvent({ title, link, date, hour, city: cid, venue: '', custom: true });
    if (pub) setTimeout(() => reportEvent({ title, date, hour, link, place: city(cid).name }), 600);
  };
}
async function saveEvent(e) {
  if (!e) return;
  if (state.saved.some(x => x.id && x.id === e.id)) { toast('È già tra i tuoi eventi'); return; }
  const item = { ...e, uid: 'u' + Date.now().toString(36), nid: Math.floor(Math.random() * 2e9) };
  state.saved.push(item); store.set('saved', state.saved);
  const ok = await scheduleReminder(item);
  toast(ok ? (e.date > D.today() ? 'Salvato: ti avvisiamo il giorno prima 🔔' : 'Salvato: è oggi! 🔔') : 'Salvato nei tuoi eventi ✓');
  if (state.tab === 'follow') renderFollow();
  if (state.tab === 'home') renderHome();
}
async function scheduleReminder(e) {
  const N = Plugins.LocalNotifications;
  if (!isNative || !N) return false;
  try {
    let p = await N.checkPermissions();
    if (p.display !== 'granted') p = await N.requestPermissions();
    if (p.display !== 'granted') return false;
    const when = D.parse(D.add(e.date, -1)); when.setHours(18, 0, 0, 0);
    const at = when > new Date() ? when : new Date(Date.now() + 60 * 1000);
    await N.schedule({ notifications: [{ id: e.nid, title: `${e.date === D.today() ? 'Oggi' : 'Domani'}: ${e.title}`, body: [e.venue, hasHour(e) && hr(e), 'aprilo in WE/PLAN/S'].filter(Boolean).join(' · '), schedule: { at, allowWhileIdle: true }, smallIcon: 'ic_stat_weplans', iconColor: '#EF8879' }] });
    return true;
  } catch (err) { return false; }
}
function cancelReminder(e) { const N = Plugins.LocalNotifications; if (isNative && N && e && e.nid) N.cancel({ notifications: [{ id: e.nid }] }).catch(() => {}); }

/* ---------- Premium ---------- */
const TIERS = [
  { id: 'single', e: '🎒', l: 'Singolo', s: '1 persona', p: '2,99' },
  { id: 'couple', e: '💌', l: 'Coppia', s: '2 persone', p: '3,99', best: true },
  { id: 'group', e: '🍻', l: 'Gruppo', s: 'fino a 6 amici', p: '5,99' },
  { id: 'family', e: '🏡', l: 'Famiglia', s: 'fino a 5 persone', p: '6,99' },
];
function openPremium(reason) {
  let sel = state.tier !== 'free' ? state.tier : 'couple';
  const html = () => `<div class="head" style="margin-top:0">${backBtn()}<div class="grow"><small>WE/PLAN/S Premium</small><h2 style="font-size:26px">Il weekend <i class="it">senza limiti</i></h2></div></div>
    ${reason ? `<div class="banner coral"><div class="bi">${ic('info')}</div><div><b>${esc(reason)}</b><p>Si ricaricano il 1° del mese, oppure passa a Premium.</p></div></div><div style="height:16px"></div>` : ''}
    ${TIERS.map(t => `<button class="plan tap ${sel === t.id ? 'on' : ''}" data-tier="${t.id}">${t.best ? '<span class="best">Consigliato</span>' : ''}<div class="pe">${t.e}</div><div><b>${t.l}</b><small>${t.s}</small></div><div class="price">${t.p}€<small>al mese</small></div></button>`).join('')}
    <ul class="perks"><li>Ricerche illimitate (free: ${FREE_SEARCHES} al mese)</li><li>Radar del casino su 30 giorni, con avvisi push</li><li>Avvisi scioperi sulle tue tratte</li><li>Città d'incontro anche per 3+ città di partenza</li></ul>
    <button class="btn coral wide tap" id="tgo" style="margin-top:10px">${ic('crown')} ${state.tier === sel ? 'Piano attivo' : 'Attiva in anteprima'}</button>
    ${state.tier !== 'free' ? `<button class="btn ghost wide tap" id="tfree" style="margin-top:10px">Torna alla versione free</button>` : ''}
    <p class="muted" style="font-size:12px;text-align:center;margin-top:12px">Prezzi indicativi. I pagamenti tramite Google Play arriveranno con la pubblicazione: per ora l'attivazione è gratuita e serve per provare.</p>`;
  const { box, close } = sheet(html());
  const bind = () => {
    $$('[data-back]', box).forEach(b => b.onclick = close);
    $$('[data-tier]', box).forEach(b => b.onclick = () => { sel = b.dataset.tier; box.innerHTML = GRAB + html(); bind(); });
    $('#tgo', box).onclick = () => { state.tier = sel; store.set('tier', sel); close(); toast('Premium attivo (anteprima)'); renderHome(); };
    const tf = $('#tfree', box); if (tf) tf.onclick = () => { state.tier = 'free'; store.set('tier', 'free'); close(); renderHome(); };
  };
  bind();
}

/* ---------- Profilo ---------- */
function openProfile() {
  const t = TIERS.find(x => x.id === state.tier);
  const html = `<div class="head">${backBtn()}<div class="grow"><small>Il tuo spazio</small><h2>Profilo</h2></div></div>
    <div class="prof"><img src="img/icon.webp" alt=""><div class="plogo">${LOGO}</div><div style="margin-top:8px">${verPill('dark')}</div></div>
    <div class="card" style="margin-top:18px;background:var(--ocean);color:#fff;border:0">
      <div class="row"><div class="grow"><small style="opacity:.75;font-weight:700;font-size:11.5px;letter-spacing:1px;text-transform:uppercase">Il tuo piano</small><div class="disp" style="font-size:22px">${t ? 'Premium ' + t.l : 'Free'}</div>
      <small style="opacity:.85">${t ? 'Ricerche illimitate' : `${searchesLeft()} ricerche su ${FREE_SEARCHES} rimaste questo mese`}</small></div><button class="btn sm coral tap" id="ppro">${t ? 'Gestisci' : 'Passa a Premium'}</button></div></div>
    <div class="sec"><h3>Piani <i>salvati</i></h3></div>
    ${state.plans.length ? `<div class="list">${state.plans.map((p, i) => `<button class="tap" data-pl="${i}"><div class="li">${ic('cal')}</div><div class="grow"><b>${esc(city(p.city).name)} · ${fmtDay(p.req.from)}</b><small>${WHO.find(w => w.id === p.req.who).l} · ${MOODS.find(m => m.id === p.req.mood).l}</small></div></button>`).join('')}</div>`
      : `<p class="muted" style="margin:0">Quando salvi un piano lo ritrovi qui.</p>`}
    <div class="sec"><h3>App</h3></div>
    <div class="list">
      <button class="tap" id="pgeo"><div class="li">${ic('pin')}</div><div class="grow"><b>La mia posizione</b><small>${state.geo ? 'Vicino a ' + esc(geoPoint(state.geo).near.name) + ' · tocca per aggiornare' : 'Non ancora rilevata · tocca per attivare'}</small></div></button>
      <button class="tap" id="prad2"><div class="li">${ic('radar')}</div><div class="grow"><b>Raggio di ricerca</b><small>${state.radius} km intorno a te</small></div></button>
      <button class="tap" data-ver><div class="li">${ic('refresh')}</div><div class="grow"><b>Verifica aggiornamenti</b><small>Versione installata ${APP_VERSION}</small></div></button>
      <button class="tap" id="pdl"><div class="li">${ic('dl')}</div><div class="grow"><b>Scarica l'app</b><small>Ultima versione da condividere</small></div></button>
      <button class="tap" id="ponb"><div class="li">${ic('heart')}</div><div class="grow"><b>Rivedi il benvenuto</b><small>WE/PLAN/S in tre schermate</small></div></button>
      <button class="tap" id="pinfo"><div class="li">${ic('info')}</div><div class="grow"><b>Da dove vengono i dati</b><small>Luoghi, eventi, scioperi</small></div></button>
    </div>`;
  const { l, close } = layer('l-profile', html);
  bindCommon(l);
  $('#ppro', l).onclick = () => openPremium();
  $('#pdl', l).onclick = downloadApp;
  $('#ponb', l).onclick = () => onboarding(false);
  $('#pgeo', l).onclick = async () => { if (await locate(true)) { close(); openProfile(); } };
  $('#prad2', l).onclick = () => openRadius(() => { close(); openProfile(); });
  $('#pinfo', l).onclick = () => dialog(`<h3>Da dove vengono i dati</h3><p><b>Luoghi</b>: selezione curata di posti reali in ${CITIES.length} città.</p><p><b>Scioperi</b>: feed ufficiale del Calendario Scioperi del MIT (Italia), aggiornato in tempo reale.</p><p><b>Eventi e folla</b>: calendari ufficiali di Serie A e Super League svizzera, concerti e spettacoli da Ticketmaster, feste ed eventi svizzeri da Eventfrog e le sagre segnalate dalla community (controllate prima di comparire). Si aggiornano da soli ogni mattina${state.eventsAt ? ` (ultimo aggiornamento: ${new Date(state.eventsAt).toLocaleDateString('it-IT')})` : ''}. La folla è stimata dalla capienza del luogo.</p><p><b>Radar Caos</b>: incrocia data e luogo con scioperi ed eventi. È un aiuto, non una garanzia: orari e servizi possono cambiare. Treni e strade svizzere non sono ancora collegati.</p><p><b>I tuoi WE</b> restano su questo telefono finché non inviti qualcuno: da quel momento nomi, idee e voti dello spazio passano dal servizio di WE/PLAN/S, su server nell'Unione Europea.</p><div class="btns"><button class="btn tap" data-back>Ho capito</button></div>`);
  $$('[data-pl]', l).forEach(b => b.onclick = () => { const p = state.plans[+b.dataset.pl]; state.draft = { ...p.req }; if (state.draft.from < D.today()) Object.assign(state.draft, { from: wkFrom, to: wkTo, when: 'wk' }); saveDraft(); close(); openWizard(3); });
}

/* ---------- Versione e aggiornamenti (flusso interno, APK solo in cache privata) ---------- */
const cmpVer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
async function fetchLatest() {
  const url = UPDATE_URL + (UPDATE_URL.includes('?') ? '&' : '?') + 't=' + Date.now();
  if (isNative && Plugins.CapacitorHttp) { // richiesta nativa: niente blocchi CORS
    const r = await Plugins.CapacitorHttp.get({ url, responseType: 'json' });
    if (r.status >= 400) throw new Error(r.status);
    return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  }
  const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json();
}
function refreshVer() {
  $$('.ver[data-ver]').forEach(b => { b.classList.toggle('upd', !!state.update); b.textContent = verText(b.hasAttribute('data-short')); });
}
async function checkUpdate(manual) {
  if (manual) toast('Controllo aggiornamenti…');
  try {
    const j = await fetchLatest();
    state.latest = j;
    state.update = j.version && cmpVer(j.version, APP_VERSION) > 0 ? j : null;
    refreshVer();
    if (state.update) showUpdateDialog(j); else if (manual) toast(`Hai già l'ultima versione (${APP_VERSION}) ✓`);
  } catch (e) { if (manual) toast('Impossibile verificare ora, riprova più tardi'); }
}
function showUpdateDialog(j) {
  const { d, close } = dialog(`<h3>Nuova versione ${esc(j.version)}</h3><p>${esc(j.notes || 'Miglioramenti e novità.')}</p>
    <div id="pg" style="display:none"><div class="prog"><i id="pgb"></i></div><small id="pgt" class="muted">Download…</small></div>
    <div class="btns" id="acts"><button class="btn ghost tap" data-back>Più tardi</button><button class="btn coral tap" id="upd">Aggiorna ora</button></div>`);
  $('#upd', d).onclick = async () => {
    const U = Plugins.ApkUpdater;
    if (!isNative || !U) { openExternal(j.apk); close(); return; }
    $('#acts', d).style.display = 'none'; $('#pg', d).style.display = '';
    const h = await U.addListener('progress', e => { const p = Math.round(e.percent || 0); $('#pgb', d).style.width = p + '%'; $('#pgt', d).textContent = `Download ${p}%`; });
    try { await U.downloadAndInstall({ url: j.apk }); close(); }
    catch (e) { toast(String(e && e.message).includes('permesso') ? 'Serve il permesso per installare app' : 'Download non riuscito, riprova'); $('#acts', d).style.display = ''; $('#pg', d).style.display = 'none'; }
    finally { h.remove(); }
  };
}
async function downloadApp() {
  try { const j = state.latest || await fetchLatest(); state.latest = j; if (j.apk) openExternal(j.apk); }
  catch (e) { openExternal('https://github.com/wolve666/WEplans/releases/latest'); }
}

/* ---------- Eventi reali (data/events.json, aggiornato ogni giorno da GitHub) ---------- */
const EVENTS_URL = 'https://raw.githubusercontent.com/wolve666/WEplans/main/data/events.json';
function applyEvents(j) {
  const t = D.today();
  const list = (j && j.events || []).filter(e => e.date >= t);
  setLiveEvents(list); state.eventsAt = j && j.updated; state.eventsTo = j && j.to;
}
async function loadEvents() {
  try {
    const url = EVENTS_URL + '?t=' + Math.floor(Date.now() / 600000);
    let j;
    if (isNative && Plugins.CapacitorHttp) {
      const r = await Plugins.CapacitorHttp.get({ url, responseType: 'json' });
      if (r.status >= 400) throw new Error(r.status);
      j = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    } else { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); j = await r.json(); }
    if (!j || !Array.isArray(j.events)) throw new Error('formato');
    store.set('events', j); applyEvents(j); rerender(); refreshSharedRadar();
  } catch (e) { /* resta la copia salvata o i DEMO */ }
}
applyEvents(store.get('events', null));

/* ---------- Avvio ---------- */
renderNav();
showTab('home');
setTimeout(() => $('#splash').classList.add('hide'), 1300);
setTimeout(() => checkUpdate(false), 2500);
if (isNative && Plugins.ApkUpdater && Plugins.ApkUpdater.cleanup) Plugins.ApkUpdater.cleanup().catch(() => {});
if (state.geo && Date.now() - state.geo.at > 30 * 60 * 1000) locate(false).then(g => g && rerender());
loadEvents();
loadStrikes().then(() => { rerender(); if (state.tab === 'strikes') renderStrikes(); refreshSharedRadar(); });
weBoot();
if (!store.get('onb', 0)) onboarding(true);
