// WEplans: il "cervello" che costruisce i programmi.
// Logica pura (niente DOM), così si può provare anche fuori dall'app.

const D = {
  iso(d) { const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; },
  parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); },
  add(s, n) { const d = D.parse(s); d.setDate(d.getDate() + n); return D.iso(d); },
  today() { return D.iso(new Date()); },
  diff(a, b) { return Math.round((D.parse(b) - D.parse(a)) / 86400000); },
  range(from, to) { const out = []; for (let s = from; s <= to; s = D.add(s, 1)) out.push(s); return out; },
  // prossimo sabato (oggi se è sabato; se è domenica, il weekend in corso parte da oggi)
  weekend(offsetWeeks = 0) {
    const t = new Date(); const wd = t.getDay(); // 0 dom ... 6 sab
    let start;
    if (wd === 0) start = offsetWeeks ? D.add(D.iso(t), 6 + (offsetWeeks - 1) * 7) : D.iso(t);
    else start = D.add(D.iso(t), (6 - wd) + offsetWeeks * 7);
    const end = D.parse(start).getDay() === 0 ? start : D.add(start, 1);
    return [start, end];
  },
};

const CAT = {
  natura: { e: '🌳', l: 'Natura' }, cultura: { e: '🏛️', l: 'Cultura' }, cibo: { e: '🍝', l: 'Cibo' },
  relax: { e: '☕', l: 'Relax' }, serate: { e: '🌙', l: 'Serate' }, musica: { e: '🎵', l: 'Musica' },
  sport: { e: '⚽', l: 'Sport' }, mercati: { e: '🧺', l: 'Mercati' },
};
const WHO = [
  { id: 'distance', e: '💌', l: 'Coppia a distanza', s: 'Vi vedete a metà strada', tag: 'coppia' },
  { id: 'couple', e: '♡', l: 'Coppia', s: 'Un weekend per voi due', tag: 'coppia' },
  { id: 'friends', e: '🍻', l: 'Gruppo di amici', s: 'Anche da città diverse', tag: 'amici' },
  { id: 'family', e: '🏡', l: 'Famiglia', s: 'Ritmi giusti per tutti', tag: 'famiglia' },
  { id: 'work', e: '💼', l: 'Lavoro', s: 'Incontri e trasferte', tag: 'lavoro' },
  { id: 'solo', e: '🎒', l: 'Da solo/a', s: 'Il tuo tempo, a modo tuo', tag: '' },
];
const MOODS = [
  { id: 'quiet', e: '🌿', l: 'Cosa tranquilla', s: 'Lontano dalla folla', min: 1, max: 2 },
  { id: 'mixed', e: '☀️', l: 'Un po\' di tutto', s: 'Calma e un po\' di vita', min: 1, max: 4 },
  { id: 'lively', e: '🎉', l: 'Voglio movimento', s: 'Eventi, gente, serate', min: 3, max: 5 },
];
const SLOTS = [{ id: 'mattina', e: '🌅', l: 'Mattina' }, { id: 'pomeriggio', e: '🌤️', l: 'Pomeriggio' }, { id: 'sera', e: '🌙', l: 'Sera' }];

const city = id => CITIES.find(c => c.id === id);

