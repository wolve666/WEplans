// Modulo "I miei eventi": pagina privata /eventi dove chi gestisce WE/PLAN/S inserisce a mano gli eventi trovati.
// tools/collect-events.mjs legge GET /api/events e li porta in data/events.json, quindi in tutte le app.
// La chiave sta solo nel link privato (dopo #, quindi non arriva mai nei log). Nel database c'è soltanto la sua impronta SHA-256.
const ID = /^[a-z0-9]{12}$/, DAY = /^\d{4}-\d\d-\d\d$/;
const CATS = ['sagre', 'musica', 'cultura', 'mercati', 'giochi', 'sport'];
const RADIUS = [0, 0.2, 0.3, 0.5, 1, 2]; // km da evitare per ogni livello di folla (1-5)
const MAX_DAYS = 31, MAX_EVENTS = 2000;
const isDay = s => DAY.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

export async function sha256(s) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function auth(req, db, need) {
  const key = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  const row = await db.prepare("SELECT val FROM setting WHERE id='events_key'").first();
  need(row && key.length >= 20 && await sha256(key) === row.val, 'chiave non valida', 401);
}
function clean(d, { need, str, num }) {
  const o = { title: str(d.title, 90), venue: str(d.venue, 80), cityName: str(d.cityName, 60), date: str(d.date, 10), end: str(d.end, 10) || str(d.date, 10),
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(d.time) ? d.time : '', cat: d.cat, crowd: num(d.crowd), lat: num(d.lat), lng: num(d.lng), link: str(d.link, 500), note: str(d.note, 200) };
  need(o.title, 'Manca il nome dell\'evento');
  need(isDay(o.date) && isDay(o.end), 'Data non valida');
  need(o.end >= o.date, 'La fine è prima dell\'inizio');
  need((Date.parse(o.end) - Date.parse(o.date)) / 864e5 < MAX_DAYS, `Al massimo ${MAX_DAYS} giorni per evento`);
  need(o.lat !== null && o.lng !== null && Math.abs(o.lat) <= 90 && Math.abs(o.lng) <= 180 && (o.venue || o.cityName), 'Manca il luogo');
  need(CATS.includes(o.cat), 'Scegli il tipo');
  need(Number.isInteger(o.crowd) && o.crowd >= 1 && o.crowd <= 5, 'Scegli quanta gente ci sarà');
  need(!o.link || /^https?:\/\/[^\s]+$/i.test(o.link), 'Il link deve iniziare con https://');
  return { ...o, venue: o.venue || o.cityName, radius: RADIUS[o.crowd] };
}
const rows = r => r.results.map(x => ({ id: x.id, ...JSON.parse(x.data) }));

export async function eventsApi(req, db, p, h) {
  if (p[1] === 'events' && !p[2] && req.method === 'GET') {
    const from = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    return h.json({ events: rows(await db.prepare('SELECT id,data FROM event WHERE until>=? ORDER BY until,id').bind(from).all()) });
  }
  h.need(p[1] === 'my-events', 'non trovato', 404);
  await auth(req, db, h.need);
  if (req.method === 'GET' && !p[2]) return h.json({ events: rows(await db.prepare('SELECT id,data FROM event ORDER BY until,id').all()) });
  h.need(ID.test(p[2] || ''), 'non trovato', 404);
  if (req.method === 'DELETE') { await db.prepare('DELETE FROM event WHERE id=?').bind(p[2]).run(); return h.json({ ok: true }); }
  h.need(req.method === 'PUT', 'non trovato', 404);
  // L'id lo sceglie la pagina: se cade la rete e si ripreme Salva, l'evento non si duplica
  const e = clean(await h.body(req), h), n = await db.prepare('SELECT count(*) n FROM event WHERE id<>?').bind(p[2]).first('n');
  h.need(n < MAX_EVENTS, 'Troppi eventi: elimina quelli passati', 409);
  await db.prepare('INSERT INTO event(id,data,until,at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,until=excluded.until,at=excluded.at').bind(p[2], JSON.stringify(e), e.end, Date.now()).run();
  return h.json({ id: p[2], ...e });
}

