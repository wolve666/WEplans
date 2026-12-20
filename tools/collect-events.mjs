// WEplans: raccoglie gli eventi REALI dalle fonti e scrive data/events.json.
// Gira ogni giorno con GitHub Actions (.github/workflows/events.yml). Node 20+, nessuna dipendenza.
//
// Fonti:
//  1. Serie A: calendario open data di openfootball (gratis, senza chiave)
//  2. Super League svizzera: calendario pubblico ESPN (gratis, senza chiave)
//  3. Concerti, spettacoli, sport in Italia e Svizzera: Ticketmaster Discovery API (gratis con chiave, secret TM_API_KEY)
//  4. data/curated.json: eventi inseriti a mano (fiere, maratone, cortei annunciati...)
import { readFile, writeFile } from 'node:fs/promises';

const DAYS_AHEAD = 75;
const today = new Date();
const iso = d => d.toISOString().slice(0, 10);
const from = iso(today);
const to = iso(new Date(today.getTime() + DAYS_AHEAD * 86400000));

// Città del catalogo dell'app: un evento entro 25 km "appartiene" a quella città
const CITIES = [
  ['roma', 41.8986, 12.4823], ['milano', 45.4642, 9.19], ['firenze', 43.7696, 11.2558],
  ['bologna', 44.4949, 11.3426], ['napoli', 40.8518, 14.2681], ['torino', 45.0703, 7.6869],
  ['zurigo', 47.3769, 8.5417], ['ginevra', 46.2044, 6.1432], ['basilea', 47.5596, 7.5886],
  ['berna', 46.9480, 7.4474], ['lugano', 46.0037, 8.9511], ['losanna', 46.5197, 6.6323],
];
const COUNTRIES = ['IT', 'CH'];
const km = (a, b, c, d) => { const r = 6371, t = x => x * Math.PI / 180, h = Math.sin(t(c - a) / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(t(d - b) / 2) ** 2; return 2 * r * Math.asin(Math.sqrt(h)); };
const nearCity = (lat, lng) => { const n = CITIES.map(([id, la, lo]) => ({ id, k: km(lat, lng, la, lo) })).sort((x, y) => x.k - y.k)[0]; return n.k <= 25 ? n.id : null; };
const crowdOf = people => people >= 30000 ? 5 : people >= 10000 ? 4 : people >= 2000 ? 3 : people >= 300 ? 2 : 1;
const radiusOf = people => Math.round(Math.min(2.5, Math.max(0.2, 0.3 + people / 30000)) * 10) / 10;
function ev(o) {
  const people = o.people || 500;
  return { city: nearCity(o.lat, o.lng), crowd: crowdOf(people), radius: radiusOf(people), artist: '', link: '', ...o, people };
}

/* ---------- 1. Serie A ---------- */
const STADIUMS = {
  'AC Milan': ['Stadio San Siro', 'San Siro', 'Milano', 45.4781, 9.1240, 75000],
  'FC Internazionale Milano': ['Stadio San Siro', 'San Siro', 'Milano', 45.4781, 9.1240, 75000],
  'AC Monza': ['U-Power Stadium', 'Monza', 'Monza', 45.5826, 9.3083, 16000],
  'ACF Fiorentina': ['Stadio Franchi', 'Campo di Marte', 'Firenze', 43.7808, 11.2823, 25000],
  'AS Roma': ['Stadio Olimpico', 'Foro Italico', 'Roma', 41.9339, 12.4547, 65000],
  'SS Lazio': ['Stadio Olimpico', 'Foro Italico', 'Roma', 41.9339, 12.4547, 55000],
  'Atalanta BC': ['Gewiss Stadium', 'Bergamo', 'Bergamo', 45.7089, 9.6808, 24000],
  'Bologna FC 1909': ['Stadio Dall\'Ara', 'Saragozza', 'Bologna', 44.4920, 11.3100, 36000],
  'Cagliari Calcio': ['Unipol Domus', 'Sant\'Elia', 'Cagliari', 39.1999, 9.1376, 16000],
  'Como 1907': ['Stadio Sinigaglia', 'Como', 'Como', 45.8139, 9.0722, 13000],
  'Frosinone Calcio': ['Stadio Stirpe', 'Frosinone', 'Frosinone', 41.6347, 13.3215, 16000],
  'Genoa CFC': ['Stadio Ferraris', 'Marassi', 'Genova', 44.4164, 8.9525, 33000],
  'Juventus FC': ['Allianz Stadium', 'Vallette', 'Torino', 45.1096, 7.6413, 41000],
  'Parma Calcio 1913': ['Stadio Tardini', 'Parma', 'Parma', 44.7949, 10.3384, 22000],
  'SSC Napoli': ['Stadio Maradona', 'Fuorigrotta', 'Napoli', 40.8279, 14.1931, 54000],
  'Torino FC': ['Stadio Olimpico Grande Torino', 'Santa Rita', 'Torino', 45.0418, 7.6500, 28000],
  'US Lecce': ['Stadio Via del Mare', 'Lecce', 'Lecce', 40.3656, 18.2087, 31000],
  'US Sassuolo Calcio': ['Mapei Stadium', 'Reggio Emilia', 'Reggio Emilia', 44.7148, 10.6497, 21000],
  'Udinese Calcio': ['Bluenergy Stadium', 'Udine', 'Udine', 46.0817, 13.2002, 25000],
  'Venezia FC': ['Stadio Penzo', 'Sant\'Elena', 'Venezia', 45.4277, 12.3638, 11000],
};
const short = n => n.replace(/^(AC|AS|SS|SSC|ACF|FC|US|SSD)\s+/, '').replace(/\s+(FC|BC|CFC|Calcio|\d{4})(\s+\d{4})?$/g, '').replace('Internazionale Milano', 'Inter').trim();
async function serieA() {
  const y = today.getMonth() >= 6 ? today.getFullYear() : today.getFullYear() - 1;
  const season = `${y}-${String(y + 1).slice(2)}`;
  const r = await fetch(`https://raw.githubusercontent.com/openfootball/football.json/master/${season}/it.1.json`);
  if (!r.ok) throw new Error('openfootball ' + r.status);
  const j = await r.json();
  return j.matches.filter(m => m.date >= from && m.date <= to && STADIUMS[m.team1]).map(m => {
    const [venue, zone, cityName, lat, lng, people] = STADIUMS[m.team1];
    return ev({
      id: `sa-${m.date}-${short(m.team1)}`.toLowerCase().replace(/[^a-z0-9-]/g, ''),
      title: `${short(m.team1)} - ${short(m.team2)}`, venue, zone, cityName, lat, lng, people,
      date: m.date, hour: m.time ? +m.time.slice(0, 2) : null, cat: 'sport', source: 'Serie A',
      link: 'https://www.legaseriea.it/it/serie-a/calendario-e-risultati',
    });
  });
}

/* ---------- 2. Super League svizzera (ESPN) ---------- */
const CH_STADIUMS = [
  [/basel/i, 'St. Jakob-Park', 'St. Jakob', 'Basilea', 47.5416, 7.6200, 38000],
  [/young boys|bern/i, 'Stadion Wankdorf', 'Wankdorf', 'Berna', 46.9631, 7.4646, 32000],
  [/servette|gen[eè]v/i, 'Stade de Genève', 'Lancy', 'Ginevra', 46.1774, 6.1275, 30000],
  [/lugano/i, 'Stadio di Cornaredo', 'Cornaredo', 'Lugano', 46.0236, 8.9603, 6000],
  [/grasshopper|z[uü]rich/i, 'Letzigrund', 'Altstetten', 'Zurigo', 47.3828, 8.5040, 26000],
  [/gallen/i, 'Kybunpark', 'Winkeln', 'San Gallo', 47.4084, 9.3062, 19000],
  [/luzern|lucerne/i, 'Swissporarena', 'Allmend', 'Lucerna', 47.0326, 8.3069, 16000],
  [/lausanne/i, 'Stade de la Tuilière', 'Blécherette', 'Losanna', 46.5655, 6.6253, 12000],
  [/sion/i, 'Stade de Tourbillon', 'Sion', 'Sion', 46.2345, 7.3730, 14000],
  [/winterthur/i, 'Schützenwiese', 'Winterthur', 'Winterthur', 47.5076, 8.7185, 8500],
  [/thun/i, 'Stockhorn Arena', 'Thun', 'Thun', 46.7413, 7.6283, 10000],
  [/aarau/i, 'Brügglifeld', 'Aarau', 'Aarau', 47.3962, 8.0570, 8000],
  [/vaduz/i, 'Rheinpark Stadion', 'Vaduz', 'Vaduz', 47.1405, 9.5108, 7500],
  [/yverdon/i, 'Stade Municipal', 'Yverdon', 'Yverdon', 46.7730, 6.6390, 6000],
];
// ora locale svizzera (stesso fuso dell'Italia) da una data ISO in UTC
const localParts = isoUtc => {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false });
  const p = Object.fromEntries(f.formatToParts(new Date(isoUtc)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour % 24 };
};
async function espnScoreboard(league) {
  // ESPN accetta intervalli di date brevi: provo a blocchi di 7 giorni, poi giorno per giorno
  const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');
  const base = `https://site.api.espn.com/apis/site/v2/sports/soccer/${league}/scoreboard`;
  const events = new Map(); let ok = 0, last = '';
  for (let t = new Date(from); iso(t) <= to; t = new Date(t.getTime() + 7 * 86400000)) {
    const end = new Date(Math.min(t.getTime() + 6 * 86400000, new Date(to).getTime()));
    let r = await fetch(`${base}?dates=${ymd(t)}-${ymd(end)}`);
    if (!r.ok) { // ripiego: un giorno alla volta
      for (let d = new Date(t); d <= end; d = new Date(d.getTime() + 86400000)) {
        const rd = await fetch(`${base}?dates=${ymd(d)}`);
        if (!rd.ok) { last = 'espn ' + rd.status; continue; }
        ok++; for (const e of (await rd.json()).events || []) events.set(e.id, e);
      }
      continue;
    }
    ok++; for (const e of (await r.json()).events || []) events.set(e.id, e);
  }
  if (!ok) throw new Error(last || 'espn non raggiungibile');
  return [...events.values()];
}
async function swissLeague() {
  const j = { events: await espnScoreboard('sui.1') };
  diag.swissLeagueRaw = j.events.length;
  if (j.events[0]) diag.swissSample = `${j.events[0].date} ${j.events[0].name}`;
  const out = [];
  for (const e of j.events || []) {
    const c = (e.competitions || [])[0] || {};
    const home = (c.competitors || []).find(x => x.homeAway === 'home'), away = (c.competitors || []).find(x => x.homeAway === 'away');
    if (!home || !away) continue;
    const hn = home.team.shortDisplayName || home.team.displayName, an = away.team.shortDisplayName || away.team.displayName;
    const st = CH_STADIUMS.find(([re]) => re.test(home.team.displayName));
    if (!st) continue;
    const [, venue, zone, cityName, lat, lng, people] = st;
    const { date, hour } = localParts(e.date);
    out.push(ev({ id: 'ch-' + e.id, title: `${hn} - ${an}`, venue: (c.venue && c.venue.fullName) || venue, zone, cityName, lat, lng, people, date, hour, cat: 'sport', source: 'Super League', link: 'https://www.sfl.ch/' }));
  }
  return out;
}

