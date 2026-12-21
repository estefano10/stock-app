const { chromium } = require('playwright')  // npm i -D playwright; servir la app en :8765 (python -m http.server 8765);
const assert = require('assert');
(async () => {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : { args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1180 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  // las fuentes de Google fallan a propósito en la parte offline (la app usa la fuente del sistema): no cuentan como error
  page.on('console', (m) => { const u = m.location().url || ''; if (m.type() === 'error' && !u.startsWith('https://fonts.')) errores.push(m.text() + ' ' + u); });
  const recibidos = [];
  await ctx.route('https://script.google.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'POST') { recibidos.push(JSON.parse(req.postData())); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"semana":null,"areas":{}}' });
  });
  // simula app sin URL configurada (config.js real ya trae la URL)
  await ctx.route('**/config.js*', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: "window.STOCK_CONFIG = { APPS_SCRIPT_URL: '' };" }));
  await page.goto('http://localhost:8765/');
  await page.waitForSelector('.area');
  assert.equal(await page.locator('.area').count(), 14);
  await page.screenshot({ path: 'tests/capturas/1-inicio.png', fullPage: true });

  // abrir área sin responsable pide nombre
  await page.click('text=Cámara negativa');
  await page.waitForSelector('dialog[open]');
  await page.screenshot({ path: 'tests/capturas/2-responsable.png' });
  await page.fill('dialog input', 'Estéfano');
  await page.click('dialog button[value=ok]');
  await page.waitForSelector('.producto');
  assert.match(await page.textContent('.producto h2'), /Frutos rojos/);
  assert.match(await page.textContent('.anterior'), /1 kg/);
  // tipeo 1,5
  for (const k of ['1', ',', '5']) await page.click(`[data-k="${k}"]`);
  assert.equal((await page.textContent('.valor')).trim(), '1,5');
  await page.click('[data-acc=sig]');
  await page.waitForFunction(() => document.querySelector('.pos').textContent.startsWith('2'));
  // Pulpa de maracuyá: 45 -> alerta (ant 1)
  await page.click('[data-k="4"]'); await page.click('[data-k="5"]');
  assert.ok(await page.isVisible('.aviso'));
  await page.screenshot({ path: 'tests/capturas/3-conteo-alerta.png' });
  await page.click('[data-acc=sig]');
  await page.waitForFunction(() => document.querySelector('.pos').textContent.startsWith('3'));
  // Salsas: No hay
  await page.click('[data-acc=cero]');
  await page.waitForFunction(() => document.querySelector('.pos').textContent.startsWith('4'));
  // Lomo 130: + + 
  await page.click('[data-paso="1"]'); await page.click('[data-paso="1"]');
  assert.equal((await page.textContent('.valor')).trim(), '2');
  // teclado físico
  await page.keyboard.press('Backspace'); await page.keyboard.type('48'); 
  assert.equal((await page.textContent('.valor')).trim(), '48');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.pos').textContent.startsWith('5'));
  // volver atrás conserva valor
  await page.click('[data-acc=ant]');
  await page.waitForFunction(() => document.querySelector('.pos').textContent.startsWith('4'));
  assert.equal((await page.textContent('.valor')).trim(), '48');
  // persistencia tras recargar
  await page.reload(); await page.waitForSelector('.producto');
  assert.equal((await page.textContent('.valor')).trim(), '48');
  // ir al resumen
  await page.click('a[aria-label="Ver resumen del área"]');
  await page.waitForSelector('.contadores');
  const cont = await page.locator('.contador b').allTextContents();
  assert.deepEqual(cont, ['3', '1', '31']);
  await page.screenshot({ path: 'tests/capturas/4-resumen.png', fullPage: true });
  // enviar sin URL -> cola
  await page.click('[data-acc=enviar]');
  await page.waitForSelector('.enviado-ok');
  assert.match(await page.textContent('.enviado-ok'), /se envía solo/);
  await page.goto('http://localhost:8765/#/');
  await page.waitForSelector('.area');
  assert.match(await page.textContent('.pie'), /1 envío en cola/);
  await page.screenshot({ path: 'tests/capturas/5-inicio-cola.png', fullPage: true });
  // configurar URL -> se envía
  await page.click('[data-acc=config]');
  await page.fill('dialog input', 'https://script.google.com/macros/s/TEST/exec');
  await page.click('dialog button[value=ok]');
  await page.waitForFunction(() => document.querySelector('.pie').textContent.includes('Todo enviado'));
  assert.equal(recibidos.length, 1);
  const env = recibidos[0];
  assert.equal(env.area_id, 'camara-negativa'); assert.equal(env.responsable, 'Estéfano');
  assert.equal(env.items.length, 35);
  assert.equal(env.items[0].cantidad, 1.5);
  assert.equal(env.items[2].cantidad, 0);       // No hay = 0
  assert.equal(env.items[5].cantidad, null);    // sin contar = null
  assert.match(await page.textContent('.area.listo'), /Enviado/);
  // editar después de enviar -> "cambios sin enviar"
  await page.click('text=Cámara negativa');
  await page.waitForSelector('.contadores');
  await page.click('[data-cero]');
  await page.goto('http://localhost:8765/#/');
  await page.waitForSelector('.area');
  assert.match(await page.textContent('.area.curso'), /Con cambios sin enviar/);
  // offline: recarga con SW
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10000 }).catch(() => {});
  await page.reload(); await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.reload(); await page.waitForSelector('.area');
  assert.equal(await page.locator('.area').count(), 14);
  await page.click('text=Pre-frío'); await page.waitForSelector('.producto');
  await page.click('[data-k="7"]');
  await page.click('a[aria-label="Ver resumen del área"]'); await page.click('[data-acc=enviar]');
  await page.goto('http://localhost:8765/#/'); await page.waitForSelector('.area');
  assert.match(await page.textContent('.pie'), /en cola · sin conexión/);
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForFunction(() => document.querySelector('.pie').textContent.includes('Todo enviado'), null, { timeout: 8000 });
  assert.equal(recibidos.length, 2);
  // celular
  const cel = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const p2 = await cel.newPage();
  await p2.goto('http://localhost:8765/'); await p2.waitForSelector('.area');
  await p2.screenshot({ path: 'tests/capturas/6-cel-inicio.png' });
  await p2.evaluate(() => { const e = JSON.parse(localStorage.getItem('stock.estado.v1')); e.responsable = 'X'; localStorage.setItem('stock.estado.v1', JSON.stringify(e)); });
  await p2.goto('http://localhost:8765/#/area/cocina-principal/40'); await p2.reload(); await p2.waitForSelector('.producto');
  await p2.screenshot({ path: 'tests/capturas/7-cel-conteo.png' });
  const desborde = await p2.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.ok(!desborde, 'hay scroll horizontal en celular');
  assert.deepEqual(errores, []);
  console.log('TODO OK', recibidos.length, 'envíos');
  await browser.close();
})().catch((e) => { console.error('FALLA:', e.message); process.exit(1); });
