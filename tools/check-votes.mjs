// Prova il servizio inviti e voti in locale, con un database in memoria al posto di D1 (serve Node 22.13 o più recente).
//   node tools/check-votes.mjs           controlla le regole dei voti, anche con le richieste delle app fino alla 1.0.2
//   node tools/check-votes.mjs --serve   lo tiene acceso su http://127.0.0.1:8792 per provarlo con l'app o nel browser
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';

// server/ non ha un package.json: si dice a Node che i suoi file sono moduli
registerHooks({ load: (url, ctx, next) => /\/server\/\w+\.js$/.test(url) ? { format: 'module', shortCircuit: true, source: readFileSync(new URL(url)) } : next(url, ctx) });
const worker = (await import('../server/worker.js')).default;

const sql = new DatabaseSync(':memory:');
// la tabella com'era fino alla 1.0.2 più la modifica del README: si prova anche il passaggio
sql.exec(readFileSync(new URL('../server/schema.sql', import.meta.url), 'utf8').replace(' picks TEXT,', ''));
sql.exec('ALTER TABLE vote ADD COLUMN picks TEXT');
const stmt = (q, a = []) => ({
  bind: (...x) => stmt(q, x),
  // D1 numera i parametri (?1, ?2) come SQLite
  args: () => /\?\d/.test(q) ? [Object.fromEntries(a.map((v, i) => ['?' + (i + 1), v]))] : a,
  all() { return { results: sql.prepare(q).all(...this.args()).map(x => ({ ...x })) }; },
  async first() { return this.all().results[0] || null; },
  async run() { return sql.prepare(q).run(...this.args()); },
});
const DB = { prepare: q => stmt(q), batch: async l => l.map(x => x.all()) };
const call = (path, method = 'GET', body) => worker.fetch(new Request('http://127.0.0.1:8792' + path, { method, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) }), { DB });