function km(a, b, c, d) {
  const r = 6371, t = x => x * Math.PI / 180;
  const dl = t(c - a), dg = t(d - b);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(dg / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/** Eventi del catalogo con la data calcolata (i demo sono relativi a oggi). */
function allEvents() {
  const t = D.today();
  return DEMO_EVENTS.map(e => ({ ...e, date: e.date || D.add(t, e.dayOffset || 0), demo: !e.date }));
}

/** "Dove c'è casino": eventi con grande afflusso. */
function hotspots(cityId, from, to = from) {
  return allEvents().filter(e => e.city === cityId && e.date >= from && e.date <= to && (e.crowd >= 4 || e.people >= 10000))
    .sort((a, b) => (a.date + a.hour).localeCompare(b.date + b.hour));
}

/** Evento affollato più vicino a un luogo in quella data (entro 1,5 volte il raggio coinvolto). */
function nearHot(p, date, hot) {
  let best = null;
  for (const h of hot) {
    if (h.date !== date) continue;
    const d = km(p.lat, p.lng, h.lat, h.lng);
    if (d <= h.radius * 1.5 && (!best || d < best.km)) best = { ev: h, km: d };
  }
  return best;
}

/** Città d'incontro più equa per due città di partenza: minimizza il viaggio del più lontano. */
function meetingCity(a, b) {
  return CITIES.map(c => ({ c, da: km(c.lat, c.lng, a.lat, a.lng), db: km(c.lat, c.lng, b.lat, b.lng) }))
    .sort((x, y) => Math.max(x.da, x.db) - Math.max(y.da, y.db) || (x.da + x.db) - (y.da + y.db))[0];
}

function score(p, req) {
  const mood = MOODS.find(m => m.id === req.mood) || MOODS[1];
  let s = 10;
  if (p.mood > mood.max) s -= (p.mood - mood.max) * 4;
  if (p.mood < mood.min) s -= (mood.min - p.mood) * 3;
  if (!req.interests.length || req.interests.includes(p.cat)) s += 4; else s -= 2;
  if (p.price > req.budget) s -= 6;
  const who = WHO.find(w => w.id === req.who);
  if (who && who.tag && p.tags.includes(who.tag)) s += 3;
  return s;
}

/**
 * Costruisce il programma.
 * req = { who, cityA, cityB, from, to, mood, interests[], budget(0-3), avoid(bool) }
 */
function buildPlan(req, strikes = []) {
  const A = city(req.cityA), B = req.cityB ? city(req.cityB) : null;
  let C = A, meet = null;
  if (B && B.id !== A.id) {
    const m = meetingCity(A, B);
    C = m.c;
    meet = { city: C, a: A, b: B, da: Math.round(m.da), db: Math.round(m.db) };
  }
  const to = req.to < req.from ? req.from : req.to;
  const last = D.diff(req.from, to) > 3 ? D.add(req.from, 3) : to; // massimo 4 giorni di agenda
  const hot = hotspots(C.id, req.from, to);
  const pool = PLACES.filter(p => p.city === C.id);
  const used = new Set();

  const days = D.range(req.from, last).map(date => {
    let lastCat = null;
    const items = [];
    for (const sl of SLOTS) {
      let best = null;
      for (const p of pool) {
        if (used.has(p.id) || !(p.slot === 'tutto' || p.slot === sl.id)) continue;
        const nh = nearHot(p, date, hot);
        // se c'è un evento la sera, il "casino" pesa soprattutto da metà pomeriggio in poi
        const hits = nh && !(sl.id === 'mattina' && nh.ev.hour >= 15);
        let s = score(p, req);
        if (hits && req.avoid) { if (req.mood === 'quiet') continue; s -= 8; }
        if (p.cat === lastCat) s -= 3; // armonia: niente due tappe uguali di fila
        if (!best || s > best.s) best = { p, s, slot: sl.id, hot: hits ? nh : null };
      }
      if (best && best.s > 0) { used.add(best.p.id); lastCat = best.p.cat; items.push(best); }
    }
    return { date, items, hot: hot.filter(h => h.date === date) };
  });

  const mood = req.mood;
  const events = allEvents().filter(e => e.city === C.id && e.date >= req.from && e.date <= to)
    .filter(e => mood === 'lively' || (mood === 'quiet' ? e.crowd <= 2 : e.crowd <= 4))
    .sort((a, b) => (a.date + a.hour).localeCompare(b.date + b.hour));

  return { req, city: C, meet, days, events, hot, strikes: strikesFor(strikes, req.from, to, [A, B, C]), demo: true };
}

/** Scioperi che toccano le date (dal giorno prima, per chi parte presto) nelle regioni coinvolte. */
function strikesFor(list, from, to, cities) {
  const regions = cities.filter(Boolean).map(c => c.region.toLowerCase());
  return list.filter(s => s.end >= D.add(from, -1) && s.start <= to)
    .filter(s => /nazionale/i.test(s.relevance) || /italia/i.test(s.region) || regions.some(r => s.region.toLowerCase().includes(r)))
    .map(s => ({ ...s, tip: s.end >= from
      ? `Tocca le vostre date. Finisce il ${fmtDay(s.end)}: se potete, viaggiate dal ${fmtDay(D.add(s.end, 1))}.`
      : `Finisce il giorno prima della partenza: dal ${fmtDay(D.add(s.end, 1))} si viaggia regolari.` }));
}

const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const MESI_L = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GG = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const GG_L = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
function fmtDay(s) { const d = D.parse(s); return `${GG[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}`; }

/** Feed RSS del MIT -> elenco scioperi. */
function parseStrikes(xml) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const dmy = s => { const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
  const field = (src, name) => { const m = new RegExp(name + ':\\s*([^\\n<]*?)(?:\\s+-\\s+|\\n|<|$)').exec(src); return m ? m[1].trim() : ''; };
  return [...doc.querySelectorAll('item')].map(it => {
    const title = (it.querySelector('title') || {}).textContent || '';
    const desc = (it.querySelector('description') || {}).textContent || '';
    const start = dmy((/Data inizio:\s*([\d/]+)/.exec(title) || [])[1]);
    if (!start) return null;
    const end = dmy((/Data fine:\s*([\d/]+)/.exec(desc) || [])[1]) || start;
    return {
      start, end: end < start ? start : end,
      sector: field(title, 'Settore'), relevance: field(title, 'Rilevanza'),
      region: field(title, 'Regione'), province: field(title, 'Provincia'),
      mode: field(desc, 'Modalit[àa]'), category: field(desc, 'Categoria'), unions: field(desc, 'Sindacati'),
    };
  }).filter(Boolean).sort((a, b) => a.start.localeCompare(b.start));
}

if (typeof module !== 'undefined') module.exports = { D, buildPlan, hotspots, meetingCity, parseStrikes, strikesFor, km };
