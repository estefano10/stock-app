// Fase 3: ingresos y consumo. Servir la app en :8765 y correr: node tests/e2e-ingresos.js
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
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
    navigator.share = async () => {};
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push(e.message));
  await page.goto('http://localhost:8765/');
  await page.waitForSelector('.area');
  // Inicio: los tres accesos
  assert.equal(await page.locator('.accesos a').count(), 3);
  assert.match(await page.textContent('.accesos'), /Ver pedido.*Registrar ingreso.*Consumo/s);
  await page.screenshot({ path: 'tests/capturas/inicio-v7.png' }).catch(() => {});
  const semana = await page.evaluate(() => window.__stock.estado.semana);
  const d = new Date(semana + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 7);
  const anterior = d.toISOString().slice(0, 10);
  await page.evaluate(() => { const e = JSON.parse(localStorage.getItem('stock.estado.v1')); e.responsable = 'Encargado'; localStorage.setItem('stock.estado.v1', JSON.stringify(e)); });

  // semana anterior en la planilla: Lomo 130 = 30, Nalga = 5; y otra área con Lomo entero 1 -> 5 (da negativo)
  const envio = (id, sem, area, items) => back.post(JSON.stringify({ tipo: 'conteo', envio_id: id, semana: sem, area_id: area, area: area, responsable: 'x', enviado_en: sem + 'T13:00:00Z', items }));
  assert.ok(envio('ant-cn', anterior, 'camara-negativa', [{ orden: 3, producto_id: 'CAR-001', cantidad: 30, unidad: 'unidad' }, { orden: 14, producto_id: 'CAR-011', cantidad: 5, unidad: 'kg' }]).ok);
  assert.ok(envio('ant-x', anterior, 'otra', [{ orden: 0, producto_id: 'CAR-002', cantidad: 1, unidad: 'kg' }]).ok);
  assert.ok(envio('act-x', semana, 'otra', [{ orden: 0, producto_id: 'CAR-002', cantidad: 5, unidad: 'kg' }]).ok);

  // esta semana se cuenta en la app: Lomo 20, Nalga 0
  await page.goto('http://localhost:8765/#/area/camara-negativa/3'); await page.reload(); await page.waitForSelector('.producto');
  await page.click('[data-k="2"]'); await page.click('[data-k="0"]');
  await page.goto('http://localhost:8765/#/area/camara-negativa/14'); await page.waitForSelector('.producto');
  await page.click('[data-acc=cero]');
  await page.goto('http://localhost:8765/#/area/camara-negativa/resumen'); await page.waitForSelector('[data-acc=enviar]');
  await page.click('[data-acc=enviar]');
  await page.waitForFunction(() => document.querySelector('.enviado-ok')?.textContent.includes('Enviado a la planilla'));

  // pedido compartido (queda guardado para cargarlo como ingreso)
  await page.goto('http://localhost:8765/#/pedido');
  await page.waitForFunction(() => document.body.textContent.includes('Stock de la planilla'));
  await page.click('[data-acc=whatsapp]');

  // ---- Registrar ingreso ----
  await page.goto('http://localhost:8765/#/ingreso');
  await page.waitForSelector('[data-acc="cargar-pedido"]');
  assert.equal(await page.inputValue('[data-campo=fecha]'), await page.evaluate(() => { const x = new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }));
  await page.click('[data-acc="cargar-pedido"]');
  if (process.env.DBG) { await page.waitForTimeout(500); console.log(await page.evaluate(() => JSON.stringify(window.__stock.estado.pedido)), await page.$$eval('.fila-ingreso', (f) => f.map((x) => x.dataset.id))); }
  await page.waitForSelector('.fila-ingreso[data-id="CAR-001"]');
  // misma unidad que el conteo -> se precarga lo pedido
  const lomoPedido = await page.inputValue('.fila-ingreso[data-id="CAR-001"] [data-cant]');
  assert.ok(Number(lomoPedido) > 0, 'Lomo precargado');
  assert.match(await page.textContent('.fila-ingreso[data-id="CAR-001"] small'), /pedido:/);
  await page.fill('.fila-ingreso[data-id="CAR-001"] [data-cant]', '100');
  await page.fill('[data-campo=proveedor]', 'Frigorífico Sur');
  // agregar uno que no estaba en el pedido, con el buscador
  await page.locator('#buscar').pressSequentially('sardo');
  await page.click('.resultado[data-add="FIA-001"]');
  await page.waitForSelector('.fila-ingreso[data-id="FIA-001"]');
  assert.equal(await page.inputValue('.fila-ingreso[data-id="FIA-001"] [data-cant]'), '');
  // sin cantidad no deja guardar
  await page.click('[data-acc="guardar-ingreso"]');
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('Falta la cantidad de Queso sardo'));
  assert.equal(back.hojas.ingresos, undefined);
  // el borrador sobrevive a una recarga
  await page.reload(); await page.waitForSelector('.fila-ingreso[data-id="FIA-001"]');
  assert.equal(await page.inputValue('.fila-ingreso[data-id="CAR-001"] [data-cant]'), '100');
  assert.equal(await page.inputValue('[data-campo=proveedor]'), 'Frigorífico Sur');
  await page.fill('.fila-ingreso[data-id="FIA-001"] [data-cant]', '2,5');
  // quitar un producto (si hubiera más del pedido, se dejan solo Lomo, Nalga y Queso)
  const otros = await page.$$eval('.fila-ingreso', (fs) => fs.map((f) => f.dataset.id).filter((id) => !['CAR-001', 'CAR-011', 'FIA-001'].includes(id)));
  for (const id of otros) await page.click(`.fila-ingreso[data-id="${id}"] [data-quitar]`);
  await page.screenshot({ path: 'tests/capturas/ingreso.png', fullPage: true }).catch(() => {});
  await page.click('[data-acc="guardar-ingreso"]');
  await page.waitForFunction(() => document.getElementById('historial').textContent.includes('guardado en la planilla'));
  let filas = back.hojas.ingresos.filas.slice(1);
  assert.equal(filas.length, 3);
  const de = (id) => filas.find((r) => r[5] === id);
  assert.equal(de('CAR-001')[8], 100); assert.equal(de('FIA-001')[8], 2.5); assert.equal(de('CAR-001')[3], 'Frigorífico Sur');
  // Nalga: se pide en kg y se cuenta en kg -> viene con lo pedido
  assert.equal(de('CAR-011')[8], await page.evaluate(() => window.__stock.estado.pedido.items.find((i) => i.producto_id === 'CAR-011').cantidad));
  // el formulario queda limpio para el próximo
  assert.equal(await page.locator('.fila-ingreso').count(), 0);
  assert.equal(await page.inputValue('[data-campo=proveedor]'), '');

  // ---- Editar el ingreso: reemplaza, no duplica ----
  await page.click('[data-editar]');
  await page.waitForSelector('.fila-ingreso[data-id="CAR-001"]');
  assert.match(await page.textContent('h1'), /Editar ingreso/);
  await page.fill('.fila-ingreso[data-id="CAR-001"] [data-cant]', '90');
  await page.click('[data-acc="guardar-ingreso"]');
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('Ingreso actualizado'));
  for (let i = 0; i < 30 && back.hojas.ingresos.filas.slice(1).find((r) => r[5] === 'CAR-001')[8] !== 90; i++) await page.waitForTimeout(100);
  filas = back.hojas.ingresos.filas.slice(1);
  assert.equal(filas.length, 3);
  assert.equal(filas.find((r) => r[5] === 'CAR-001')[8], 90);
  assert.equal(await page.locator('.fila-hist').count(), 1);

  // ---- Sin conexión: queda en cola y sale al volver la señal ----
  await ctx.setOffline(true);
  await page.locator('#buscar').pressSequentially('pulpa maracuya');
  await page.click('.resultado >> nth=0');
  await page.locator('.fila-ingreso [data-cant]').first().fill('3');
  await page.click('[data-acc="guardar-ingreso"]');
  await page.waitForFunction(() => document.getElementById('historial').textContent.includes('en cola'));
  assert.equal(new Set(back.hojas.ingresos.filas.slice(1).map((r) => r[1])).size, 1);
  await ctx.setOffline(false);
  await page.waitForFunction(() => !document.getElementById('historial').textContent.includes('en cola'), null, { timeout: 8000 });
  assert.equal(new Set(back.hojas.ingresos.filas.slice(1).map((r) => r[1])).size, 2);

  // ---- Consumo ----
  await page.goto('http://localhost:8765/#/consumo');
  await page.waitForSelector('.fila-cons[data-id="CAR-001"]');
  const fila = async (id) => (await page.locator(`.fila-cons[data-id="${id}"]`).innerText()).replace(/\s+/g, ' ');
  assert.match(await fila('CAR-001'), /30 \+90 20 100/);   // 30 + 90 − 20
  const nalga = de('CAR-011')[8];
  assert.match(await fila('CAR-011'), new RegExp(`5 \\+${String(nalga).replace('.', ',')} 0 ${String(5 + nalga).replace('.', ',')}`));
  assert.match(await fila('CAR-002'), /1 — 5 -4/);
  assert.ok(await page.locator('.fila-cons.rev[data-id="CAR-002"]').count() === 1, 'negativo marcado para revisar');
  assert.equal(await page.locator('.fila-cons[data-id="FIA-001"]').count(), 0, 'sin conteo anterior: sin dato');
  assert.match(await page.textContent('.resumen-cons'), /3\s*con consumo\s*1\s*para revisar/);
  assert.match(await page.textContent('.aviso'), /Conteo incompleto/);
  await page.screenshot({ path: 'tests/capturas/consumo.png', fullPage: true }).catch(() => {});
  await page.check('[data-acc="solo-revisar"]');
  assert.equal(await page.locator('.fila-cons:not(.enc)').count(), 1);
  await page.uncheck('[data-acc="solo-revisar"]');
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('[data-acc=excel-cons]')]);
  assert.equal(descarga.suggestedFilename(), `consumo-${semana}.csv`);
  const csv = fs.readFileSync(await descarga.path(), 'utf8');
  assert.match(csv, /"Carnes";"Lomo 130 grs";"unidad";30;90;20;100;/);
  assert.match(csv, /;-4;SI/);

  // ---- Celular: sin scroll horizontal ----
  const cel = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await cel.route('https://script.google.com/**', async (route) => {
    const req = route.request(); const url = new URL(req.url());
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(req.method() === 'POST' ? { ok: true } : back.get(Object.fromEntries(url.searchParams))) });
  });
  await cel.addInitScript(() => localStorage.setItem('stock.url.v1', 'https://script.google.com/macros/s/TEST/exec'));
  const p2 = await cel.newPage();
  for (const r of ['', '#/ingreso', '#/consumo']) {
    await p2.goto('http://localhost:8765/' + r); await p2.waitForSelector('.pantalla');
    if (r === '#/consumo') await p2.waitForSelector('.fila-cons:not(.enc)');
    if (r === '#/ingreso') { await p2.locator('#buscar').pressSequentially('lomo'); await p2.click('.resultado >> nth=0'); }
    await p2.screenshot({ path: `tests/capturas/cel${r.replace('#/', '-') || '-inicio'}.png`, fullPage: true }).catch(() => {});
    assert.ok(!(await p2.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), 'scroll horizontal en celular ' + r);
  }

  assert.deepEqual(errores, []);
  console.log('INGRESOS Y CONSUMO OK');
  await browser.close();
})().catch((e) => { console.error('FALLA:', e.message, (e.stack || '').split('\n').find((l) => l.includes('e2e-ingresos'))); process.exit(1); });