/* ---------- La pagina ---------- */
const CSS = `:root{--bg:#f7fafa;--card:#fff;--ink:#17343b;--mut:#5b747a;--line:#cfe0e3;--soft:#eaf2f3;--on:#17343b;--ont:#fff;--link:#1d7a81;--bad:#b32a2c;color-scheme:light dark}
@media(prefers-color-scheme:dark){:root{--bg:#0f2227;--card:#17343b;--ink:#eef6f7;--mut:#a5bfc4;--line:#345660;--soft:#21434c;--on:#85ced1;--ont:#17343b;--link:#85ced1;--bad:#ff9d94}}
body{background:var(--bg);color:var(--ink)}header{padding:22px 20px 24px}header .logo{height:40px}main{max-width:560px;margin:0 auto;padding:16px 16px 60px}
[hidden]{display:none!important}.card{background:var(--card);border-color:var(--line);padding:18px;box-shadow:none;margin-bottom:16px}
h1{font-size:23px;margin:0 0 4px}.m,small{color:var(--mut)}a{color:var(--link)}
legend{margin:0!important}label,legend{display:block;font-weight:700;font-size:15px;margin:18px 0 0;padding:0}fieldset{border:0;margin:18px 0 0;padding:0;min-width:0}label small,legend small{font-weight:500}
input{max-width:100%;background:var(--card);color:var(--ink);border-color:var(--line);margin-top:7px;min-width:0;min-height:50px;font-weight:500}input::placeholder{color:var(--mut);opacity:.75}
.row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}.find{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}.find button{width:auto;margin-top:7px}
button{background:var(--soft);color:var(--ink)}.chips{margin-top:9px}.chips button{background:var(--card);color:var(--ink);border-color:var(--line);min-height:44px}.chips button.on{background:var(--on);color:var(--ont);border-color:var(--on)}
.res{display:grid;gap:6px;margin-top:8px}.res button{text-align:left;font-weight:500;font-size:15px;padding:12px 14px}.hint{font-size:14px;color:var(--mut);margin:8px 0 0}
.near{background:var(--soft);border-radius:14px;padding:12px 14px;margin-top:16px;font-size:14.5px}.near ul{margin:6px 0 0;padding-left:18px}
.save{background:#ef8879;color:#17343b;margin-top:20px}.err{color:var(--bad)}.ghost{background:none;margin-top:4px}
.ev{border-top:1px solid var(--line);padding:14px 0}.ev:first-child{border:0}.ev b{display:block;overflow-wrap:anywhere}.ev p{margin:2px 0 0;font-size:14.5px;color:var(--mut);overflow-wrap:anywhere}.ev .st{color:var(--link);font-weight:600}
.acts{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.acts button{width:auto;font-size:14px;padding:11px 14px;min-height:44px}.acts .del{color:var(--bad)}
summary{font-weight:700;padding:10px 0;cursor:pointer}#toast{position:fixed;left:16px;right:16px;bottom:calc(18px + env(safe-area-inset-bottom));max-width:528px;margin:auto;background:#1f7a51;color:#fff;border-radius:16px;padding:14px 16px;font-weight:600;box-shadow:0 12px 30px -10px #0008}`;

