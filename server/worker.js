// WE/PLAN/S: servizio per inviti "guest-first" e voti condivisi (Cloudflare Workers + D1).
// Chi ha il link di uno spazio o di un Plan entra senza registrarsi: gli id sono segreti casuali di 128 bit.
import { eventsApi, eventsPage } from './eventi.js';
const APK = 'https://github.com/wolve666/WEplans/releases/latest/download/weplans.apk';
const OG = 'https://raw.githubusercontent.com/wolve666/WEplans/main/store/og.png'; // anteprima WhatsApp 1200x630
const MAX = { members: 20, items: 200, ops: 60, body: 100000, data: 4000, dates: 5 };
const KEEP_DAYS = 180; // uno spazio mai aperto per 180 giorni viene cancellato

const ID = /^[A-Za-z0-9_-]{22}$/, MID = /^[A-Za-z0-9_-]{6,24}$/;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '86400' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS } });
class Bad extends Error { constructor(m, s = 400) { super(m); this.status = s; } }
const need = (ok, m, s) => { if (!ok) throw new Bad(m, s); };
const str = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = v == null || v === '' ? NaN : Number(v); return Number.isFinite(n) ? n : null; };

const cleanDate = d => ({ date: /^\d{4}-\d\d-\d\d$/.test(d.date) ? d.date : '', time: /^\d\d:\d\d$/.test(d.time) ? d.time : '', radar: d.radar && typeof d.radar === 'object' ? { level: ['ok', 'warn', 'stop', 'unk'].includes(d.radar.level) ? d.radar.level : 'unk', text: str(d.radar.text, 200) } : null });
/** Tiene solo i campi previsti, con lunghezze massime. */
function cleanItem(type, d) {
  d = d && typeof d === 'object' ? d : {};
  if (type === 'plan') {
    const o = { title: str(d.title, 90), note: str(d.note, 400), emoji: str(d.emoji, 8), ...cleanDate(d), place: str(d.place, 90), spot: str(d.spot, 30), lat: num(d.lat), lng: num(d.lng) };
    const dates = (Array.isArray(d.dates) ? d.dates : []).slice(0, MAX.dates).filter(x => x && typeof x === 'object').map(cleanDate).filter(x => x.date);
    if (dates.length > 1) o.dates = dates;
    need(o.title, 'titolo mancante'); return o;
  }
  const o = { title: str(d.title, 120), options: (Array.isArray(d.options) ? d.options : []).slice(0, 4).map(x => str(x, 60)).filter(Boolean) };
  need(o.title && o.options.length >= 2, 'sondaggio incompleto'); return o;
}

/* Plan con più date: `dates` è l'elenco e `picks` ha una cifra per data ("1" sì, "0" no, "2" forse, "-" non ha risposto).
   L'app fino alla 1.0.2 conosce una data sola: in date/time/radar/votes trova quella in testa, con i voti dati a quella. */
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format();
/** La data in testa: la prima che va bene a tutti, altrimenti senza "no", con più sì, più forse, la più vicina. Stessa regola in www/js/we.js (leadDate). */
function leadDate(p, members) {
  const t = today(), c = p.dates.map((d, i) => {
    const n = k => members.filter(m => (p.picks[m.id] || '')[i] === k).length;
    return { i, all: members.length > 1 && n('1') === members.length, k: [d.date < t ? 1 : 0, n('0') ? 1 : 0, -n('1'), n('0'), -n('2'), i] };
  });
  return (c.find(x => x.all) || c.sort((a, b) => a.k.map((v, j) => v - b.k[j]).find(Boolean) || 0)[0]).i;
}
function flat(p, members) {
  if (!p.dates) { delete p.picks; return p; }
  const i = leadDate(p, members); Object.assign(p, p.dates[i], { votes: {} });
  for (const [m, x] of Object.entries(p.picks)) if (x[i] !== '-') p.votes[m] = +x[i];
  return p;
}