if (process.argv.includes('--serve')) {
  createServer(async (q, r) => {
    let b = ''; for await (const c of q) b += c;
    const x = await call(q.url, q.method, b || undefined); r.writeHead(x.status, Object.fromEntries(x.headers)); r.end(await x.text());
  }).listen(8792, () => console.log('http://127.0.0.1:8792'));
} else {
  const id = c => c.repeat(22), S = '/api/s/' + id('s'), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const ops = async (...o) => { const r = await call(S, 'POST', { ops: o }); return { status: r.status, ...await r.json() }; };
  const item = (s, k) => s.items.find(x => x.id === id(k)), A = 'anna00', L = 'leo000', M = 'marta0';
  const plan = (k, data) => ({ t: 'item', id: id(k), type: 'plan', by: A, at: 1, data: { title: 'Terme', ...data } });
  const vote = (k, member, v) => ({ t: 'vote', item: id(k), member, ...(typeof v === 'string' ? { picks: v } : { val: v }) });
  const R = l => ({ level: l, text: 'x' }), D3 = [{ date: day(5), time: '20:00', radar: R('ok') }, { date: day(6), time: '', radar: R('warn') }, { date: day(12), time: '', radar: R('ok') }];
  let s = await ops({ t: 'space', name: 'Noi', kind: 'group' }, { t: 'member', id: A, name: 'Anna' }, { t: 'member', id: L, name: 'Leo' });

  // una data: sì, no, forse
  s = await ops(plan('a', { date: day(5) }), vote('a', A, 1), vote('a', L, 2)); assert.deepEqual(item(s, 'a').votes, { [A]: 1, [L]: 2 }); assert.equal(item(s, 'a').picks, undefined);
  assert.equal((await ops(vote('a', L, 3))).status, 400);
  // più date: in testa quella che va meglio, un "no" scarta solo la sua data
  s = await ops(plan('b', { date: D3[0].date, dates: D3 }), vote('b', A, '111')); assert.equal(item(s, 'b').date, D3[0].date);
  s = await ops(vote('b', L, '021')); assert.equal(item(s, 'b').date, D3[2].date); assert.deepEqual(item(s, 'b').votes, { [A]: 1, [L]: 1 }); assert.deepEqual(item(s, 'b').picks, { [A]: '111', [L]: '021' });
  s = await ops(vote('b', L, '020')); assert.equal(item(s, 'b').date, D3[1].date); assert.equal(item(s, 'b').votes[L], 2); assert.equal(item(s, 'b').radar.level, 'warn');
  s = await ops(vote('b', L, '000')); assert.equal(item(s, 'b').votes[L], 0);
  for (const bad of ['11', '1111', '---', '1x1', 7]) assert.equal((await ops({ t: 'vote', item: id('b'), member: L, picks: bad })).status, 400);
  // app vecchia: vota la data in testa, un suo "Passo" lascia vive le altre
  s = await ops(plan('c', { dates: D3 }), vote('c', A, '111'), vote('c', L, 0)); assert.deepEqual(item(s, 'c').picks[L], '0--'); assert.equal(item(s, 'c').date, D3[1].date); assert.equal(item(s, 'c').votes[L], undefined);
  s = await ops(vote('c', L, 1)); assert.equal(item(s, 'c').picks[L], '01-'); assert.deepEqual(item(s, 'c').votes, { [A]: 1, [L]: 1 });
  // app vecchia di chi propone: aggiorna il semaforo e non cancella le date
  s = await ops(plan('c', { date: D3[1].date, time: '', radar: R('stop') })); assert.equal(item(s, 'c').dates.length, 3); assert.equal(item(s, 'c').dates[1].radar.level, 'stop'); assert.equal(item(s, 'c').dates[0].radar.level, 'ok');
  // le date non si cambiano dopo il lancio
  s = await ops(plan('c', { dates: D3.slice(1) })); assert.equal(item(s, 'c').dates.length, 3);
  s = await ops(plan('a', { date: day(5), dates: D3 })); assert.equal(item(s, 'a').dates, undefined);
  // chi entra dopo e chi esce
  s = await ops({ t: 'member', id: M, name: 'Marta' }); assert.equal(item(s, 'c').votes[M], undefined);
  s = await ops({ t: 'unmember', id: L }); assert.equal(item(s, 'c').picks[L], undefined);
  // link: voto dell'ospite, vecchia e nuova pagina
  let g = await (await call('/api/p/' + id('c'), 'POST', { member: 'ospite', name: 'Ugo', picks: '102' })).json(); assert.equal(item(g, 'c').picks.ospite, '102');
  g = await (await call('/api/p/' + id('a'), 'POST', { member: 'ospite', val: 2 })).json(); assert.equal(item(g, 'a').votes.ospite, 2);
  for (const k of ['a', 'c']) assert.equal((await call('/p/' + id(k))).status, 200);
  // sondaggi come prima
  s = await ops({ t: 'item', id: id('q'), type: 'poll', by: A, at: 1, ends: Date.now() + 1e6, data: { title: 'Ora?', options: ['9', '10'] } }, vote('q', A, 1)); assert.equal(item(s, 'q').votes[A], 1);
  assert.equal((await ops(vote('q', A, 2))).status, 400);
  // la regola della data in testa è scritta due volte (app e servizio): devono dare lo stesso risultato
  const js = readFileSync(new URL('../www/js/we.js', import.meta.url), 'utf8'), lead = new Function('D', js.match(/function leadDate[\s\S]*?\n}\n/)[0] + 'return leadDate')({ today: () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format() });
  const mem = [A, M, 'ospite'].map(x => ({ id: x })), all = ['0', '1', '2', '-'].flatMap(a => ['0', '1', '2'].flatMap(b => ['0', '1', '2', '-'].map(c => a + b + c)));
  await ops(plan('z', { dates: D3 }));
  for (let i = 0; i < 150; i++) { const v = mem.map((_, j) => all[(i * 7 + j * 11 + i * j) % all.length]); s = await ops(...mem.map((m, j) => vote('z', m.id, v[j]))); const p = item(s, 'z'); assert.equal(p.dates[lead(p, mem)].date, p.date); }
  console.log('Voti: tutto a posto');
}