const CLIENT = `const $=s=>document.querySelector(s),E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const CATS=[['sagre','🎪 Sagra o festa'],['musica','🎵 Musica'],['cultura','🎭 Cultura'],['mercati','🧺 Mercato'],['giochi','🎲 Giochi'],['sport','⚽ Sport']];
const CROWD=['Poca gente','Qualche centinaio','Migliaia','Oltre 10.000','Oltre 30.000'];
const RAW='https://raw.githubusercontent.com/wolve666/WEplans/main/data/events.json',KK='we-eventi-key';
let key='',list=[],live=[],f={},T;
const get=()=>{try{return localStorage.getItem(KK)||''}catch(e){return ''}},put=v=>{try{v?localStorage.setItem(KK,v):localStorage.removeItem(KK)}catch(e){}};
const rid=()=>[...crypto.getRandomValues(new Uint8Array(12))].map(b=>'abcdefghijklmnopqrstuvwxyz012345'[b&31]).join('');
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10),today=()=>iso(new Date());
const plus=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return iso(d)};
const fmt=s=>new Date(s+'T12:00:00').toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short',year:s.slice(0,4)===today().slice(0,4)?undefined:'numeric'});
const km=(a,b,c,d)=>{const t=x=>x*Math.PI/180,h=Math.sin(t(c-a)/2)**2+Math.cos(t(a))*Math.cos(t(c))*Math.sin(t(d-b)/2)**2;return 12742*Math.asin(Math.sqrt(h))};
const toast=x=>{const t=$('#toast');t.textContent=x;t.hidden=false;clearTimeout(T);T=setTimeout(()=>t.hidden=true,5000)};
const err=x=>{$('#err').textContent=x};
async function api(m,path,b){const r=await fetch('/api/my-events'+path,{method:m,headers:{authorization:'Bearer '+key,...(b?{'content-type':'application/json'}:{})},body:b?JSON.stringify(b):undefined});
 const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(j.error||'Qualcosa non va, riprova');e.status=r.status;throw e}return j}
const say=e=>e instanceof TypeError?'Sei senza rete: riprova tra poco, non ho perso niente':e.message;
const keyOf=s=>{const m=/#k=([\\w-]+)/.exec(s);return m?m[1]:s.trim()};

async function enter(k){key=k;
 try{list=(await api('GET','')).events;put(k);$('#lock').hidden=true;$('#app').hidden=false;draw();fetch(RAW,{cache:'no-store'}).then(r=>r.json()).then(j=>{live=j.events||[];near()}).catch(()=>{})}
 catch(e){$('#lock').hidden=false;$('#app').hidden=true;if(e.status===401)put('');$('#lerr').textContent=e.status===401?'Questa chiave non funziona. Usa il link privato completo.':say(e)}}

function chips(box,opts,name){opts.forEach(([v,l])=>{const b=E('button','',l);b.type='button';b.dataset.v=v;b.onclick=()=>{f[name]=v;sync()};$(box).append(b)})}
function sync(){for(const [box,name] of [['#cat','cat'],['#crowd','crowd']])$(box).querySelectorAll('button').forEach(b=>{const on=b.dataset.v===String(f[name]);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
 const has=f.lat!=null;$('#where').hidden=!has;if(has)$('#map').href='https://www.openstreetmap.org/?mlat='+f.lat+'&mlon='+f.lng+'#map=16/'+f.lat+'/'+f.lng;
 $('#end').min=$('#date').value;$('#ft').textContent=f.edit?'Modifica evento':'Nuovo evento';$('#save').textContent=f.edit?'Salva le modifiche':'Aggiungi evento';$('#stop').hidden=!f.edit;near()}
function load(e,edit){f={id:edit?e.id:rid(),edit:!!edit,cat:e.cat,crowd:e.crowd,lat:e.lat??null,lng:e.lng??null};
 for(const k of ['title','date','time','venue','cityName','link','note'])$('#'+k).value=e[k]||'';$('#end').value=e.end&&e.end!==e.date?e.end:'';$('#q').value='';$('#res').replaceChildren();$('#qh').textContent='';err('');sync()}
function near(){const d=$('#date').value,end=$('#end').value||d,b=$('#near');b.hidden=true;if(!d||f.lat==null)return;
 const seen=new Set(),n=live.filter(e=>!String(e.id).startsWith('mn-')).concat(list.filter(e=>e.id!==f.id)).filter(e=>e.date<=end&&(e.end||e.date)>=d&&km(f.lat,f.lng,e.lat,e.lng)<=10&&!seen.has(e.title)&&seen.add(e.title)).slice(0,5);
 if(!n.length)return;const u=E('ul');n.forEach(e=>u.append(E('li','',e.title+' ('+fmt(e.date)+')')));b.replaceChildren(E('b','','Già presenti lì vicino in quei giorni'),u);b.hidden=false}

async function find(){const q=$('#q').value.trim(),h=$('#qh'),R=$('#res');R.replaceChildren();if(!q)return;
 const c=/@(-?\\d+\\.\\d+),(-?\\d+\\.\\d+)/.exec(q)||/^(-?\\d+(?:\\.\\d+)?)\\s*[,;]\\s*(-?\\d+(?:\\.\\d+)?)$/.exec(q);
 if(c&&Math.abs(c[1])<=90&&Math.abs(c[2])<=180){f.lat=+c[1];f.lng=+c[2];h.textContent='Posizione presa. Scrivi il nome del luogo e la città.';sync();return}
 if(/^https?:/i.test(q)){h.textContent='Da questo link non riesco a leggere la posizione. Scrivi il nome del luogo, oppure copia le coordinate da Google Maps.';return}
 h.textContent='Cerco…';$('#go').disabled=true;
 try{const r=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&accept-language=it&q='+encodeURIComponent(q));if(!r.ok)throw 0;const j=await r.json();
  h.textContent=j.length?'Tocca quello giusto. Dati © OpenStreetMap':'Non trovato. Prova con "via, paese" o solo il paese, oppure incolla le coordinate da Google Maps.';
  j.forEach(x=>{const b=E('button','',x.display_name);b.type='button';b.onclick=()=>{const a=x.address||{},city=a.city||a.town||a.village||a.municipality||a.hamlet||a.county||'';f.lat=+x.lat;f.lng=+x.lon;
   $('#venue').value=x.name&&x.name!==city?x.name:q.split(',')[0].trim();$('#cityName').value=city;R.replaceChildren();h.textContent='';sync()};R.append(b)})}
 catch(e){h.textContent='La ricerca non risponde. Riprova, oppure incolla le coordinate da Google Maps (es. 46.1920, 9.0220).'}
 $('#go').disabled=false}

async function save(){const b={cat:f.cat,crowd:f.crowd,lat:f.lat,lng:f.lng};for(const k of ['title','date','end','time','venue','cityName','link','note'])b[k]=$('#'+k).value.trim();
 if(b.link&&!/^[a-z]+:/i.test(b.link))b.link='https://'+b.link;
 const miss=!b.title?['title','Scrivi il nome dell\\'evento']:!b.date?['date','Scegli la data']:b.lat==null?['q','Cerca il luogo e tocca quello giusto']:!b.venue&&!b.cityName?['venue','Scrivi il nome del luogo']:!b.cat?['','Scegli il tipo']:!b.crowd?['','Scegli quanta gente ci sarà']:null;
 if(miss){err(miss[1]);if(miss[0])$('#'+miss[0]).focus();return}
 err('');$('#save').disabled=true;
 try{const e=await api('PUT','/'+f.id,b);list=list.filter(x=>x.id!==e.id).concat(e);const edit=f.edit;load({});draw();
  toast((edit?'Modificato. ':'Aggiunto. ')+(e.end<today()?'È già passato, quindi non compare nell\\'app.':e.date>plus(today(),75)?'Compare nell\\'app dal '+fmt(plus(e.date,-75))+'.':'Arriva nell\\'app entro un paio d\\'ore.'))}
 catch(e){err(say(e));if(e.status===401)enter(key)}
 $('#save').disabled=false}

function draw(){const t=today(),s=(a,b)=>a.date.localeCompare(b.date)||(a.time||'99').localeCompare(b.time||'99'),nx=list.filter(e=>e.end>=t).sort(s),old=list.filter(e=>e.end<t).sort((a,b)=>s(b,a));
 $('#cnt').textContent=nx.length?'I tuoi eventi ('+nx.length+')':'I tuoi eventi';$('#list').replaceChildren(...(nx.length?nx.map(row):[E('p','m','Ancora nessuno. Il primo che aggiungi compare qui.')]));
 $('#past').hidden=!old.length;$('#pl').replaceChildren(...old.map(row))}
function row(e){const d=E('div','ev'),a=E('div','acts'),t=today();d.append(E('b','',(CATS.find(c=>c[0]===e.cat)||['',''])[1].split(' ')[0]+' '+e.title),
 E('p','',[fmt(e.date)+(e.end!==e.date?' → '+fmt(e.end):''),e.time&&'ore '+e.time,[...new Set([e.venue,e.cityName])].filter(Boolean).join(', '),CROWD[e.crowd-1]].filter(Boolean).join(' · ')));
 if(e.date>plus(t,75))d.append(E('p','st','Compare nell\\'app dal '+fmt(plus(e.date,-75))));
 const B=(l,fn,c)=>{const b=E('button',c||'',l);b.type='button';b.onclick=()=>fn(b);a.append(b)};
 const up=()=>{$('#form').scrollIntoView({behavior:'smooth'})};
 B('Modifica',()=>{load(e,true);up()});B('Duplica',()=>{load({...e,date:'',end:''});up();toast('Copia pronta: scegli la nuova data')});
 B('Elimina',async b=>{if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Tocca ancora per eliminare';setTimeout(()=>{delete b.dataset.sure;b.textContent='Elimina'},4000);return}
  b.disabled=true;try{await api('DELETE','/'+e.id);list=list.filter(x=>x.id!==e.id);if(f.id===e.id)load({});draw();toast('Eliminato. Sparisce dall\\'app entro un paio d\\'ore.')}catch(x){b.disabled=false;toast(say(x))}},'del');
 d.append(a);return d}

chips('#cat',CATS,'cat');chips('#crowd',CROWD.map((l,i)=>[i+1,l]),'crowd');
$('#go').onclick=find;$('#q').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();find()}};
$('#date').onchange=()=>{if($('#end').value&&$('#end').value<$('#date').value)$('#end').value='';sync()};$('#end').onchange=near;
$('#form').onsubmit=e=>{e.preventDefault();save()};$('#stop').onclick=()=>load({});
$('#lock').onsubmit=e=>{e.preventDefault();enter(keyOf($('#key').value))};
load({});const k=location.hash?keyOf(location.hash):get();if(location.hash)history.replaceState(null,'',location.pathname);
if(k)enter(k);else $('#lock').hidden=false;`;