async function state(db, id) {
  const [s, m, i, v] = await db.batch([
    db.prepare('SELECT id,name,kind,at FROM space WHERE id=?').bind(id),
    db.prepare('SELECT id,name FROM member WHERE space=? ORDER BY at,id').bind(id),
    db.prepare('SELECT id,type,data,by,at,ends FROM item WHERE space=? ORDER BY at DESC').bind(id),
    db.prepare('SELECT v.item,v.member,v.val,v.picks FROM vote v JOIN item i ON i.id=v.item WHERE i.space=?').bind(id),
  ]);
  if (!s.results[0]) return null;
  const votes = {}, picks = {};
  for (const x of v.results) { (votes[x.item] ||= {})[x.member] = x.val; if (x.picks) (picks[x.item] ||= {})[x.member] = x.picks; }
  return { ...s.results[0], now: Date.now(), members: m.results, items: i.results.map(({ data, ...x }) => flat({ ...x, ...JSON.parse(data), votes: votes[x.id] || {}, picks: picks[x.id] || {} }, m.results)) };
}

/** Un voto vale solo se il membro fa parte dello spazio, il valore è valido e il sondaggio è ancora aperto. */
async function voteStmt(db, space, itemId, member, val, picks, now) {
  need(ID.test(itemId) && MID.test(member), 'voto non valido');
  const it = await db.prepare('SELECT type,data,ends FROM item WHERE id=? AND space=?').bind(itemId, space).first();
  if (!it) return null; // proposta già cancellata: il voto non serve più
  const d = JSON.parse(it.data), n = it.type === 'poll' ? d.options.length : 3; // Plan: 0 no, 1 sì, 2 forse
  if (d.dates && picks != null) {
    need(typeof picks === 'string' && picks.length === d.dates.length && /^[012-]*[012][012-]*$/.test(picks), 'voto non valido');
    val = picks.includes('1') ? 1 : picks.includes('2') ? 2 : 0;
  } else {
    need(Number.isInteger(val) && val >= 0 && val < n, 'voto non valido'); picks = null;
    if (d.dates) { // app vecchia: il voto vale per l'unica data che mostra, quella in testa
      const p = (await state(db, space)).items.find(x => x.id === itemId), i = p.dates.findIndex(x => x.date === p.date && x.time === p.time), a = [...(p.picks[member] || '-'.repeat(p.dates.length))];
      a[i] = String(val); picks = a.join('');
    }
  }
  if (it.ends && it.ends <= now) return null;
  return db.prepare('INSERT INTO vote(item,member,val,picks,at) SELECT ?1,?2,?3,?6,?4 WHERE EXISTS(SELECT 1 FROM member WHERE space=?5 AND id=?2) ON CONFLICT(item,member) DO UPDATE SET val=excluded.val,picks=excluded.picks,at=excluded.at').bind(itemId, member, val, now, space, picks);
}

async function body(req) {
  const t = await req.text(); need(t.length <= MAX.body, 'troppo grande', 413);
  try { const j = JSON.parse(t); need(j && typeof j === 'object', 'formato'); return j; } catch (e) { throw e instanceof Bad ? e : new Bad('formato'); }
}

