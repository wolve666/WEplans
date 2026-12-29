// Controlla nel browser che la mappa del Radar si disegni davvero, senza chiavi (gira sulle pull request).
const { chromium } = require('playwright-core'), http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '../www'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => {
  const srv = http.createServer((q, r) => { try { let f = path.join(W, q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const b = fs.readFileSync(f); r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(8791);
  const b = await chromium.launch({ channel: process.env.CHROME ? undefined : 'chrome', executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let ko = 0;
  for (const colorScheme of ['light', 'dark']) {
    const c = await b.newContext({ viewport: { width: 393, height: 852 }, colorScheme, locale: 'it-IT' });
    if (process.env.MOCK) await c.route(/openfreemap/, require(process.env.MOCK));
    const p = await c.newPage(), bad = [];
    p.on('response', r => /openfreemap/.test(r.url()) && r.status() >= 400 && bad.push(r.status() + ' ' + r.url()));
    p.on('console', m => /Mappa|map|WebGL|openfreemap/i.test(m.text()) && !/GPU stall/.test(m.text()) && console.log('  console:', m.text().slice(0, 400)));
    p.on('pageerror', e => bad.push(String(e)));
    await p.goto('http://127.0.0.1:8791/'); await p.waitForTimeout(1500);
    await p.evaluate(() => { document.querySelector('#onb').classList.remove('on'); state.radar.city = 'milano'; showTab('radar'); });
    const ok = await p.waitForFunction(() => baseMap && baseMap.getMaplibreMap && baseMap.getMaplibreMap().areTilesLoaded() && baseMap.getMaplibreMap().isStyleLoaded(), null, { timeout: 25000 }).then(() => 1, () => 0);
    await p.waitForTimeout(1500);
    const info = await p.evaluate(() => { const g = baseMap && baseMap.getMaplibreMap && baseMap.getMaplibreMap(); if (!g) return { errore: 'sfondo assente' }; return { oggetti: g.queryRenderedFeatures().length, nomi: [...new Set(g.queryRenderedFeatures().filter(f => f.layer.type === 'symbol').map(f => f.properties['name:it'] || f.properties.name).filter(Boolean))].slice(0, 8), crediti: document.querySelector('.leaflet-control-attribution').textContent }; });
    await p.screenshot({ path: `mappa-${colorScheme}.png` });
    if (process.env.FOTO) console.log('FOTO', colorScheme, (await p.screenshot({ type: 'jpeg', quality: 45, clip: { x: 0, y: 0, width: 393, height: 375 } })).toString('base64'));
    console.log(colorScheme, ok ? 'caricata' : 'NON caricata', JSON.stringify(info), bad);
    if (!ok || !info.oggetti || bad.length) ko = 1;
  }
  await b.close(); srv.close(); process.exit(ko);
})().catch(e => { console.error(e); process.exit(1); });