/* ---------- 3. Ticketmaster (Italia + Svizzera) ---------- */
// Capienza stimata dal tipo di luogo, quando non la conosciamo
function capacity(name) {
  const n = name.toLowerCase();
  if (/stadi|stadium|ippodromo|circo massimo|autodromo|parco|visarno|rcf arena|campovolo/.test(n)) return 40000;
  if (/forum|arena|palazzo dello sport|palasport|pala|unipol|inalpi|mediolanum|palaeur|eur|nelson mandela|hallenstadion|halle|patinoire|kongresshaus|samsung hall|st\. jakobshalle/.test(n)) return 12000;
  if (/teatro|auditorium|alcatraz|fabrique|atlantico|estragon|obihall/.test(n)) return 2000;
  return 600;
}
async function ticketmaster() {
  const key = process.env.TM_API_KEY;
  if (!key) { console.log('TM_API_KEY assente: salto Ticketmaster'); return []; }
  const out = [];
  for (const country of COUNTRIES) for (let page = 0; page < 5; page++) {
    const u = new URL('https://app.ticketmaster.com/discovery/v2/events.json');
    Object.entries({ apikey: key, countryCode: country, size: 200, page, sort: 'date,asc', startDateTime: from + 'T00:00:00Z', endDateTime: to + 'T23:59:59Z' }).forEach(([k, v]) => u.searchParams.set(k, v));
    const r = await fetch(u);
    if (!r.ok) { console.log('Ticketmaster', r.status); break; }
    const j = await r.json();
    for (const e of (j._embedded && j._embedded.events) || []) {
      const v = e._embedded && e._embedded.venues && e._embedded.venues[0];
      if (!v || !v.location) continue;
      const lat = +v.location.latitude, lng = +v.location.longitude;
      const seg = ((e.classifications || [])[0] || {}).segment || {};
      const att = ((e._embedded.attractions || [])[0] || {}).name || '';
      const t = (e.dates && e.dates.start) || {};
      out.push(ev({
        id: 'tm-' + e.id, title: e.name, venue: v.name, zone: (v.city && v.city.name) || '', cityName: (v.city && v.city.name) || '',
        lat, lng, people: capacity(v.name), date: t.localDate, hour: t.localTime ? +t.localTime.slice(0, 2) : null,
        artist: att, cat: /sport/i.test(seg.name) ? 'sport' : /music/i.test(seg.name) ? 'musica' : 'cultura',
        link: e.url || '', source: 'Ticketmaster',
      }));
    }
    if (!j.page || page >= j.page.totalPages - 1) break;
  }
  return out;
}

/* ---------- 4. Eventi inseriti a mano ---------- */
async function curated() {
  try {
    const list = JSON.parse(await readFile(new URL('../data/curated.json', import.meta.url), 'utf8')).events || [];
    return list.filter(e => e.date >= from && e.date <= to).map(e => ev({ source: 'WEplans', ...e }));
  } catch (e) { return []; }
}

const sources = { serieA, swissLeague, ticketmaster, curated };
const all = [], report = {}, diag = {};
for (const [name, fn] of Object.entries(sources)) {
  try { const r = await fn(); all.push(...r); report[name] = r.length; }
  catch (e) { report[name] = 'errore: ' + e.message; }
}
// stesso luogo, stesso giorno, stesso titolo: un solo evento
const seen = new Set();
const events = all.filter(e => e.date && Number.isFinite(e.lat) && Number.isFinite(e.lng))
  .filter(e => { const k = `${e.date}|${e.venue}|${e.title}`.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
  .sort((a, b) => a.date.localeCompare(b.date) || (a.hour ?? 99) - (b.hour ?? 99));
await writeFile(new URL('../data/events.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), from, to, sources: report, diag, events }, null, 1) + '\n');
console.log('Eventi scritti:', events.length, report);