async function applyOps(db, id, ops) {
  need(Array.isArray(ops) && ops.length <= MAX.ops, 'operazioni non valide');
  const now = Date.now(); let k = 0;
  // In ordine, una alla volta: ogni operazione è ripetibile senza effetti doppi (l'app ritenta se cade la rete)
  for (const o of ops) {
    need(o && typeof o === 'object', 'operazione non valida');
    if (o.t === 'space') {
      need(['couple', 'group'].includes(o.kind) && str(o.name, 40), 'spazio non valido');
      await db.prepare('INSERT INTO space(id,name,kind,at,seen) VALUES(?1,?2,?3,?4,?4) ON CONFLICT(id) DO UPDATE SET name=excluded.name').bind(id, str(o.name, 40), o.kind, now).run();
      continue;
    }
    const s = await db.prepare('SELECT kind,(SELECT count(*) FROM member WHERE space=space.id) m,(SELECT count(*) FROM item WHERE space=space.id) i FROM space WHERE id=?').bind(id).first();
    need(s, 'spazio inesistente', 404);
    if (o.t === 'member') {
      need(MID.test(o.id) && str(o.name, 30), 'membro non valido');
      const has = await db.prepare('SELECT 1 FROM member WHERE space=? AND id=?').bind(id, o.id).first();
      need(has || s.m < (s.kind === 'couple' ? 2 : MAX.members), 'spazio al completo', 409);
      await db.prepare('INSERT INTO member(space,id,name,at) VALUES(?,?,?,?) ON CONFLICT(space,id) DO UPDATE SET name=excluded.name').bind(id, o.id, str(o.name, 30), now + k++).run();
    } else if (o.t === 'unmember') {
      await db.batch([
        db.prepare('DELETE FROM vote WHERE member=? AND item IN (SELECT id FROM item WHERE space=?)').bind(str(o.id, 24), id),
        db.prepare('DELETE FROM member WHERE space=? AND id=?').bind(id, str(o.id, 24)),
      ]);
    } else if (o.t === 'item') {
      need(ID.test(o.id) && ['plan', 'poll'].includes(o.type) && MID.test(o.by), 'proposta non valida');
      const old = await db.prepare('SELECT space,data FROM item WHERE id=?').bind(o.id).first();
      need(!old || old.space === id, 'proposta non valida', 409);
      const d = cleanItem(o.type, o.data);
      if (old && o.type === 'plan') { // le date non cambiano dopo il lancio, altrimenti i voti non corrisponderebbero più: si aggiorna solo il semaforo
        const was = JSON.parse(old.data).dates, src = d.dates || [d]; delete d.dates;
        if (was) { d.dates = was.map(x => ({ ...x, radar: (src.find(y => y.date === x.date && y.time === x.time) || x).radar })); Object.assign(d, d.dates[0]); }
      }
      const data = JSON.stringify(d); need(data.length <= MAX.data, 'troppo lungo');
      need(old || s.i < MAX.items, 'troppe proposte', 409);
      const ends = o.type === 'poll' ? Math.min(Math.max(num(o.ends) || 0, now - 86400000), now + 8 * 86400000) : null;
      // un sondaggio già lanciato non cambia più; un Plan può aggiornare solo i dati (es. semaforo)
      await db.prepare("INSERT INTO item(id,space,type,data,by,at,ends) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE item.type='plan'").bind(o.id, id, o.type, data, o.by, Math.min(num(o.at) || now, now), ends).run();
    } else if (o.t === 'vote') {
      const q = await voteStmt(db, id, o.item, o.member, o.val, o.picks, now); if (q) await q.run();
    } else if (o.t === 'del') {
      await db.batch([
        db.prepare('DELETE FROM vote WHERE item IN (SELECT id FROM item WHERE id=? AND space=?)').bind(str(o.id, 24), id),
        db.prepare('DELETE FROM item WHERE id=? AND space=?').bind(str(o.id, 24), id),
      ]);
    } else throw new Bad('operazione sconosciuta');
  }
  await db.prepare('UPDATE space SET seen=? WHERE id=?').bind(now, id).run();
}
const wipe = (db, where, arg) => db.batch([
  db.prepare(`DELETE FROM vote WHERE item IN (SELECT id FROM item WHERE space IN (SELECT id FROM space WHERE ${where}))`).bind(arg),
  db.prepare(`DELETE FROM item WHERE space IN (SELECT id FROM space WHERE ${where})`).bind(arg),
  db.prepare(`DELETE FROM member WHERE space IN (SELECT id FROM space WHERE ${where})`).bind(arg),
  db.prepare(`DELETE FROM space WHERE ${where}`).bind(arg),
]);

