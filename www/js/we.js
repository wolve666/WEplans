// WE/PLAN/S: "Il tuo WE" (spazi condivisi), Plan Swipe, Flash Poll e inviti.
// Tutto vive sul telefono; uno spazio va online (WE_API) solo quando inviti qualcuno.
const WE = { list: [], sel: null, voter: null, timer: null, busy: {}, drag: false };
const uid22 = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const midNew = () => 'm' + uid22().slice(0, 11);
const weSave = () => store.set('we', WE.list);
const curSpace = () => WE.list.find(s => s.id === WE.sel) || WE.list[0] || null;
const memberName = (s, id) => (s.members.find(m => m.id === id) || {}).name || 'Qualcuno';
const KIND = { couple: { e: '💞', l: 'Coppia', def: 'Noi due' }, group: { e: '🎉', l: 'Gruppo', def: 'Il gruppo' } };

function weLoad() {
  WE.list = store.get('we', []); WE.sel = store.get('weSel', null);
  WE.list.forEach(s => { s.queue = s.queue || []; s.done = s.done || {}; settle(s); });
}

/* ---------- Dati: operazioni locali, poi in coda verso il servizio ---------- */
function applyOp(s, o) {
  if (o.t === 'space') s.name = o.name;
  if (o.t === 'member') { const m = s.members.find(x => x.id === o.id); m ? m.name = o.name : s.members.push({ id: o.id, name: o.name }); }
  if (o.t === 'unmember') { s.members = s.members.filter(m => m.id !== o.id); s.here = s.here.filter(x => x !== o.id); s.items.forEach(i => { delete i.votes[o.id]; if (i.picks) delete i.picks[o.id]; }); }
  if (o.t === 'item') { const i = s.items.find(x => x.id === o.id); i ? Object.assign(i, o.data) : s.items.unshift({ id: o.id, type: o.type, by: o.by, at: o.at, ends: o.ends || null, votes: {}, picks: {}, ...o.data }); }
  if (o.t === 'vote') { const i = s.items.find(x => x.id === o.item); if (i && i.dates) i.picks[o.member] = o.picks; else if (i) i.votes[o.member] = o.val; }
  if (o.t === 'del') s.items = s.items.filter(x => x.id !== o.id);
}
function weDo(s, ...ops) {
  ops.forEach(o => applyOp(s, o));
  if (s.online) { s.queue.push(...ops); weFlush(s); }
  checkMatches(s, true); weSave();
}
async function api(method, path, body) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(WE_API + path, { method, signal: ctl.signal, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || 'errore'); e.status = r.status; throw e; }
    return j;
  } finally { clearTimeout(t); }
}
function takeState(s, j) {
  s.skew = (j.now || Date.now()) - Date.now();
  s.name = j.name; s.kind = j.kind; s.members = j.members; s.items = j.items;
  s.queue.forEach(o => applyOp(s, o));
  s.here = s.here.filter(id => s.members.some(m => m.id === id));
  checkMatches(s, false); weSave();
}
/** Manda la coda e scarica lo stato aggiornato. Se manca la rete la coda resta e si riprova al giro dopo. */
async function weFlush(s) {
  if (!s.online || !WE_API || WE.busy[s.id]) return;
  WE.busy[s.id] = true;
  const n = Math.min(s.queue.length, 50);
  try {
    const j = await api(n ? 'POST' : 'GET', '/api/s/' + s.id, n ? { ops: s.queue.slice(0, n) } : null);
    if (!WE.list.includes(s)) return;
    s.queue.splice(0, n); takeState(s, j); s.off = false;
    if (!s.here.length) { WE.list = WE.list.filter(x => x !== s); WE.sel = null; weSave(); toast(`Non fai più parte di «${s.name}»`); }
  } catch (e) {
    if (e.status === 404) { s.online = false; s.queue = []; toast(`«${s.name}» è stato chiuso: resta la tua copia`); }
    else if (e.status >= 400 && e.status < 500 && e.status !== 429) { // operazione rifiutata: si riparte dallo stato vero
      s.queue.splice(0, n); toast(e.message === 'spazio al completo' ? 'Lo spazio è al completo' : 'Una modifica non è stata accettata');
      try { takeState(s, await api('GET', '/api/s/' + s.id)); } catch (x) {}
    } else s.off = true;
    weSave();
  } finally { WE.busy[s.id] = false; }
  if (s.queue.length && !s.off && s.online) return weFlush(s);
  weRefresh();
}
const weSyncAll = () => WE.list.forEach(s => { settle(s); if (s.online) weFlush(s); });
function weRefresh() { if (WE.drag) return; if (state.tab === 'we') renderWe(); if (state.tab === 'home') renderHome(); }

/* ---------- Regole: Match e sondaggi ----------
   Voti di un Plan: 1 sì, 0 no, 2 forse. Un Plan con più date ha `dates` e `picks` (per ogni persona una cifra per data, "-" se non ha risposto);
   date, time e votes sono sempre quelli della data in testa, così il resto dell'app lavora su una data sola. */
const VOTES = [[0, 'No', 'n'], [2, 'Forse', 'f'], [1, 'Sì', 'y']];
/** La data in testa: la prima che va bene a tutti, altrimenti senza "no", con più sì, più forse, la più vicina. Stessa regola in server/worker.js. */
function leadDate(p, members) {
  const c = p.dates.map((d, i) => {
    const n = k => members.filter(m => (p.picks[m.id] || '')[i] === k).length;
    return { i, all: members.length > 1 && n('1') === members.length, k: [d.date < D.today() ? 1 : 0, n('0') ? 1 : 0, -n('1'), n('0'), -n('2'), i] };
  });
  return (c.find(x => x.all) || c.sort((a, b) => a.k.map((v, j) => v - b.k[j]).find(Boolean) || 0)[0]).i;
}
function settle(s) {
  for (const p of s.items) {
    if (!p.dates) continue;
    p.picks = p.picks || {};
    const i = leadDate(p, s.members), { date, time } = p.dates[i];
    Object.assign(p, { date, time, votes: {} });
    for (const [m, x] of Object.entries(p.picks)) if (x[i] !== '-') p.votes[m] = +x[i];
  }
}
/** Manca il voto di questa persona? Con più date, basta una data futura senza risposta. */
const needsVote = (p, id) => p.dates ? p.dates.some((d, i) => d.date >= D.today() && !/[012]/.test((p.picks[id] || '')[i] || '')) : p.votes[id] === undefined;
const voteOp = (p, member, v) => p.dates ? { t: 'vote', item: p.id, member, picks: v } : { t: 'vote', item: p.id, member, val: v };
const weNow = s => Date.now() + (s.skew || 0);
const isPast = p => p.date && p.date < D.today();
const allYes = (s, p) => s.members.length > 1 && s.members.every(m => p.votes[m.id] === 1);
function planStatus(s, p) {
  if (Object.values(p.votes).some(v => v === 0)) return 'out';
  // chi entra dopo e non ha ancora votato non scioglie il Match; un "forse" sì
  return allYes(s, p) || (s.done[p.id] && s.members.every(m => [1, undefined].includes(p.votes[m.id]))) ? 'match' : 'open';
}
const deck = (s, voter) => s.items.filter(p => p.type === 'plan' && !isPast(p) && needsVote(p, voter) && planStatus(s, p) !== 'match').reverse();
const pollOpen = (s, p) => p.ends > weNow(s) && !(s.members.length > 1 && s.members.every(m => p.votes[m.id] !== undefined));
/** Vince la maggioranza; a parità, l'opzione scritta prima. */
function pollResult(p) {
  const n = p.options.map((_, i) => Object.values(p.votes).filter(v => v === i).length), tot = n.reduce((a, b) => a + b, 0);
  return { n, tot, win: tot ? n.indexOf(Math.max(...n)) : -1 };
}
const whenKey = p => p.date + ' ' + (p.time || '');
function checkMatches(s, mine) {
  settle(s);
  for (const p of s.items) {
    if (p.type !== 'plan') continue;
    const was = s.done[p.id];
    if (was && planStatus(s, p) !== 'match') { delete s.done[p.id]; dropPlanEvent(p.id); }
    if (p.dates && was && s.done[p.id] && allYes(s, p) && was !== whenKey(p)) { // il Match resta ma su un'altra data
      s.done[p.id] = whenKey(p); dropPlanEvent(p.id); if (!isPast(p)) { savePlanEvent(s, p); toast(`Nuova data per ${p.title}: ${fmtDay(p.date)}`); }
    }
    if (s.done[p.id] || !allYes(s, p) || Object.values(p.votes).includes(0)) continue;
    s.done[p.id] = p.dates ? whenKey(p) : true;
    if (isPast(p)) continue;
    if (p.date) savePlanEvent(s, p);
    setTimeout(() => mine ? showMatch(s, p) : toast(`È un Match! ${p.emoji || ''} ${p.title}`), mine ? 260 : 0);
  }
  for (const id of Object.keys(s.done)) if (!s.items.some(p => p.id === id)) { delete s.done[id]; dropPlanEvent(id); }
}
// Il Match va dritto nell'agenda dell'app, con il promemoria del giorno prima
function savePlanEvent(s, p) {
  const id = 'we-' + p.id; if (state.saved.some(e => e.id === id)) return;
  const e = { id, title: p.title, date: p.date, hour: p.time || '', venue: p.place || '', city: null, cityName: s.name, uid: 'u' + id, nid: Math.floor(Math.random() * 2e9), we: true };
  state.saved.push(e); store.set('saved', state.saved); scheduleReminder(e);
}
function dropPlanEvent(pid) {
  const e = state.saved.find(x => x.id === 'we-' + pid); if (!e) return;
  cancelReminder(e); state.saved = state.saved.filter(x => x !== e); store.set('saved', state.saved);
}
async function remindPoll(s, p) {
  const N = Plugins.LocalNotifications; if (!isNative || !N) return;
  try {
    let q = await N.checkPermissions(); if (q.display !== 'granted') q = await N.requestPermissions(); if (q.display !== 'granted') return;
    await N.schedule({ notifications: [{ id: Math.floor(Math.random() * 2e9), title: `Flash Poll chiuso: ${p.title}`, body: `Guarda chi ha vinto in «${s.name}»`, schedule: { at: new Date(p.ends - (s.skew || 0)), allowWhileIdle: true }, smallIcon: 'ic_stat_weplans', iconColor: '#EF8879' }] });
  } catch (e) {}
}

