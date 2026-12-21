// Fase 2: pedido sugerido. Servir la app en :8765 y correr: node tests/e2e-pedido.js
const { chromium } = require('playwright');
const assert = require('assert');
const { crear } = require('./mock-apps-script');

(async () => {
  const back = crear();
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1180 }, acceptDownloads: true });
  const errores = [];
  await ctx.route('https://script.google.com/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const res = req.method() === 'POST' ? back.post(req.postData()) : back.get(Object.fromEntries(url.searchParams));
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(res) });
  });
  await ctx.addInitScript(() => {
    localStorage.setItem('stock.url.v1', 'https://script.google.com/macros/s/TEST/exec');
    window.__compartido = null;
    navigator.share = async (d) => { window.__compartido = d.text; };
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push(e.message));
  await page.goto('http://localhost:8765/');
  await page.waitForSelector('.area');
  assert.equal(await page.locator('.area').count(), 14, 'tienen que ser 14 áreas');
  await page.evaluate(() => { const e = JSON.parse(localStorage.getItem('stock.estado.v1')); e.responsable = 'Encargado'; localStorage.setItem('stock.estado.v1', JSON.stringify(e)); });

  // contar Cámara negativa: Lomo 130 grs (4to producto) = 20 y Nalga (17mo) = 0
  await page.goto('http://localhost:8765/#/area/camara-negativa/3'); await page.reload(); await page.waitForSelector('.producto');
  assert.match(await page.textContent('.producto h2'), /Lomo 130/);
  await page.click('[data-k="2"]'); await page.click('[data-k="0"]');
  await page.goto('http://localhost:8765/#/area/camara-negativa/14'); await page.waitForSelector('.producto');
  assert.match(await page.textContent('.producto h2'), /Nalga/);
  await page.click('[data-acc=cero]');
  await page.goto('http://localhost:8765/#/area/camara-negativa/resumen'); await page.waitForSelector('[data-acc=enviar]');
  await page.click('[data-acc=enviar]');
  await page.waitForFunction(() => document.querySelector('.enviado-ok')?.textContent.includes('Enviado a la planilla'));

  // pedido
  await page.goto('http://localhost:8765/#/pedido');
  await page.waitForSelector('.fila-pedido');
  await page.waitForFunction(() => document.body.textContent.includes('Stock de la planilla'));
  assert.match(await page.textContent('.aviso'), /Faltan 13 de 14 áreas/);
  const lomo = page.locator('.fila-pedido[data-id="CAR-001"]');
  assert.equal(await lomo.locator('[data-qty]').inputValue(), '104');   // máx 124 - stock 20
  assert.ok(await lomo.locator('[data-sel]').isChecked());
  // Nalga: máx sugerido 7, stock 0 -> 7
  assert.equal(await page.locator('.fila-pedido[data-id="CAR-011"] [data-qty]').inputValue(), '7');
  // la hoja parametros se crea sola con todos los productos
  await page.waitForFunction(() => true);
  for (let i = 0; i < 20 && !back.hojas.parametros; i++) await page.waitForTimeout(100);
  assert.equal(back.hojas.parametros.filas.length - 1, 456);

  // el encargado cambia el máximo en la planilla -> Actualizar lo toma
  const filaLomo = back.hojas.parametros.filas.find((r) => r[0] === 'CAR-001');
  filaLomo[6] = 200; filaLomo[5] = 50;
  await page.click('[data-acc=actualizar]');
  await page.waitForFunction(() => document.querySelector('.fila-pedido[data-id="CAR-001"] [data-qty]').value === '180');

  // ajustar a mano: Lomo 150, sacar Nalga, cambiar unidad de compra
  await lomo.locator('[data-qty]').fill('150');
  await lomo.locator('[data-uc]').fill('cajas de 10');
  await page.locator('.fila-pedido[data-id="CAR-011"] [data-sel]').uncheck();
  // agregar un producto que no estaba
  // el buscador muestra coincidencias mientras se escribe, sin acentos y en cualquier orden
  await page.locator('#buscar').pressSequentially('sard');
  await page.waitForSelector('.resultado[data-add="FIA-001"]');
  await page.screenshot({ path: 'tests/capturas/buscador.png' }).catch(() => {});
  await page.fill('#buscar', 'q');
  assert.match(await page.textContent('#resultados'), /Seguí escribiendo/);
  await page.fill('#buscar', 'xyzw');
  assert.match(await page.textContent('#resultados'), /No hay productos/);
  await page.fill('#buscar', 'sardo queso');
  assert.ok(await page.locator('.resultado').count() <= 8);
  await page.click('.resultado[data-add="FIA-001"]');
  await page.waitForSelector('.fila-pedido[data-id="FIA-001"]');
  await page.locator('.fila-pedido[data-id="FIA-001"] [data-qty]').fill('1');
  assert.equal(await page.locator('.fila-pedido[data-id="FIA-001"] [data-uc]').inputValue(), 'horma');
  await page.screenshot({ path: 'tests/capturas/pedido.png', fullPage: true }).catch(() => {});

  // descargar Excel
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('[data-acc=excel]')]);
  const csv = require('fs').readFileSync(await descarga.path(), 'utf8');
  assert.match(csv, /"Lomo 130 grs";150;"cajas de 10";20/);
  assert.match(csv, /"Queso sardo";1;"horma"/);
  assert.ok(!csv.includes('Nalga'), 'Nalga se sacó del pedido');

  // WhatsApp
  await page.click('[data-acc=whatsapp]');
  const texto = await page.evaluate(() => window.__compartido);
  assert.match(texto, /\*Pedido semana del/);
  assert.match(texto, /- Lomo 130 grs: 150 cajas de 10/);

  // queda guardado en la hoja pedidos (una sola vez aunque se descargó y compartió)
  await page.waitForFunction(() => document.querySelector('.nota-envio')?.textContent.includes('Pedido guardado'), null, { timeout: 5000 }).catch(() => {});
  const pedidos = back.hojas.pedidos.filas.slice(1);
  assert.equal(pedidos.length, 2);
  assert.deepEqual(pedidos.map((r) => r[4]).sort(), ['CAR-001', 'FIA-001']);

  // lo que tocó el encargado sobrevive a recargar
  await page.reload(); await page.waitForSelector('.fila-pedido');
  assert.equal(await page.locator('.fila-pedido[data-id="CAR-001"] [data-qty]').inputValue(), '150');
  assert.ok(!(await page.locator('.fila-pedido[data-id="CAR-011"] [data-sel]').isChecked()));

  // celular: sin scroll horizontal
  const cel = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await cel.route('https://script.google.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"existe":true,"parametros":{},"stock":{},"areas":{}}' }));
  const p2 = await cel.newPage();
  await p2.goto('http://localhost:8765/'); await p2.waitForSelector('.area');
  await p2.evaluate(() => localStorage.setItem('stock.url.v1', 'https://script.google.com/macros/s/TEST/exec'));
  await p2.goto('http://localhost:8765/#/pedido'); await p2.waitForSelector('.agregar');
  await p2.screenshot({ path: 'tests/capturas/pedido-cel.png', fullPage: true }).catch(() => {});
  assert.ok(!(await p2.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), 'scroll horizontal en celular');

  assert.deepEqual(errores, []);
  console.log('PEDIDO OK');
  await browser.close();
})().catch((e) => { console.error('FALLA:', e.message); process.exit(1); });