async function api(req, db, p) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (p[1] === 's' && ID.test(p[2] || '')) {
    if (req.method === 'POST') await applyOps(db, p[2], (await body(req)).ops);
    else if (req.method === 'DELETE') { await wipe(db, 'id=?', p[2]); return json({ ok: true }); }
    const s = await state(db, p[2]); need(s, 'spazio inesistente', 404); return json(s);
  }
  if (p[1] === 'p' && ID.test(p[2] || '')) {
    const it = await db.prepare('SELECT space FROM item WHERE id=?').bind(p[2]).first(); need(it, 'proposta inesistente', 404);
    if (req.method === 'POST') {
      // voto dell'ospite: sceglie chi è tra i membri già presenti, oppure entra con un nome nuovo
      const b = await body(req); const ops = [];
      need(MID.test(b.member || ''), 'nome mancante');
      if (b.name) ops.push({ t: 'member', id: b.member, name: b.name });
      ops.push({ t: 'vote', item: p[2], member: b.member, val: b.val, picks: b.picks });
      await applyOps(db, it.space, ops);
    }
    return json(await state(db, it.space));
  }
  return eventsApi(req, db, p, { json, need, str, num, body });
}

/* ---------- Pagine per chi apre il link da WhatsApp ---------- */
const FONT = '"Plus Jakarta Sans",Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
const CSS = `*{box-sizing:border-box}body{margin:0;min-height:100vh;font:16px/1.45 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f7fafa;color:#17343b}
header{background:linear-gradient(160deg,#1f4650,#17343b 60%);color:#fff;padding:26px 20px 92px;text-align:center}
.logo{height:46px;width:auto;color:#fff}header p{margin:14px 0 0;opacity:.85}
main{max-width:460px;margin:-66px auto 0;padding:0 16px 40px}
.card{background:#fff;border:1px solid #e2ecee;border-radius:24px;padding:22px;box-shadow:0 26px 50px -26px rgba(23,52,59,.5)}
.e{font-size:44px;line-height:1}h1{font:800 25px/1.15 ${FONT};margin:10px 0 6px;overflow-wrap:anywhere}.m{color:#5b747a;margin:0 0 4px;overflow-wrap:anywhere}
.radar{display:flex;gap:12px;align-items:center;margin:16px 0 0;padding:12px 14px;border-radius:16px;font-size:14.5px}.radar b{display:block}
.dot{width:16px;height:16px;border-radius:50%;flex:none}.ok{background:#def3e9}.ok .dot{background:#2e9e6b}.warn{background:#fdf2d3}.warn .dot{background:#f0b429}.stop{background:#fce6e6}.stop .dot{background:#d9383a}.unk{background:#eaf2f3}.unk .dot{background:#8fa6ab}
h2{font:700 17px/1.2 ${FONT};margin:22px 0 10px}.chips{display:flex;flex-wrap:wrap;gap:8px}
button,.btn{font:700 16px/1.2 Inter,system-ui,sans-serif;border:0;border-radius:16px;padding:15px 18px;cursor:pointer;color:#17343b;background:#eaf2f3;text-decoration:none;display:block;text-align:center;width:100%}
.chips button{width:auto;padding:10px 15px;font-size:15px;border:1.5px solid #e2ecee;background:#fff}.chips button.on{background:#17343b;color:#fff;border-color:#17343b}
input{font:600 16px Inter,system-ui,sans-serif;width:100%;padding:13px 14px;border-radius:14px;border:1.5px solid #cfe0e3;margin-top:10px;color:#17343b;background:#fff}
.two{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:18px}.two button{padding:15px 8px}.two .on,.tri .on{outline:2.5px solid #17343b}
.dt{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #e2ecee}.dt .g{flex:1;min-width:0}.dt b,.dt small{display:block}.dt small .dot{display:inline-block;width:9px;height:9px;margin-right:5px;background:#8fa6ab}.dt .dot.ok{background:#2e9e6b}.dt .dot.warn{background:#f0b429}.dt .dot.stop{background:#d9383a}
.tri{display:flex;gap:5px;flex:none}.tri button{width:auto;min-width:48px;min-height:48px;padding:8px 7px;font-size:14px;border-radius:13px}.tri .y.on{background:#def3e9;color:#1f7a50}.tri .f.on{background:#fdf2d3;color:#7a5400}.tri .n.on{background:#fce6e6;color:#b8272a}.go{margin-top:14px}.yes{background:#ef8879}.opt{margin-top:8px;position:relative;overflow:hidden;text-align:left}.opt i{position:absolute;inset:0 auto 0 0;background:#85ced1;opacity:.55}.opt span{position:relative;display:flex;justify-content:space-between;gap:10px}.opt.on{outline:2.5px solid #17343b}
.done{text-align:center;padding:14px 0 0}.done b{font:800 22px ${FONT};display:block}.app{margin-top:16px}.app p{color:#5b747a;font-size:14px;margin:0 0 12px}.app .dl{margin:12px 0 0;text-align:center}a{color:#1d7a81}a.btn{color:#17343b}.err{color:#b32a2c;font-weight:600;min-height:1.4em;margin:10px 0 0}small{color:#5b747a}
button:disabled{opacity:.6}:focus-visible{outline:3px solid #85ced1;outline-offset:2px}`;
const LOGO = `<svg class="logo" viewBox="64 58 442 209" role="img" aria-label="WE/PLAN/S"><path fill="currentColor" d="M87.1 142 65.2 58.6H84L100.5 128.4H95.5L112.8 58.6H130.8L148.1 128.4H143.1L159.5 58.6H178.4L156.5 142H136.4L118.9 74.8H124.7L107.2 142Z M190 142V58.6H246.1V73.7H207.3V92.6H243.8V107.7H207.3V126.9H246.1V142Z M71.4 252V168.6H103.4Q112 168.6 118.7 171.6Q125.4 174.6 129.2 180.5Q133 186.5 133 195.2Q133 203.7 129.1 209.7Q125.3 215.6 118.6 218.7Q111.9 221.8 103.4 221.8H88.8V252ZM88.8 206.6H103.5Q107.2 206.6 109.9 205.2Q112.6 203.7 114.1 201.2Q115.6 198.6 115.6 195.2Q115.6 191.7 114.1 189.2Q112.6 186.6 109.9 185.1Q107.2 183.7 103.5 183.7H88.8Z M147.1 252V168.6H164.4V236.9H199.7V252Z M205.2 252 233.4 168.6H256.5L284.7 252H265.8L260.2 235H229.6L224 252ZM234.4 219.9H255.4L242.6 180.4H247.3Z M296.3 252V168.6H309.7L354.5 227.6L347.3 229.3V168.6H364.6V252H351.2L307.2 192.5L313.7 190.8V252Z M475.4 253.3Q467.5 253.3 460.6 250.5Q453.8 247.6 448.8 242.4Q443.8 237.1 441.3 229.9L455.5 223.6Q458.7 230.4 464.2 234.3Q469.8 238.2 476.5 238.2Q480.1 238.2 482.6 237.1Q485.2 236 486.7 234Q488.1 232.1 488.1 229.4Q488.1 226.5 486.3 224.4Q484.6 222.3 480.7 221.1L464.4 215.7Q454.4 212.5 449.4 206.5Q444.3 200.5 444.3 192.1Q444.3 184.7 448 179.1Q451.6 173.5 458.2 170.4Q464.7 167.2 473.2 167.2Q480.7 167.2 487.1 169.8Q493.5 172.4 498.2 177.1Q502.8 181.8 505.2 188.4L491 194.8Q488.7 188.9 484 185.6Q479.3 182.3 473.2 182.3Q469.8 182.3 467.1 183.5Q464.4 184.6 462.9 186.6Q461.5 188.7 461.5 191.4Q461.5 194.3 463.4 196.5Q465.3 198.7 469.1 199.9L485.1 205.1Q495.2 208.3 500.2 214.1Q505.2 220 505.2 228.4Q505.2 235.6 501.4 241.3Q497.5 247 490.9 250.2Q484.2 253.3 475.4 253.3Z"/><path fill="#85CED1" d="M253.8 155.4 290.8 63H308.9L271.9 155.4Z"/><path fill="#EF8879" d="M377.3 265.4 414.2 173H432.4L395.4 265.4Z"/></svg>`;
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'], GG = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const day = s => { if (!s) return ''; const d = new Date(s + 'T12:00:00Z'); return `${GG[d.getUTCDay()]} ${d.getUTCDate()} ${MESI[d.getUTCMonth()]}`; };
const LV = { ok: 'Via libera', warn: 'Occhio', stop: 'Caos in vista', unk: 'Da verificare' };
function page({ title, desc, body, script = '', css = '', icon = 'data:,', csp = {}, referrer = 'no-referrer' }) {
  const n = crypto.randomUUID().replace(/-/g, '');
  return new Response(`<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="robots" content="noindex"><meta name="theme-color" content="#17343b"><meta name="description" content="${esc(desc)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:site_name" content="WE/PLAN/S"><meta property="og:image" content="${OG}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><link rel="icon" href="${icon}"><style nonce="${n}">${CSS}${css}</style></head><body>${body}${script ? `<script nonce="${n}">${script}</script>` : ''}</body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': referrer, 'x-content-type-options': 'nosniff', 'content-security-policy': `default-src 'none'; style-src 'nonce-${n}'; script-src 'nonce-${n}'; connect-src ${csp.connect || "'self'"}; img-src data: ${csp.img || ''}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` } });
}
const appBox = path => `<div class="card app"><p>Con l'app proponete, votate con uno swipe e il Radar Caos vi avvisa di scioperi ed eventi. Per ora è una versione di prova per Android.</p><a class="btn" href="intent://${path}#Intent;scheme=weplans;package=app.weplans;S.browser_fallback_url=${encodeURIComponent(APK)};end">Apri in WE/PLAN/S</a><p class="dl"><a href="${APK}">Scarica l'app per Android</a></p></div>`;
const head = p => `<header>${LOGO}<p>${p}</p></header>`;
const gone = () => { const r = page({ title: 'WE/PLAN/S', desc: 'Vivi il weekend, salta il caos.', body: head('Vivi il weekend, salta il caos.') + '<main><div class="card"><div class="e">🧭</div><h1>Questo invito non c\'è più</h1><p class="m">Forse è stato cancellato. Chiedi un link nuovo a chi te l\'ha mandato.</p></div></main>' }); return new Response(r.body, { status: 404, headers: r.headers }); };

const CLIENT = `const D=JSON.parse(document.getElementById('d').textContent),$=s=>document.querySelector(s);let S=D.state,me=null,nu=false,dr=null;
const K='wp:'+S.id;try{const x=JSON.parse(localStorage.getItem(K));if(x&&S.members.some(m=>m.id===x))me=x}catch(e){}
const it=()=>S.items.find(x=>x.id===D.item);
const E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const rid=()=>[...crypto.getRandomValues(new Uint8Array(9))].map(b=>'abcdefghijklmnopqrstuvwxyz012345'[b&31]).join('');
const fmt=s=>new Date(s+'T12:00:00Z').toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
const full=()=>S.members.length>=(S.kind==='couple'?2:20);
function draw(){const p=it(),v=$('#v');if(!p){v.replaceChildren(E('p','m','Questa proposta è stata cancellata.'));return}
 const mine=me?p.votes[me]:undefined,closed=p.type==='poll'&&p.ends<=Date.now()+D.skew;v.replaceChildren();
 if(!closed){v.append(E('h2','','Chi sei?'));const c=E('div','chips');S.members.forEach(m=>{const b=E('button',me===m.id&&!nu?'on':'',m.name);b.onclick=()=>{me=m.id;nu=false;dr=null;draw()};c.append(b)});
 if(!full()){const b=E('button',nu?'on':'','Un altro nome');b.onclick=()=>{nu=true;me=null;dr=null;draw();$('#n').focus()};c.append(b)}v.append(c);
 if(nu){const i=E('input');i.id='n';i.maxLength=30;i.placeholder='Il tuo nome';i.setAttribute('aria-label','Il tuo nome');v.append(i)}}
 if(p.type==='plan'){const T=[[0,'No','n'],[2,'Forse','f'],[1,'Sì','y']],nm=p.dates?p.dates.length:0,nw=new Date(),td=nw.getFullYear()+'-'+String(nw.getMonth()+1).padStart(2,'0')+'-'+String(nw.getDate()).padStart(2,'0'),pk=me&&nm?p.picks[me]:'';
  if(nm){dr=dr||[...(pk||'-'.repeat(nm))];v.append(E('h2','','Quando ci sei?'));let go;const ok=()=>p.dates.every((d,i)=>d.date<td||dr[i]!=='-');
   p.dates.forEach((d,i)=>{const r=E('div','dt'),g=E('div','g'),l=fmt(d.date),sm=E('small'),q=E('div','tri'),L={ok:'Via libera',warn:'Occhio',stop:'Caos in vista'}[d.radar&&d.radar.level]||'Da verificare';sm.append(E('span','dot '+(d.radar?d.radar.level:'')),L);if(d.radar)sm.title=d.radar.text;g.append(E('b','',l));if(d.time)g.append(E('small','','ore '+d.time));g.append(sm);r.append(g);
    if(d.date<td)r.append(E('small','','Passata'));else{q.setAttribute('role','group');q.setAttribute('aria-label',l);T.forEach(([x,t,c])=>{const b=E('button',c+(dr[i]===String(x)?' on':''),t);b.setAttribute('aria-pressed',dr[i]===String(x));b.onclick=()=>{dr[i]=String(x);[...q.children].forEach(o=>{const h=o===b;o.classList.toggle('on',h);o.setAttribute('aria-pressed',h)});go.disabled=!ok()};q.append(b)});r.append(q)}v.append(r)});
   go=E('button','yes go',pk?'Aggiorna il voto':'Invia il voto');go.disabled=!ok();go.onclick=()=>send(null,dr.join(''));v.append(go)}
  else{const w=E('div','two');T.forEach(([x,t])=>{const b=E('button',(x===1?'yes':'')+(mine===x?' on':''),t);b.setAttribute('aria-pressed',mine===x);b.onclick=()=>send(x);w.append(b)});v.append(w)}
  if(nm?pk:mine!==undefined){const all=S.members.length>1&&S.members.every(m=>p.votes[m.id]===1),d=E('div','done');d.append(E('b','',all?'È un Match! 🎉':nm?'Voto salvato ✓':mine===1?'Ci stai! ✓':mine===2?'Sei in forse':'Hai detto no'),E('span','m',all?(nm?'Vi va bene a tutti '+fmt(p.date)+'.':'Ci state tutti: si parte.'):nm||mine===1?'Il Match scatta quando '+(nm?'una data va bene a tutti.':'ci state tutti.'):'Puoi cambiare idea quando vuoi.'));v.append(d)}}
 else{const n=p.options.map((_,i)=>Object.values(p.votes).filter(x=>x===i).length),t=n.reduce((a,b)=>a+b,0),w=n.indexOf(Math.max(...n));v.append(E('h2','',closed?(t?'Ha vinto: '+p.options[w]:'Scaduto senza voti'):'Vota'));
  p.options.forEach((o,i)=>{const b=E('button','opt'+(mine===i?' on':'')),bar=E('i'),s=E('span');bar.style.width=(t?n[i]/t*100:0)+'%';s.append(E('span','',o),E('span','',String(n[i])));b.append(bar,s);b.disabled=closed;b.onclick=()=>send(i);v.append(b)});
  if(!closed)v.append(E('p','m','Si chiude '+new Date(p.ends-D.skew).toLocaleString('it-IT',{weekday:'short',hour:'2-digit',minute:'2-digit'})+'. Vince la maggioranza.'))}
 const er=E('p','err');er.id='err';er.setAttribute('role','status');v.append(er)}
async function send(val,picks){let name;if(nu){name=$('#n').value.trim();if(!name){$('#err').textContent='Scrivi il tuo nome';$('#n').focus();return}me=me||rid()}
 if(!me){$('#err').textContent='Prima dicci chi sei';return}
 document.querySelectorAll('#v button').forEach(b=>b.disabled=true);
 try{const r=await fetch('/api/p/'+D.item,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({member:me,name,val,picks})});const j=await r.json();if(!r.ok)throw new Error(j.error);S=j;nu=false;dr=null;try{localStorage.setItem(K,JSON.stringify(me))}catch(e){}draw()}
 catch(e){const m=e.message==='spazio al completo'?'Lo spazio è al completo: scegli il tuo nome qui sopra':'Non sono riuscito a salvare, riprova';draw();$('#err').textContent=m}}
D.skew=D.state.now-Date.now();draw();`;

async function pages(url, db, p) {
  if (p[0] === 'p' && ID.test(p[1] || '')) {
    const row = await db.prepare('SELECT space FROM item WHERE id=?').bind(p[1]).first(); if (!row) return gone();
    const s = await state(db, row.space), it = s.items.find(x => x.id === p[1]); s.items = [it];
    const by = (s.members.find(m => m.id === it.by) || {}).name || 'Qualcuno';
    const more = it.dates && it.dates.map(d => day(d.date)), won = more && s.members.length > 1 && s.members.every(m => it.votes[m.id] === 1);
    const when = more && !won ? more.slice(0, -1).join(', ') + ' o ' + more.at(-1) : [day(it.date), it.time && 'ore ' + it.time].filter(Boolean).join(', '), rd = more ? null : it.radar;
    const top = it.type === 'plan'
      ? `<div class="e">${esc(it.emoji || '✨')}</div><h1>${esc(it.title)}</h1><p class="m">${esc([more && !won ? `${more.length} date tra cui scegliere` : when, it.place].filter(Boolean).join(' · '))}</p>${it.note ? `<p class="m">${esc(it.note)}</p>` : ''}${rd ? `<div class="radar ${rd.level}"><span class="dot"></span><div><b>Radar Caos: ${LV[rd.level]}</b>${esc(rd.text)}</div></div>` : ''}`
      : `<div class="e">⚡</div><h1>${esc(it.title)}</h1><p class="m">Flash Poll</p>`;
    return page({ title: it.type === 'plan' ? `${it.emoji || '✨'} ${it.title}` : `⚡ ${it.title}`, desc: it.type === 'plan' ? `${by} propone${when ? ': ' + when : ''}.${rd ? ` Radar Caos: ${LV[rd.level]}.` : ''} Ci stai?` : `${by} ha lanciato un Flash Poll: vota prima che scada.`,
      body: head(`${esc(by)} ${it.type === 'plan' ? 'ti propone un Plan' : 'ha lanciato un Flash Poll'} in <b>${esc(s.name)}</b>`) + `<main><div class="card">${top}<div id="v"></div><noscript>Attiva JavaScript per votare.</noscript></div>${appBox('p/' + p[1])}</main><script type="application/json" id="d">${JSON.stringify({ item: p[1], state: s }).replace(/</g, '\\u003c')}</script>`, script: CLIENT });
  }
  if (p[0] === 'w' && ID.test(p[1] || '')) {
    const s = await state(db, p[1]); if (!s) return gone();
    return page({ title: `Entra in "${s.name}" su WE/PLAN/S`, desc: 'Decidiamo il weekend con uno swipe, senza caos.', body: head('Ti hanno invitato nel loro WE') + `<main><div class="card"><div class="e">${s.kind === 'couple' ? '💞' : '🎉'}</div><h1>${esc(s.name)}</h1><p class="m">Ci sono già: ${esc(s.members.map(m => m.name).join(', '))}</p></div>${appBox('w/' + p[1])}</main>` });
  }
  if (p[0] === 'eventi' && !p[1]) return eventsPage(page, head);
  if (!p[0]) return page({ title: 'WE/PLAN/S', desc: 'Vivi il weekend, salta il caos.', body: head('Vivi il weekend, salta il caos.') + `<main><div class="card"><h1>Decidete con uno swipe</h1><p class="m">L'app per coppie e gruppi che trasforma le idee in piani e ti avvisa di scioperi ed eventi affollati.</p><p><a class="btn yes" href="${APK}">Scarica per Android</a></p></div></main>` });
  return gone();
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname.split('/').filter(Boolean);
    try {
      if (p[0] === 'api') return await api(req, env.DB, p);
      return await pages(url, env.DB, p);
    } catch (e) {
      if (e instanceof Bad) return json({ error: e.message }, e.status);
      console.error(e && e.stack || e); return json({ error: 'errore interno' }, 500);
    }
  },
  async scheduled(_, env) { await wipe(env.DB, 'seen<?', Date.now() - KEEP_DAYS * 86400000); },
};