/* ---------- Radar Caos sui Plan ---------- */
function planWhere(p) {
  const t = p.spot && spot(p.spot);
  if (Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat != null) return { lat: p.lat, lng: p.lng, region: t && t.region, country: t && t.country };
  return t || null;
}
const planRadar = p => chaos(planWhere(p), p.date, state.strikes, state.eventsTo);
const dateRadar = (p, d) => planRadar({ ...p, date: d.date });
const radarBox = (r, tag = 'div', attr = '') => `<${tag} class="radar lv-${r.level}" ${attr}><span class="lamp"></span><span><b>Radar Caos: ${LEVELS[r.level].l}</b><small>${esc(r.text)}</small></span></${tag}>`;
const radarChip = r => `<span class="chip lv lv-${r.level}"><span class="lamp"></span>${LEVELS[r.level].l}</span>`;
/** Quando arrivano scioperi o eventi nuovi, aggiorna il semaforo che vede chi apre il link. */
function refreshSharedRadar() {
  WE.list.filter(s => s.online).forEach(s => s.items.filter(p => p.type === 'plan' && s.here.includes(p.by) && !isPast(p)).forEach(p => {
    const old = (a, r) => !a || a.level !== r.level || a.text !== r.text;
    if (p.dates ? p.dates.some(d => old(d.radar, dateRadar(p, d))) : old(p.radar, planRadar(p))) weDo(s, planOp(s, p));
  }));
}
const planData = (p, r) => ({ title: p.title, note: p.note || '', emoji: p.emoji || '', date: p.date || '', time: p.time || '', place: p.place || '', spot: p.spot || '', lat: p.lat ?? null, lng: p.lng ?? null, radar: { level: r.level, text: r.text }, ...(p.dates ? { dates: p.dates.map(({ date, time }) => { const x = dateRadar(p, { date }); return { date, time: time || '', radar: { level: x.level, text: x.text } }; }) } : {}) });
const planOp = (s, p, r = planRadar(p)) => ({ t: 'item', id: p.id, type: 'plan', by: p.by, at: p.at, data: planData(p, r) });

/* ---------- Schermata "Il tuo WE" ---------- */
const TINT = ['#85ced1', '#ef8879', '#f0b429', '#8fbf9f', '#b9a3e3', '#8db4e8'];
const avatar = (s, m, extra = '') => `<span class="av ${extra}" style="background:${TINT[Math.max(0, s.members.findIndex(x => x.id === m.id)) % TINT.length]}" title="${esc(m.name)}">${esc([...m.name][0].toUpperCase())}</span>`;
const whenTxt = p => [p.date && fmtDay(p.date), p.time && 'ore ' + p.time].filter(Boolean).join(', ');
const planLine = (p, st = 'match') => [p.dates && st !== 'match' ? (st === 'out' ? `${p.dates.length} date` : `${whenTxt(p)} o altre date`) : whenTxt(p) || 'Data da decidere', p.place].filter(Boolean).join(' · ');
const left = ms => { if (ms <= 0) return 'scaduto'; const m = Math.floor(ms / 60000), h = Math.floor(m / 60), z = x => String(x).padStart(2, '0'); return h >= 24 ? `${Math.floor(h / 24)}g ${h % 24}h` : h ? `${h}h ${z(m % 60)}m` : `${z(m)}:${z(Math.floor(ms / 1000) % 60)}`; };

