// Fase 4 backend: historial de consumo y temporadas. Correr: node tests/backend-pronostico.js
const assert = require('assert');
const { crear } = require('./mock-apps-script');
const b = crear();
let r = b.get({ accion: 'pronostico' });
assert.ok(r.ok); assert.deepEqual(r.historial, []);
// la hoja temporadas se crea sola con los valores iniciales
assert.ok(b.hojas.temporadas);
assert.ok(r.temporadas.length >= 8);
const verano = r.temporadas.find((t) => t.nombre === 'Temporada de verano');
assert.deepEqual(verano, { desde: '2027-01-01', hasta: '2027-02-28', nombre: 'Temporada de verano', factor: 2.5 });
const env = (id, sem, items) => b.post(JSON.stringify({ tipo: 'conteo', envio_id: id, semana: sem, area_id: 'cn', area: 'CN', responsable: 'x', enviado_en: sem + 'T15:00:00Z', items }));
const it = (p, c) => ({ orden: 0, producto_id: p, nombre: p, cantidad: c, unidad: 'kg' });
env('a', '2026-11-30', [it('P1', 50), it('P2', 3)]);
env('b', '2026-12-07', [it('P1', 40), it('P2', 3)]);
env('c', '2026-12-14', [it('P1', 30), it('P2', 3)]);
b.post(JSON.stringify({ tipo: 'ingreso', ingreso_id: 'i', fecha: '2026-12-16', items: [{ producto_id: 'P1', cantidad: 20 }] }));
env('d', '2026-12-21', [it('P1', 35)]);
r = b.get({ accion: 'pronostico' });
assert.equal(r.historial.length, 3);
assert.deepEqual(r.historial.map((h) => h.cons.P1), [10, 10, 15]);   // 30 + 20 − 35 = 15
assert.deepEqual(r.historial.map((h) => h.cons.P2), [0, 0, undefined]); // la última semana P2 no se contó
assert.equal(r.historial[2].desde, '2026-12-14'); assert.equal(r.historial[2].hasta, '2026-12-21');
assert.equal(r.ultima_semana, '2026-12-21'); assert.equal(r.stock_ultimo.P1, 35);
// el encargado edita un factor en la planilla y se respeta (y no se vuelve a sembrar)
b.hojas.temporadas.filas[2][3] = 3;
assert.equal(b.get({ accion: 'pronostico' }).temporadas.find((t) => t.nombre === 'Temporada de verano').factor, 3);
assert.equal(b.hojas.temporadas.filas.length - 1, r.temporadas.length);
assert.equal(b.get({}).version, 4);
console.log('BACKEND PRONOSTICO OK');
