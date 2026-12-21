// Fase 4: pronóstico en el pedido y alertas en consumo. Servir la app en :8765 y correr: node tests/e2e-pronostico.js
const { chromium } = require('playwright');
const assert = require('assert');
const P = require('../pronostico.js');
const { crear } = require('./mock-apps-script');

(async () => {
  const back = crear();
  // 5 conteos semanales (4 semanas de consumo); el último es el lunes 4/1/2027, en plena temporada de verano
  const semanas = ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04'];
  const lomo = [120, 108, 96, 84, 40];     // CAR-001: consume 12/sem y la última 44
  const nalga = [9, 7, 5, 3, 1];           // CAR-011: 2/sem
  const bondiola = [6, 6, 6, 6, 6];        // CAR-002: no se mueve
  semanas.forEach((w, i) => back.post(JSON.stringify({ tipo: 'conteo', envio_id: 'e' + i, semana: w, area_id: 'camara-negativa', area: 'Cámara negativa', responsable: 'x', enviado_en: w + 'T13:00:00Z',
    items: [['CAR-001', lomo[i]], ['CAR-011', nalga[i]], ['CAR-002', bondiola[i]]].map(([p, c], j) => ({ orden: j, producto_id: p, cantidad: c, unidad: 'u' })) })));
  const pron = back.get({ accion: 'pronostico' });
  assert.equal(pron.historial.length, 4);

  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1180 } });
  const errores = [];
  await ctx.route('https://script.google.com/**', async (route) => {
    const req = route.request(); const url = new URL(req.url());
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(req.method() === 'POST' ? back.post(req.postData()) : back.get(Object.fromEntries(url.searchParams))) });
  });
  await ctx.addInitScript(() => localStorage.setItem('stock.url.v1', 'https://script.google.com/macros/s/TEST/exec'));
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2027-01-05T10:00:00-03:00'));
  page.on('pageerror', (e) => errores.push(e.message));
  await page.goto('http://localhost:8765/#/pedido');
  await page.waitForFunction(() => document.body.textContent.includes('Pronóstico con 4 semanas'));
  assert.equal(await page.evaluate(() => window.__stock.estado.semana), '2027-01-04');
  const info = await page.textContent('.pronostico-info');
  assert.match(info, /sale del consumo previsto/);
  assert.match(info, /Temporada de verano \(×2,5\)/);
  // lo que muestra la app = lo que calcula el módulo con los mismos datos
  const prevs = P.pronosticar(pron.historial, pron.temporadas, '2027-01-05');
  const esperado = (id, s) => String(P.sugerir({ s, mx: null, mn: null, prev: prevs[id] })).replace('.', ',');
  const params = back.hojas.parametros.filas;
  const mx = (id) => { const r = params.find((x) => x[0] === id); return r && r[6] !== '' ? r[6] : null; };
  const mn = (id) => { const r = params.find((x) => x[0] === id); return r && r[5] !== '' ? r[5] : null; };
  const qty = (id) => page.inputValue(`.fila-pedido[data-id="${id}"] [data-qty]`);
  assert.equal(await qty('CAR-001'), String(P.sugerir({ s: 40, mn: mn('CAR-001'), mx: mx('CAR-001'), prev: prevs['CAR-001'] })).replace('.', ','));
  // verano: el previsto de Lomo es su base × 2,5
  assert.ok(prevs['CAR-001'].previsto > 30 && prevs['CAR-001'].factor === 2.5, 'previsto con temporada');
  assert.match(await page.textContent('.fila-pedido[data-id="CAR-001"] small'), /consumo previsto/);
  // Bondiola no se consume: no aparece para pedir
  assert.equal(await page.locator('.fila-pedido[data-id="CAR-002"]').count(), 0);
  await page.screenshot({ path: 'tests/capturas/pedido-pronostico.png', fullPage: true }).catch(() => {});

  // alertas en Consumo
  await page.goto('http://localhost:8765/#/consumo');
  await page.waitForSelector('.alertas');
  const al = await page.textContent('.alertas');
  assert.match(al, /Lomo 130 grs\s*la última semana se consumió \d+% más/);
  assert.match(al, /Bondiola\s*sin consumo hace 4 semanas y hay 6/);
  await page.screenshot({ path: 'tests/capturas/consumo-alertas.png', fullPage: true }).catch(() => {});

  // sin historial: el pedido avisa que usa mín/máx
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const vacio = crear();
  await ctx2.route('https://script.google.com/**', async (route) => {
    const req = route.request(); const url = new URL(req.url());
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(req.method() === 'POST' ? vacio.post(req.postData()) : vacio.get(Object.fromEntries(url.searchParams))) });
  });
  await ctx2.addInitScript(() => localStorage.setItem('stock.url.v1', 'https://script.google.com/macros/s/TEST/exec'));
  const p2 = await ctx2.newPage();
  await p2.goto('http://localhost:8765/#/pedido');
  await p2.waitForFunction(() => document.body.textContent.includes('Todavía sin historial'));
  assert.match(await p2.textContent('.pronostico-info'), /mínimo y máximo/);
  await p2.screenshot({ path: 'tests/capturas/pedido-sin-historial-cel.png', fullPage: true }).catch(() => {});
  assert.ok(!(await p2.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), 'scroll horizontal en celular');

  assert.deepEqual(errores, []);
  console.log('PRONOSTICO E2E OK');
  await browser.close();
})().catch((e) => { console.error('FALLA:', e.message, (e.stack || '').split('\n').find((l) => l.includes('e2e-pronostico'))); process.exit(1); });