function renderWe() { keepRows($('#s-we'), drawWe); }
function drawWe() {
  const el = $('#s-we'), s = curSpace();
  if (!s) {
    el.innerHTML = `<div class="head"><div class="grow"><small>Spazi condivisi</small><h2>Il tuo WE</h2></div></div>
      <p class="lead">Il vostro spazio, zero confusione. Proponete idee, decidete con uno swipe e il Radar Caos controlla la data.</p>
      <div class="grid2 kinds">${Object.entries(KIND).map(([k, v]) => `<button class="who tap" data-new="${k}"><span class="e">${v.e}</span><b>${v.l}</b><small>${k === 'couple' ? 'Voi due, vicini o lontani' : 'Amici, calcetto, viaggi'}</small></button>`).join('')}</div>
      ${WE_API ? `<button class="btn ghost wide tap" id="wjoin" style="margin-top:12px">${ic('link')} Ho ricevuto un invito</button>` : ''}`;
    $$('[data-new]', el).forEach(b => b.onclick = () => newSpace(b.dataset.new));
    const j = $('#wjoin', el); if (j) j.onclick = askJoin;
    return;
  }
  if (!s.here.includes(WE.voter)) WE.voter = s.here.find(id => deck(s, id).length) || s.me;
  const v = WE.voter, cards = deck(s, v), plans = s.items.filter(p => p.type === 'plan');
  const match = plans.filter(p => planStatus(s, p) === 'match' && !isPast(p)).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  const open = plans.filter(p => planStatus(s, p) === 'open' && !isPast(p) && !needsVote(p, v));
  const out = plans.filter(p => isPast(p) || planStatus(s, p) === 'out');
  const polls = s.items.filter(p => p.type === 'poll' && (pollOpen(s, p) || weNow(s) - p.ends < 3 * 86400000));
  const alone = s.members.length < 2;
  el.innerHTML = `
    <div class="head"><div class="grow"><small>Il tuo WE</small><h2>${KIND[s.kind].e} ${esc(s.name)}</h2></div><button class="round tap" id="wset" aria-label="Impostazioni dello spazio">${ic('gear')}</button></div>
    <div class="row scrollx weswitch">${WE.list.length > 1 ? WE.list.map(x => `<button class="opt tap ${x === s ? 'on' : ''}" data-sp="${x.id}">${KIND[x.kind].e} ${esc(x.name)}</button>`).join('') : ''}<button class="opt tap" id="wnew">${ic('plus')} Nuovo WE</button></div>
    <div class="card members"><div class="avs">${s.members.map(m => avatar(s, m)).join('')}</div><div class="grow"><b>${esc(s.members.map(m => m.name).join(', '))}</b><small>${s.online ? (s.off ? 'Senza rete: invio appena torna' : 'Condiviso, si aggiorna da solo') : 'Solo su questo telefono'}</small></div>
      <button class="btn sm coral tap" id="winv">${ic('share')} Invita</button></div>
    ${alone ? `<div class="banner teal" style="margin-top:12px"><div class="bi">${ic('people')}</div><div><b>Il Match scatta in due</b><p>${WE_API ? 'Invita chi vuoi, oppure aggiungi un nome e votate passandovi il telefono.' : 'Aggiungi un nome e votate passandovi il telefono.'} <a href="#" id="wadd">Aggiungi un nome</a></p></div></div>` : ''}
    <div class="sec"><h3>Plan <i>Swipe</i></h3>${cards.length ? `<span class="muted cnt">${plur(cards.length, 'idea', 'idee')} da votare</span>` : ''}</div>
    ${s.here.length > 1 ? `<div class="row voters scrollx"><small>Vota:</small>${s.here.map(id => `<button class="opt tap ${id === v ? 'on' : ''}" data-voter="${id}">${esc(memberName(s, id))}${deck(s, id).length ? ` · ${deck(s, id).length}` : ''}</button>`).join('')}</div>` : ''}
    ${cards.length ? `<div class="deck ${cards[0].dates ? 'multi' : ''}" id="deck">${cards.slice(0, 3).map((p, i) => swipeCard(s, p, i, v)).reverse().join('')}</div>
      ${cards[0].dates ? `<div class="swbtns dates"><button class="sw-no tap" data-sw="0">${ic('x')}<span>Nessuna</span></button><button class="sw-yes tap" id="swsend">${ic('check')}<span>Invia il voto</span></button></div>`
        : `<div class="swbtns"><button class="sw-no tap" data-sw="0">${ic('x')}<span>No</span></button><button class="sw-may tap" data-sw="2"><b aria-hidden="true">?</b><span>Forse</span></button><button class="sw-yes tap" data-sw="1">${ic('heart')}<span>Ci sto</span></button></div>`}`
      : `<div class="empty small"><b>${plans.length ? 'Hai votato tutto' : 'Ancora nessuna idea'}</b>${plans.length ? 'Lancia un altro Plan quando vuoi.' : 'Lancia il primo Plan: una cena, una gita, una serata.'}<br><button class="btn coral tap" id="wlaunch">${ic('plus')} Lancia un Plan</button></div>`}
    ${polls.length ? `<div class="sec"><h3>Flash <i>Poll</i></h3></div>${polls.map(p => pollCard(s, p, v)).join('')}` : ''}
    ${match.length ? `<div class="sec"><h3>È un <i>Match!</i></h3></div>${match.map(p => planCard(s, p, 'match')).join('')}` : ''}
    ${open.length ? `<div class="sec"><h3>In <i>attesa</i></h3></div>${open.map(p => planCard(s, p, 'open')).join('')}` : ''}
    ${out.length ? `<details class="old"><summary>Passati e scartati (${out.length})</summary>${out.map(p => planCard(s, p, 'out')).join('')}</details>` : ''}`;
  const on = (sel, fn) => { const b = $(sel, el); if (b) b.onclick = e => { e.preventDefault(); fn(); }; };
  $$('[data-sp]', el).forEach(b => b.onclick = () => { WE.sel = b.dataset.sp; WE.voter = null; store.set('weSel', WE.sel); renderWe(); weFlush(curSpace()); });
  $$('[data-voter]', el).forEach(b => b.onclick = () => { WE.voter = b.dataset.voter; renderWe(); });
  on('#wnew', () => pickKind()); on('#wset', () => spaceSettings(s)); on('#winv', () => invite(s)); on('#wadd', () => addMember(s)); on('#wlaunch', () => proposePlan());
  $$('[data-plan]', el).forEach(b => b.onclick = () => openWePlan(s, s.items.find(p => p.id === b.dataset.plan)));
  $$('[data-opt]', el).forEach(b => b.onclick = () => { weDo(s, { t: 'vote', item: b.dataset.poll, member: v, val: +b.dataset.opt }); renderWe(); });
  $$('[data-pshare]', el).forEach(b => b.onclick = () => shareItem(s, s.items.find(p => p.id === b.dataset.pshare)));
  $$('[data-pplan]', el).forEach(b => b.onclick = () => { const p = s.items.find(x => x.id === b.dataset.pplan); proposePlan({ title: p.options[pollResult(p).win], note: p.title }, s); });
  $$('[data-pdel]', el).forEach(b => b.onclick = async () => { if (!(await confirmDel('Elimino il sondaggio?', delText(s)))) return; weDo(s, { t: 'del', id: b.dataset.pdel }); renderWe(); toast('Sondaggio eliminato'); });
  if (cards.length) bindDeck(s, cards[0], v);
}
const delText = s => s.online ? 'Sparisce per tutti, voti compresi. Non si può annullare.' : 'Sparisce da questo telefono, voti compresi. Non si può annullare.';
/** Tre tasti No, Forse, Sì per una data. */
const voteTri = (i, v, label) => `<span class="tri" role="group" aria-label="${esc(label)}">${VOTES.map(([x, t, c]) => `<button class="${c} ${v === String(x) ? 'on' : ''}" data-di="${i}" data-dv="${x}" aria-pressed="${v === String(x)}">${t}</button>`).join('')}</span>`;
const dateRow = (p, d, i, v, extra = '') => { const r = dateRadar(p, d), old = d.date < D.today(); return `<div class="dt"><span class="grow"><b>${fmtDay(d.date)}</b>${d.time ? `<small>ore ${esc(d.time)}</small>` : ''}<small class="lv-${r.level}">${old ? 'Passata' : `<span class="lamp"></span>${LEVELS[r.level].l}`}</small></span>${old ? '' : voteTri(i, v, fmtDay(d.date))}${extra}</div>`; };
/** Le risposte non ancora inviate: restano anche se la schermata si ridisegna mentre si sceglie. */
function draftOf(p, voter) {
  const k = p.id + voter;
  if (!WE.draft || WE.draft.k !== k) WE.draft = { k, a: [...(p.picks[voter] || '-'.repeat(p.dates.length))] };
  return WE.draft.a;
}
function swipeCard(s, p, i, voter) {
  const multi = p.dates && i === 0;
  return `<article class="sc ${multi ? 'multi' : ''}" data-i="${i}" style="--i:${i}" ${i ? 'aria-hidden="true" inert' : ''}><span class="stamp yes">${multi ? 'Tutte sì' : 'Ci sto'}</span><span class="stamp no">${multi ? 'Nessuna' : 'No'}</span><span class="stamp may">Forse</span>
    <div class="art"><span>${esc(p.emoji || '✨')}</span></div><div class="in2"><h4>${esc(p.title)}</h4><p>${esc(multi ? [plur(p.dates.length, 'data', 'date') + ' da votare', p.place].filter(Boolean).join(' · ') : planLine(p, 'open'))}</p>${p.note ? `<p class="note">${esc(p.note)}</p>` : ''}${multi ? `<div class="dts">${p.dates.map((d, j) => dateRow(p, d, j, draftOf(p, voter)[j])).join('')}</div>` : radarBox(planRadar(p))}<small class="by">Proposto da ${esc(memberName(s, p.by))}</small></div></article>`;
}
/** I tasti No, Forse, Sì cambiano senza ridisegnare la schermata. */
function bindTri(root, fn) {
  $$('[data-dv]', root).forEach(b => b.onclick = () => { $$('[data-dv]', b.parentNode).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); fn(+b.dataset.di, b.dataset.dv); });
}
function bindDeck(s, p, voter) {
  const c = $('#deck .sc[data-i="0"]'); let x0 = null, dx = 0;
  const go = val => {
    if (c.dataset.gone) return; c.dataset.gone = 1; WE.drag = true;
    const side = val === 1 ? 1 : val === 0 ? -1 : 0;
    c.style.transition = 'transform .32s ease-in,opacity .32s'; c.style.transform = side ? `translateX(${side * 130}%) rotate(${side * 16}deg)` : 'translateY(-60%) scale(.9)'; c.style.opacity = 0;
    const v = !p.dates ? val : typeof val === 'string' ? val : p.dates.map((d, i) => d.date < D.today() ? (p.picks[voter] || '')[i] || '-' : val).join('');
    setTimeout(() => { WE.drag = false; WE.draft = null; weDo(s, voteOp(p, voter, v)); renderWe(); }, 260);
  };
  $$('[data-sw]').forEach(b => b.onclick = () => { c.classList.add({ 0: 'l', 1: 'r', 2: 'm' }[b.dataset.sw]); go(+b.dataset.sw); });
  const send = $('#swsend');
  if (send) {
    const a = draftOf(p, voter), ready = () => send.setAttribute('aria-disabled', p.dates.some((d, i) => d.date >= D.today() && a[i] === '-')); ready();
    bindTri(c, (i, v) => { a[i] = v; ready(); });
    send.onclick = () => { if (send.getAttribute('aria-disabled') === 'true') { toast('Rispondi per ogni data'); return; } go(a.join('')); };
  }
  c.onpointerdown = e => { if (e.target.closest('button')) return; x0 = e.clientX; dx = 0; WE.drag = true; c.setPointerCapture(e.pointerId); c.style.transition = 'none'; };
  c.onpointermove = e => { if (x0 == null) return; dx = e.clientX - x0; c.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`; c.classList.toggle('r', dx > 40); c.classList.toggle('l', dx < -40); };
  const end = ok => { if (x0 == null) return; x0 = null; WE.drag = false; if (ok && Math.abs(dx) > 95) return go(dx > 0 ? 1 : 0); c.style.transition = ''; c.style.transform = ''; c.classList.remove('r', 'l'); };
  c.onpointerup = () => end(true); c.onpointercancel = () => end(false);
}
/** Perché un Plan è ancora in attesa: chi deve votare, poi chi è in forse. */
function waitTxt(s, p) {
  if (s.members.length < 2) return 'Manca chi vota con te';
  const w = s.members.filter(m => needsVote(p, m.id)), f = s.members.filter(m => p.votes[m.id] === 2);
  if (w.length) return w.length === 1 ? `Manca il voto di ${w[0].name}` : `Mancano ${w.length} voti`;
  return f.length === 1 ? `${f[0].name} è in forse` : f.length ? `${f.length} persone in forse` : 'In attesa';
}
const voteCls = v => ({ 1: 'y', 0: 'n', 2: 'm' }[v] || 'w');
function planCard(s, p, st) {
  const r = planRadar(p);
  return `<button class="wp tap ${st}" data-plan="${p.id}"><span class="e">${esc(p.emoji || '✨')}</span><span class="grow"><b>${esc(p.title)}</b><small>${esc(planLine(p, st))}</small>${st === 'open' ? `<small>${esc(waitTxt(s, p))}</small>` : ''}
    <span class="meta">${isPast(p) ? '' : radarChip(r)}<span class="avs">${s.members.map(m => avatar(s, m, voteCls(p.votes[m.id]))).join('')}</span></span></span></button>`;
}
function pollCard(s, p, v) {
  const op = pollOpen(s, p), r = pollResult(p), mine = p.votes[v];
  return `<div class="card poll"><div class="row"><b class="grow">${esc(p.title)}</b><span class="timer ${op ? '' : 'off'}" ${op ? `data-ends="${p.ends - (s.skew || 0)}"` : ''}>${op ? left(p.ends - weNow(s)) : 'chiuso'}</span></div>
    ${p.options.map((o, i) => `<button class="po ${mine === i ? 'on' : ''} ${!op && r.win === i ? 'win' : ''}" data-poll="${p.id}" data-opt="${i}" ${op ? '' : 'disabled'}><i style="width:${r.tot ? r.n[i] / r.tot * 100 : 0}%"></i><span>${!op && r.win === i ? '🏆 ' : ''}${esc(o)}</span><span>${r.n[i]}</span></button>`).join('')}
    <div class="row pf"><small class="grow">${op ? `${plur(r.tot, 'voto', 'voti')} su ${s.members.length}. Alla scadenza vince la maggioranza.` : r.tot ? 'Ha vinto la maggioranza.' : 'Nessuno ha votato in tempo.'}</small>
    ${op ? `<button class="btn sm ghost tap" data-pshare="${p.id}">${ic('share')} Fai votare</button>` : r.tot ? `<button class="btn sm coral tap" data-pplan="${p.id}">Fanne un Plan</button>` : ''}<button class="btn sm ghost tap" data-pdel="${p.id}" aria-label="Elimina sondaggio">${ic('x')}</button></div></div>`;
}
setInterval(() => { if (document.hidden || state.tab !== 'we') return; let end = false; $$('[data-ends]').forEach(t => { const ms = t.dataset.ends - Date.now(); t.textContent = left(ms); if (ms <= 0) end = true; }); if (end && !WE.drag) renderWe(); }, 1000);

/* ---------- Dettaglio di un Plan ---------- */
function gcalUrl(p) {
  const d = p.date.replace(/-/g, ''); let dates;
  if (p.time) { const a = new Date(`${p.date}T${p.time}:00`), b = new Date(+a + 2 * 3600000), f = x => D.iso(x).replace(/-/g, '') + 'T' + String(x.getHours()).padStart(2, '0') + String(x.getMinutes()).padStart(2, '0') + '00'; dates = f(a) + '/' + f(b); }
  else dates = d + '/' + D.add(p.date, 1).replace(/-/g, '');
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&' + new URLSearchParams({ text: p.title, dates, location: p.place || '', details: p.note || '' });
}
/** Chi ha risposto cosa per una data, in parole. */
const whoTxt = (s, p, i) => [['1', 'Sì'], ['2', 'Forse'], ['0', 'No'], ['-', 'Da votare']].map(([k, l]) => { const n = s.members.filter(m => ((p.picks[m.id] || '')[i] || '-') === k).map(m => m.name); return n.length ? `<span><b>${l}:</b> ${esc(n.join(', '))}</span>` : ''; }).join('');
function openWePlan(s, p) {
  if (!p) return;
  const r = planRadar(p), st = planStatus(s, p), w = planWhere(p), v = WE.voter && s.here.includes(WE.voter) ? WE.voter : s.me, canVote = !isPast(p) && s.here.includes(v);
  const chip = x => [['', 'Deve votare'], ['green', 'Ci sta'], ['red', 'No'], ['amber', 'Forse']][x === undefined ? 0 : x === 1 ? 1 : x === 0 ? 2 : 3];
  const single = () => `<div class="list" style="margin-top:14px">${s.members.map(m => { const [c, l] = chip(p.votes[m.id]); return `<div>${avatar(s, m)}<b class="grow">${esc(m.name)}</b><span class="chip ${c}">${l}</span></div>`; }).join('')}</div>
    ${canVote ? `<div class="dt mine"><span class="grow"><b>Il tuo voto</b><small>${esc(memberName(s, v))}</small></span>${voteTri(0, String(p.votes[v] ?? ''), 'Il tuo voto')}</div>` : ''}`;
  const multi = () => `<span class="field">Le date${canVote ? ` · vota ${esc(memberName(s, v))}` : ''}</span><div class="card dts all">${p.dates.map((d, i) => dateRow(p, d, i, canVote ? (p.picks[v] || '')[i] : '', `<div class="wt">${whoTxt(s, p, i)}</div>`)).join('')}</div>`;
  const { box, close } = sheet(`<div class="head" style="margin-top:0">${backBtn()}<div class="grow"><small>${st === 'match' ? 'È un Match!' : st === 'out' ? 'Non è passato' : 'In attesa'}</small><h2 style="font-size:24px">${esc(p.emoji || '')} ${esc(p.title)}</h2></div></div>
    <p class="muted" style="margin:0 0 12px">${esc(planLine(p, st))}</p>${p.note ? `<p style="margin:0 0 12px;white-space:pre-line">${esc(p.note)}</p>` : ''}
    ${isPast(p) || (p.dates && st !== 'match') ? '' : radarBox(r)}
    ${p.dates ? multi() : single()}
    <div class="btns wrap">${isPast(p) ? '' : `<button class="btn coral tap" id="wpsh">${ic('share')} Manda il link</button>`}${st === 'out' || isPast(p) ? `<button class="btn ghost tap" id="wpnew">${ic('cal')} Proponi altre date</button>` : ''}${p.date && !isPast(p) && (!p.dates || st === 'match') ? `<button class="btn ghost tap" id="wpcal">${ic('cal')} Calendario</button>` : ''}${w ? `<button class="btn ghost tap" id="wpmap">${ic('map')} Mappa</button>` : ''}<button class="btn ghost tap" id="wpdel">${ic('x')} Elimina</button></div>`);
  const on = (id, fn) => { const b = $(id, box); if (b) b.onclick = fn; };
  on('#wpsh', () => shareItem(s, p));
  on('#wpcal', () => openExternal(gcalUrl(p)));
  on('#wpmap', () => openExternal(`https://www.google.com/maps/search/?api=1&query=${w.lat},${w.lng}`));
  on('#wpnew', () => { close(); proposePlan({ title: p.title, emoji: p.emoji, note: p.note, place: p.place, spot: p.spot, lat: p.lat, lng: p.lng }, s); });
  if (canVote) bindTri(box, (i, x) => {
    const q = s.items.find(y => y.id === p.id); if (!q) { close(); toast('Questo Plan è stato eliminato'); return; } // nel frattempo può essere arrivato lo stato nuovo
    const a = q.dates && [...(q.picks[v] || '-'.repeat(q.dates.length))]; if (a) a[i] = x;
    WE.draft = null; weDo(s, voteOp(q, v, a ? a.join('') : +x)); weRefresh();
    const now = planStatus(s, q); if (now !== st || !q.dates || !needsVote(q, v)) { close(); if (now !== 'match') toast('Voto aggiornato'); }
  });
  on('#wpdel', async () => { if (!(await confirmDel(`Elimino «${p.title}»?`, delText(s)))) return; close(); weDo(s, { t: 'del', id: p.id }); weRefresh(); toast('Plan eliminato'); });
}

/* ---------- Creare e proporre ---------- */
function pickKind() {
  const { box, close } = sheet(`<h2 class="wq">Un nuovo <i>WE</i></h2><p class="wsub">Uno spazio privato per ogni coppia o gruppo.</p><div class="grid2">${Object.entries(KIND).map(([k, v]) => `<button class="who tap" data-new="${k}"><span class="e">${v.e}</span><b>${v.l}</b><small>${k === 'couple' ? '2 persone' : 'Fino a 20 persone'}</small></button>`).join('')}</div>${WE_API ? `<button class="btn ghost wide tap" id="wjoin2" style="margin-top:12px">${ic('link')} Ho ricevuto un invito</button>` : ''}`);
  $$('[data-new]', box).forEach(b => b.onclick = () => { close(); newSpace(b.dataset.new); });
  const j = $('#wjoin2', box); if (j) j.onclick = () => { close(); askJoin(); };
}
function newSpace(kind, then) {
  const k = KIND[kind], used = WE.list.some(s => s.name === k.def);
  const { box, close } = sheet(`<h2 class="wq">${k.e} Il vostro <i>WE</i></h2><p class="wsub">${kind === 'couple' ? 'Uno spazio solo per voi due.' : 'Per amici, calcetto, viaggi.'}</p>
    <label class="field" for="sn">Nome dello spazio</label><input class="inp" id="sn" maxlength="40" value="${used ? '' : k.def}" placeholder="${kind === 'couple' ? 'es. Noi due' : 'es. Gruppo neve'}">
    <label class="field" for="sm">Tu come ti chiami?</label><input class="inp" id="sm" maxlength="30" value="${esc(store.get('name', ''))}" placeholder="Il tuo nome" autocomplete="given-name">
    <label class="field" for="so">${kind === 'couple' ? 'E l\'altra metà? (facoltativo)' : 'Chi c\'è? Separa i nomi con una virgola (facoltativo)'}</label><input class="inp" id="so" placeholder="${kind === 'couple' ? 'Nome' : 'es. Marta, Leo, Sara'}">
    <div class="wnav"><button class="btn ghost tap" data-back>Annulla</button><button class="btn coral tap" id="sok">Crea</button></div>`);
  $('#sok', box).onclick = () => {
    const name = $('#sn', box).value.trim(), me = $('#sm', box).value.trim();
    if (!name || !me) { toast(!me ? 'Scrivi il tuo nome' : 'Dai un nome allo spazio'); return; }
    store.set('name', me);
    const others = $('#so', box).value.split(',').map(x => x.trim().slice(0, 30)).filter(Boolean).slice(0, kind === 'couple' ? 1 : 19);
    const members = [me, ...others].map(n => ({ id: midNew(), name: n }));
    const s = { id: uid22(), name, kind, me: members[0].id, here: members.map(m => m.id), members, items: [], online: false, queue: [], done: {} };
    WE.list.unshift(s); WE.sel = s.id; WE.voter = null; store.set('weSel', s.id); weSave(); close();
    if (then) then(s); else showTab('we');
  };
}
/** Trova lo spazio in cui proporre; se non esiste ancora lo fa creare. */
function withSpace(fn) { if (curSpace()) fn(curSpace()); else { toast('Prima crea il tuo WE'); const { box, close } = sheet(`<h2 class="wq">Con <i>chi</i> decidi?</h2><p class="wsub">Le idee si propongono dentro un WE.</p><div class="grid2">${Object.entries(KIND).map(([k, v]) => `<button class="who tap" data-new="${k}"><span class="e">${v.e}</span><b>${v.l}</b></button>`).join('')}</div>`); $$('[data-new]', box).forEach(b => b.onclick = () => { close(); newSpace(b.dataset.new, fn); }); } }
const spacePick = sel => WE.list.length > 1 ? `<span class="field">In quale WE</span><div class="chips">${WE.list.map(s => `<button class="opt tap ${s.id === sel ? 'on' : ''}" data-psp="${s.id}">${KIND[s.kind].e} ${esc(s.name)}</button>`).join('')}</div>` : '';
const EMO = ['🍝', '🥾', '🎿', '🎭', '🎵', '🧖', '🏖️', '⚽', '🎬', '✨'];
const spotOpts = sel => `<option value="">Scegli la città</option>` + [['Svizzera', 'CH'], ['Italia', 'IT']].map(([l, c]) => `<optgroup label="${l}">${[...CITIES, ...TOWNS].filter(x => x.country === c).sort((a, b) => a.name.localeCompare(b.name)).map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${x.name}</option>`).join('')}</optgroup>`).join('');
function proposePlan(pre = {}, space) {
  withSpace(cur => {
    let s = space || cur;
    const p = { emoji: '✨', date: '', time: '', place: '', spot: '', note: '', title: '', lat: null, lng: null, ...pre }, ds = [{ date: pre.date || '', time: pre.time || '' }];
    const { box, close } = sheet(`<h2 class="wq">Lancia un <i>Plan</i></h2><p class="wsub">Un'idea chiara: gli altri rispondono Sì, No o Forse.</p>
      <div id="psp">${spacePick(s.id)}</div>
      <label class="field" for="pt">Cosa facciamo</label><input class="inp" id="pt" maxlength="90" value="${esc(p.title)}" placeholder="es. Terme e cena vista lago">
      <div class="chips emo">${[...new Set([p.emoji, ...EMO])].map(e => `<button class="opt tap ${e === p.emoji ? 'on' : ''}" data-emo="${e}" aria-label="Icona ${e}">${e}</button>`).join('')}</div>
      <div id="pds"></div><button class="btn sm ghost tap" id="padd" style="margin-top:10px">${ic('plus')} Aggiungi un'altra data</button>
      <label class="field" for="pc">Dove</label><select class="inp" id="pc">${spotOpts(p.spot)}</select><input class="inp" id="pl" maxlength="90" value="${esc(p.place)}" placeholder="Posto preciso (facoltativo)" aria-label="Posto preciso" style="margin-top:8px">
      <label class="field" for="pn">Nota (facoltativa)</label><textarea class="inp" id="pn" maxlength="400" rows="2">${esc(p.note)}</textarea>
      <div id="prd" style="margin-top:14px" aria-live="polite"></div>
      <div class="wnav"><button class="btn ghost tap" data-back>Annulla</button><button class="btn coral tap" id="pok">Lancia il Plan</button></div>`);
    const read = () => { Object.assign(p, { title: $('#pt', box).value.trim(), note: $('#pn', box).value.trim(), place: $('#pl', box).value.trim() }); const sp = $('#pc', box).value; if (sp !== p.spot) { p.spot = sp; p.lat = p.lng = null; } $$('[data-pd]', box).forEach(x => ds[x.dataset.pd].date = x.value); $$('[data-ph]', box).forEach(x => ds[x.dataset.ph].time = x.value); p.date = ds[0].date; p.time = ds[0].time; };
    const draw = () => { read(); $('#prd', box).innerHTML = ds.length > 1 ? '' : radarBox(planRadar(p)); $$('[data-pr]', box).forEach(x => { const d = ds[x.dataset.pr]; x.innerHTML = d.date ? radarChip(dateRadar(p, d)) : ''; }); };
    const rows = () => {
      const n = ds.length;
      $('#pds', box).innerHTML = ds.map((d, i) => `<div class="pdr"><div class="two"><div><label class="field" for="pd${i}">${n > 1 ? `Data ${i + 1}` : 'Giorno'}</label><input class="inp" type="date" id="pd${i}" data-pd="${i}" min="${D.today()}" value="${d.date}"></div><div><label class="field" for="ph${i}">Ora (facoltativa)</label><input class="inp" type="time" id="ph${i}" data-ph="${i}" value="${d.time}"></div></div>${n > 1 ? `<div class="row"><span class="grow" data-pr="${i}"></span><button class="btn sm ghost tap" data-px="${i}" aria-label="Togli la data ${i + 1}">${ic('x')}</button></div>` : ''}</div>`).join('');
      $$('[data-pd]', box).forEach(x => x.onchange = draw);
      $$('[data-px]', box).forEach(x => x.onclick = () => { read(); ds.splice(+x.dataset.px, 1); rows(); });
      $('#padd', box).hidden = n >= 5; draw();
    };
    $('#padd', box).onclick = () => { read(); if (!ds[ds.length - 1].date) { toast('Prima scegli questa data'); $(`#pd${ds.length - 1}`, box).focus(); return; } ds.push({ date: '', time: ds[ds.length - 1].time }); rows(); $(`#pd${ds.length - 1}`, box).focus(); };
    $('#pc', box).onchange = draw; rows();
    $$('[data-emo]', box).forEach(b => b.onclick = () => { p.emoji = b.dataset.emo; $$('[data-emo]', box).forEach(x => x.classList.toggle('on', x === b)); });
    $$('[data-psp]', box).forEach(b => b.onclick = () => { s = WE.list.find(x => x.id === b.dataset.psp); $$('[data-psp]', box).forEach(x => x.classList.toggle('on', x === b)); });
    $('#pok', box).onclick = () => {
      read(); if (!p.title) { toast('Scrivi cosa volete fare'); $('#pt', box).focus(); return; }
      if (!p.place && p.spot) p.place = spot(p.spot).name; else if (p.spot && !p.place.toLowerCase().includes(spot(p.spot).name.toLowerCase())) p.place += ', ' + spot(p.spot).name;
      const seen = new Set(), dates = ds.filter(d => d.date && !seen.has(whenKey(d)) && seen.add(whenKey(d))).sort((a, b) => whenKey(a).localeCompare(whenKey(b)));
      if (dates.some(d => d.date < D.today())) { toast('Una data è già passata'); return; }
      Object.assign(p, dates[0] || { date: '', time: ds[0].time }); if (dates.length > 1) p.dates = dates;
      const it = { ...p, id: uid22(), by: s.here.includes(WE.voter) && s.id === WE.sel ? WE.voter : s.me, at: Date.now() };
      close(); WE.sel = s.id; store.set('weSel', s.id);
      weDo(s, planOp(s, it), voteOp(it, it.by, it.dates ? '1'.repeat(it.dates.length) : 1)); // chi propone ci sta
      while (backStack.length) goBack();
      WE.voter = s.here.find(id => deck(s, id).length) || it.by;
      showTab('we'); toast(s.members.length > 1 ? 'Plan lanciato! 🚀' : 'Plan lanciato: ora invita qualcuno');
    };
  });
}
const TIMERS = [[15, '15 min'], [60, '1 ora'], [120, '2 ore'], [360, '6 ore'], [1440, '1 giorno']];
function newPoll() {
  withSpace(cur => {
    let s = cur, min = 120;
    const { box, close } = sheet(`<h2 class="wq">Flash <i>Poll</i></h2><p class="wsub">Alla scadenza vince la maggioranza. Zero discussioni infinite.</p><div>${spacePick(s.id)}</div>
      <label class="field" for="fq">Cosa decidete</label><input class="inp" id="fq" maxlength="120" placeholder="es. A che ora partiamo?">
      <span class="field">Opzioni (da 2 a 4)</span>${[1, 2, 3, 4].map(i => `<input class="inp fo" maxlength="60" placeholder="Opzione ${i}${i > 2 ? ' (facoltativa)' : ''}" aria-label="Opzione ${i}">`).join('')}
      <span class="field">Si chiude tra</span><div class="chips">${TIMERS.map(([m, l]) => `<button class="opt tap ${m === min ? 'on' : ''}" data-min="${m}">${l}</button>`).join('')}</div>
      <div class="wnav"><button class="btn ghost tap" data-back>Annulla</button><button class="btn coral tap" id="fok2">Lancia</button></div>`);
    $$('[data-min]', box).forEach(b => b.onclick = () => { min = +b.dataset.min; $$('[data-min]', box).forEach(x => x.classList.toggle('on', x === b)); });
    $$('[data-psp]', box).forEach(b => b.onclick = () => { s = WE.list.find(x => x.id === b.dataset.psp); $$('[data-psp]', box).forEach(x => x.classList.toggle('on', x === b)); });
    $('#fok2', box).onclick = () => {
      const title = $('#fq', box).value.trim(), options = $$('.fo', box).map(i => i.value.trim()).filter(Boolean);
      if (!title || options.length < 2) { toast(title ? 'Servono almeno due opzioni' : 'Scrivi cosa decidete'); return; }
      const o = { t: 'item', id: uid22(), type: 'poll', by: s.me, at: Date.now(), ends: weNow(s) + min * 60000, data: { title, options } };
      close(); WE.sel = s.id; store.set('weSel', s.id); weDo(s, o); showTab('we'); remindPoll(s, { title, ends: o.ends }); toast('Sondaggio lanciato ⚡');
    };
  });
}
/** Tasto centrale: le tre strade per decidere. */
function openLaunch() {
  const { box, close } = sheet(`<h2 class="wq">Cosa <i>lanciamo?</i></h2><div class="launch">
    <button class="tap" data-l="plan"><span class="e">🚀</span><span><b>Lancia un Plan</b><small>Una o più date: gli altri votano Sì, No o Forse</small></span></button>
    <button class="tap" data-l="poll"><span class="e">⚡</span><span><b>Flash Poll</b><small>Sondaggio lampo con scadenza</small></span></button>
    <button class="tap" data-l="wiz"><span class="e">🧭</span><span><b>Trovaci un piano</b><small>Niente idee? Quattro domande e ci pensiamo noi</small></span></button></div>`);
  $$('[data-l]', box).forEach(b => b.onclick = () => { close(); ({ plan: () => proposePlan(), poll: newPoll, wiz: () => openWizard(0) })[b.dataset.l](); });
}