export function eventsPage(page, head) {
  const inp = (id, label, extra = '', small = '') => `<label for="${id}">${label}${small ? ` <small>${small}</small>` : ''}</label><input id="${id}" autocomplete="off" ${extra}>`;
  return page({
    title: 'I miei eventi · WE/PLAN/S', desc: 'Pagina privata di WE/PLAN/S', css: CSS, script: CLIENT, icon: 'https://raw.githubusercontent.com/wolve666/WEplans/main/store/icon-512.png',
    csp: { connect: "'self' https://nominatim.openstreetmap.org https://raw.githubusercontent.com", img: 'https://raw.githubusercontent.com' }, referrer: 'strict-origin-when-cross-origin',
    body: head('I miei eventi') + `<main><noscript>Attiva JavaScript per usare questa pagina.</noscript>
<form id="lock" class="card" hidden><h1>Pagina privata</h1><p class="m">Aprila con il tuo link privato, oppure incollalo qui.</p>${inp('key', 'Link privato', 'autocapitalize="off" spellcheck="false"')}<button class="save">Entra</button><p id="lerr" class="err" role="alert"></p></form>
<div id="app" hidden><form id="form" class="card" novalidate><h1 id="ft">Nuovo evento</h1>
${inp('title', 'Nome', 'maxlength="90" placeholder="Sagra della castagna"')}
<div class="row"><div>${inp('date', 'Quando', 'type="date"')}</div><div>${inp('end', 'Fino a', 'type="date"', 'facoltativo')}</div></div>
${inp('time', 'Ora di inizio', 'type="time"', 'facoltativa')}
<label for="q">Dove</label><div class="find"><input id="q" autocomplete="off" enterkeyhint="search" placeholder="Piazza Grande, Locarno"><button type="button" id="go">Cerca</button></div><p id="qh" class="hint" role="status"></p><div id="res" class="res"></div>
<div id="where" hidden><div class="row"><div>${inp('venue', 'Luogo', 'maxlength="80"')}</div><div>${inp('cityName', 'Città', 'maxlength="60"')}</div></div><p class="hint">📍 <a id="map" target="_blank" rel="noopener">Controlla il punto sulla mappa</a></p></div>
<fieldset><legend>Tipo</legend><div id="cat" class="chips"></div></fieldset>
<fieldset><legend>Quanta gente ci sarà <small>a occhio</small></legend><div id="crowd" class="chips"></div><p class="hint">Da "Oltre 10.000" in su diventa una zona calda del Radar Caos.</p></fieldset>
${inp('link', 'Link', 'type="url" maxlength="500" placeholder="Sito, locandina, post Instagram"', 'facoltativo')}
${inp('note', 'Nota per chi legge', 'maxlength="200" placeholder="Date da confermare"', 'facoltativa')}
<div id="near" class="near" hidden></div><button class="save" id="save">Aggiungi evento</button><p id="err" class="err" role="alert"></p><button type="button" class="ghost" id="stop" hidden>Annulla la modifica</button></form>
<section class="card"><h1 id="cnt">I tuoi eventi</h1><div id="list"></div><details id="past" hidden><summary>Eventi passati</summary><div id="pl"></div></details></section></div></main><div id="toast" role="status" hidden></div>`,
  });
}