/* ---------- Match ---------- */
function showMatch(s, p) {
  const m = $('#match'), r = planRadar(p);
  m.innerHTML = `<div class="conf" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${TINT[i % 3]};animation-delay:${(i % 9) * .12}s;--r:${(i * 53) % 360}deg"></i>`).join('')}</div>
    <div class="mb"><div class="avs big">${s.members.slice(0, 5).map(x => avatar(s, x)).join('')}</div><h2>È un Match!</h2><p class="mt">${esc(p.emoji || '')} ${esc(p.title)}</p><p>${esc(planLine(p))}</p>${p.date ? radarBox(r) : ''}
    <p class="mn">${p.date ? 'È già nella tua agenda, con il promemoria.' : 'Manca solo la data: decidetela con un Flash Poll.'}</p>
    ${p.date ? `<button class="btn coral wide tap" id="mcal">${ic('cal')} Aggiungi a Google Calendar</button>` : `<button class="btn coral wide tap" id="mpoll">⚡ Lancia un Flash Poll</button>`}<button class="btn clear wide tap" id="mok">Perfetto</button></div>`;
  const close = () => { popBack(close); m.classList.remove('on'); };
  pushBack(close); m.classList.add('on');
  $('#mok', m).onclick = close;
  const c = $('#mcal', m); if (c) c.onclick = () => openExternal(gcalUrl(p));
  const q = $('#mpoll', m); if (q) q.onclick = () => { close(); newPoll(); };
}

/* ---------- Inviti ---------- */
const snapshotOps = s => [{ t: 'space', name: s.name, kind: s.kind }, ...s.members.map(m => ({ t: 'member', ...m })),
  ...s.items.slice().reverse().flatMap(p => [p.type === 'plan' ? planOp(s, p) : { t: 'item', id: p.id, type: 'poll', by: p.by, at: p.at, ends: p.ends, data: { title: p.title, options: p.options } },
    ...Object.entries(p.dates ? p.picks : p.votes).map(([member, v]) => p.type === 'plan' ? voteOp(p, member, v) : { t: 'vote', item: p.id, member, val: v })])];
/** Mette online lo spazio la prima volta, spiegando cosa viene condiviso. */
function goOnline(s) {
  if (s.online) return Promise.resolve(true);
  return new Promise(res => {
    let ok = false;
    const { d, close } = dialog(`<h3>Condividi «${esc(s.name)}»</h3><p>Nomi, idee e voti di questo spazio passano dal servizio di WE/PLAN/S (server nell'Unione Europea), così chi apre il link vota senza registrarsi.</p><p>Chi ha il link può entrare: mandalo solo a chi vuoi. Puoi cancellare tutto dalle impostazioni dello spazio.</p><div class="btns"><button class="btn ghost tap" id="gno">Annulla</button><button class="btn coral tap" id="gok">Condividi</button></div>`);
    const fin = v => { ok = true; close(); res(v); };
    $('#gno', d).onclick = () => fin(false);
    const chk = setInterval(() => { if (!d.classList.contains('on')) { clearInterval(chk); if (!ok) res(false); } }, 300); // chiusa con "indietro"
    $('#gok', d).onclick = async () => {
      const b = $('#gok', d); b.disabled = true; b.textContent = 'Un attimo…';
      try {
        const ops = snapshotOps(s); let j;
        for (let i = 0; i < ops.length; i += 50) j = await api('POST', '/api/s/' + s.id, { ops: ops.slice(i, i + 50) });
        s.online = true; s.queue = []; takeState(s, j); fin(true); weRefresh();
      } catch (e) { b.disabled = false; b.textContent = 'Riprova'; toast('Connessione non riuscita'); }
    };
  });
}
async function invite(s) {
  if (!WE_API) return addMember(s);
  if (s.kind === 'couple' && s.members.length < 2 && !s.online) { /* il secondo posto resta libero per chi apre il link */ }
  if (!(await goOnline(s))) return;
  share(`Entra in «${s.name}» su WE/PLAN/S: decidiamo il weekend con uno swipe, senza caos.\n${WE_API}/w/${s.id}`, s.name);
}
async function shareItem(s, p) {
  const plan = p.type === 'plan', r = plan && planRadar(p);
  const txt = plan && p.dates && planStatus(s, p) !== 'match' ? `${p.emoji || '✨'} ${p.title}${p.place ? `\n${p.place}` : ''}\n${p.dates.filter(d => d.date >= D.today()).map(d => `• ${whenTxt(d)} (Radar Caos: ${LEVELS[dateRadar(p, d).level].l})`).join('\n')}\nQuando ci sei?` : plan ? `${p.emoji || '✨'} ${p.title}\n${planLine(p)}\nRadar Caos: ${LEVELS[r.level].l}${r.level === 'ok' ? '' : ` (${r.text})`}\nCi stai?` : `⚡ ${p.title}\n${p.options.map(o => '• ' + o).join('\n')}\nVota prima che scada!`;
  if (!WE_API) return share(txt, p.title);
  if (!(await goOnline(s))) return;
  share(`${txt}\n${WE_API}/p/${p.id}`, p.title);
}
function addMember(s) {
  if (s.kind === 'couple' && s.members.length > 1) { toast('Siete già in due: per altri crea un Gruppo'); return; }
  const { box, close } = sheet(`<h2 class="wq">Aggiungi un <i>nome</i></h2><p class="wsub">Vota da questo telefono: ve lo passate e ognuno fa i suoi swipe.</p><input class="inp" id="an" maxlength="30" placeholder="Nome" aria-label="Nome"><div class="wnav"><button class="btn ghost tap" data-back>Annulla</button><button class="btn coral tap" id="aok">Aggiungi</button></div>`);
  $('#aok', box).onclick = () => { const n = $('#an', box).value.trim(); if (!n) return; const id = midNew(); s.here.push(id); weDo(s, { t: 'member', id, name: n }); close(); weRefresh(); };
}
const LINK_RE = /(?:^|\/)([wp])\/([A-Za-z0-9_-]{22})(?![A-Za-z0-9_-])/;
function askJoin() {
  const { box, close } = sheet(`<h2 class="wq">Hai un <i>invito?</i></h2><p class="wsub">Incolla qui il link che ti hanno mandato.</p><input class="inp" id="jl" placeholder="${esc(WE_API)}/w/…" inputmode="url" aria-label="Link dell'invito"><div class="wnav"><button class="btn ghost tap" data-back>Annulla</button><button class="btn coral tap" id="jok">Entra</button></div>`);
  $('#jok', box).onclick = () => { const v = $('#jl', box).value; if (!LINK_RE.test(v)) { toast('Questo link non sembra un invito'); return; } close(); joinLink(v); };
}
async function joinLink(url) {
  const m = LINK_RE.exec(String(url || '')); if (!m || !WE_API) return false;
  let j; try { j = await api('GET', `/api/${m[1] === 'w' ? 's' : 'p'}/${m[2]}`); } catch (e) { toast(e.status === 404 ? 'Questo invito non c\'è più' : 'Connessione non riuscita, riprova'); return false; }
  const open = s => { WE.sel = s.id; WE.voter = null; store.set('weSel', s.id); showTab('we'); };
  const have = WE.list.find(s => s.id === j.id); if (have) { if (!have.online) { have.online = true; have.queue = []; } takeState(have, j); open(have); return true; }
  const full = j.members.length >= (j.kind === 'couple' ? 2 : 20); let pick = null;
  const { box, close } = sheet(`<h2 class="wq">Entra in <i>${esc(j.name)}</i></h2><p class="wsub">Dicci chi sei, così il tuo voto conta.</p><div class="chips">${j.members.map(x => `<button class="opt tap" data-who2="${esc(x.id)}">Sono ${esc(x.name)}</button>`).join('')}</div>
    ${full ? '' : `<label class="field" for="jn">Oppure scrivi il tuo nome</label><input class="inp" id="jn" maxlength="30" value="${esc(store.get('name', ''))}" placeholder="Il tuo nome">`}<div class="wnav"><button class="btn ghost tap" data-back>Annulla</button><button class="btn coral tap" id="jgo">Entra</button></div>`);
  $$('[data-who2]', box).forEach(b => b.onclick = () => { pick = b.dataset.who2; $$('[data-who2]', box).forEach(x => x.classList.toggle('on', x === b)); });
  const jn = $('#jn', box); if (jn) jn.oninput = () => { pick = null; $$('[data-who2]', box).forEach(x => x.classList.remove('on')); };
  $('#jgo', box).onclick = () => {
    const name = jn ? jn.value.trim() : ''; if (!pick && !name) { toast('Dicci chi sei'); return; }
    const me = pick || midNew(), s = { id: j.id, kind: j.kind, me, here: [me], online: true, queue: [], done: {} };
    if (!pick) store.set('name', name);
    WE.list.unshift(s); if (!pick) { s.queue.push({ t: 'member', id: me, name }); } takeState(s, j); if (!s.here.length) s.here = [me];
    close(); open(s); weFlush(s);
  };
  return true;
}
function spaceSettings(s) {
  const { box, close } = sheet(`<div class="head" style="margin-top:0">${backBtn()}<div class="grow"><small>${KIND[s.kind].l}</small><h2 style="font-size:24px">${esc(s.name)}</h2></div></div>
    <label class="field" for="rn">Nome dello spazio</label><div class="row"><input class="inp" id="rn" maxlength="40" value="${esc(s.name)}"><button class="btn tap" id="rok2">Salva</button></div>
    <span class="field">Chi c'è</span><div class="list">${s.members.map(m => `<div>${avatar(s, m)}<b class="grow">${esc(m.name)}${m.id === s.me ? ' (tu)' : ''}</b>${m.id === s.me ? '' : `<button class="btn sm ghost tap" data-rm="${esc(m.id)}" aria-label="Togli ${esc(m.name)}">${ic('x')}</button>`}</div>`).join('')}</div>
    <div class="btns wrap"><button class="btn ghost tap" id="sadd">${ic('plus')} Aggiungi nome</button>${s.online ? `<button class="btn ghost tap" id="sout">Esci da questo telefono</button>` : ''}<button class="btn danger tap" id="sdel">${s.online ? 'Cancella per tutti' : 'Elimina lo spazio'}</button></div>`);
  $('#rok2', box).onclick = () => { const n = $('#rn', box).value.trim(); if (!n) return; weDo(s, { t: 'space', name: n, kind: s.kind }); close(); weRefresh(); };
  $$('[data-rm]', box).forEach(b => b.onclick = async () => { if (!(await confirmDel(`Tolgo ${memberName(s, b.dataset.rm)}?`, 'Spariscono anche i suoi voti.'))) return; weDo(s, { t: 'unmember', id: b.dataset.rm }); close(); weRefresh(); });
  $('#sadd', box).onclick = () => { close(); addMember(s); };
  const drop = () => { s.items.forEach(p => dropPlanEvent(p.id)); WE.list = WE.list.filter(x => x !== s); WE.sel = null; WE.voter = null; weSave(); close(); weRefresh(); };
  const so = $('#sout', box); if (so) so.onclick = () => { drop(); toast('Sei uscito dallo spazio'); };
  $('#sdel', box).onclick = () => {
    const { d, close: c2 } = dialog(`<h3>Elimino «${esc(s.name)}»?</h3><p>${s.online ? 'Idee, sondaggi e voti spariscono per tutti, anche dal servizio online.' : 'Idee, sondaggi e voti spariscono da questo telefono.'} Non si può annullare.</p><div class="btns"><button class="btn ghost tap" data-back>Annulla</button><button class="btn danger tap" id="yes">Elimina</button></div>`);
    $('#yes', d).onclick = async () => { if (s.online) { try { await api('DELETE', '/api/s/' + s.id); } catch (e) { toast('Serve la connessione per cancellare per tutti'); return; } } c2(); drop(); toast('Spazio eliminato'); };
  };
}

/* ---------- Benvenuto in 3 schermate ---------- */
const SLIDES = [
  ['WE/', 'Il vostro spazio, zero confusione.', 'Crea il tuo WE con il partner o il tuo gruppo di amici.', '<div class="ob a"><span class="av" style="background:#85ced1">A</span><span class="av" style="background:#ef8879">B</span><b>Noi due</b></div>'],
  ['PLAN/', 'Decidete con uno swipe, zero sbatti.', 'Proponi idee per il weekend, fai swipe e chiudi i sondaggi in un attimo.', '<div class="ob b"><i></i><i></i><div><span>🧖</span><b>Terme e cena</b><em>Ci sto</em></div></div>'],
  ['S', 'Condividi il meglio, salta il caos.', 'Ti avvisiamo noi prima che uno sciopero, un concerto o una partita ti rovinino i piani.', '<div class="ob c"><span class="l1"></span><span class="l2"></span><span class="l3"></span></div>'],
];
function onboarding(first) {
  const o = $('#onb'); let i = 0;
  const close = () => { popBack(back); o.classList.remove('on'); store.set('onb', 1); };
  const back = () => { if (i > 0) { i--; pushBack(back); draw(); } else close(); };
  const draw = () => {
    const [t, h, p, art] = SLIDES[i], last = i === SLIDES.length - 1;
    o.innerHTML = `<div class="obt">${LOGO}<button class="skip tap">${last ? '' : 'Salta'}</button></div><div class="obm" aria-live="polite">${art}<strong class="tag t${i}">${t.replace('/', '<u>/</u>')}</strong><h2>${h}</h2><p>${p}</p></div>
      <div class="obf"><div class="dots">${SLIDES.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><button class="btn coral wide tap" id="obn">${last ? (first && !WE.list.length ? 'Crea il tuo WE' : 'Iniziamo') : 'Avanti'}</button>${last && first && !WE.list.length ? '<button class="btn clear wide tap" id="obl">Prima do un\'occhiata</button>' : ''}</div>`;
    $('.skip', o).onclick = close;
    $('#obn', o).onclick = () => { if (!last) { i++; draw(); return; } close(); if (first && !WE.list.length) showTab('we'); };
    const l = $('#obl', o); if (l) l.onclick = close;
  };
  let x = null; o.ontouchstart = e => x = e.touches[0].clientX; o.ontouchend = e => { const d = e.changedTouches[0].clientX - x; if (d < -60 && i < 2) { i++; draw(); } else if (d > 60 && i > 0) { i--; draw(); } };
  pushBack(back); draw(); o.classList.add('on');
}

/* ---------- Avvio ---------- */
function weBoot() {
  weSyncAll();
  setInterval(() => { if (document.hidden) return; const s = curSpace(); if (s && s.online && (state.tab === 'we' || s.queue.length)) weFlush(s); }, 12000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) weSyncAll(); });
  if (isNative && Plugins.App) {
    Plugins.App.addListener('appUrlOpen', e => joinLink(e.url));
    Plugins.App.getLaunchUrl().then(r => r && r.url && joinLink(r.url)).catch(() => {});
  }
}
