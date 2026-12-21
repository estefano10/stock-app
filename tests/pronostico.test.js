// Fase 4: lógica del pronóstico. Correr: node tests/pronostico.test.js
const assert = require('assert');
const P = require('../pronostico.js');
const T = [
  { desde: '2027-01-01', hasta: '2027-02-28', nombre: 'Verano', factor: 2.5 },
  { desde: '2027-07-09', hasta: '2027-07-11', nombre: 'FSL', factor: 1.4 },
  { desde: '2027-07-10', hasta: '2027-07-25', nombre: 'Invierno', factor: 1.6 }
];
// factor por día: el mayor que aplica
assert.equal(P.factorDia('2026-12-15', T), 1);
assert.equal(P.factorDia('2027-01-10', T), 2.5);
assert.equal(P.factorDia('2027-07-09', T), 1.4);
assert.equal(P.factorDia('2027-07-10', T), 1.6);   // se superponen: gana el mayor
// factor de un período: promedio de los días (una semana con 3 días de FSL)
assert.equal(P.factorPeriodo('2027-08-12', '2027-08-18', [{ desde: '2027-08-14', hasta: '2027-08-16', factor: 1.4 }]), 1.171);
// semana que cruza el inicio del verano: 2 días normales + 5 de verano
assert.equal(P.factorPeriodo('2026-12-30', '2027-01-05', T), 2.071);

// sin historial: no hay pronóstico; el pedido usa la regla de mín/máx
assert.deepEqual(P.pronosticar([], T, '2026-12-21'), {});
assert.equal(P.sugerir({ s: 20, mn: 37, mx: 124 }), 104);
assert.equal(P.sugerir({ s: 50, mn: 37, mx: 124 }), 0);
assert.equal(P.sugerir({ s: 3 }), null);           // sin máx ni historial: no sugiere
assert.equal(P.sugerir({ s: undefined, mx: 10 }), null);

// historial: consumo 10, 10, 16 por semana, sin temporada
const H = [
  { desde: '2026-11-30', hasta: '2026-12-07', cons: { A: 10, B: 0, C: -5 } },
  { desde: '2026-12-07', hasta: '2026-12-14', cons: { A: 10, B: 0 } },
  { desde: '2026-12-14', hasta: '2026-12-21', cons: { A: 16, B: 0 } }
];
let pr = P.pronosticar(H, [], '2026-12-21');
assert.equal(pr.A.n, 3);
assert.equal(pr.A.base, 13);                       // (10·1 + 10·2 + 16·3) / 6
assert.equal(pr.A.previsto, 13);
assert.equal(pr.C, undefined);                     // consumos negativos no se usan
// la próxima semana cae en verano: × 2.5 sobre lo que quede de días en enero
pr = P.pronosticar(H, T, '2027-01-04');
assert.equal(pr.A.previsto, 32.5);
// consumo de una semana de verano se "desestacionaliza": 25 en verano = 10 normal
pr = P.pronosticar([{ desde: '2027-01-04', hasta: '2027-01-11', cons: { A: 25 } }], T, '2027-03-01');
assert.equal(pr.A.base, 10); assert.equal(pr.A.previsto, 10);
// si entre conteos pasaron 14 días, se lleva a consumo semanal
pr = P.pronosticar([{ desde: '2026-11-30', hasta: '2026-12-14', cons: { A: 20 } }], [], '2026-12-14');
assert.equal(pr.A.base, 10);

// pedido: con 3 semanas de datos se mezcla 75% consumo + 25% mín/máx
const prev = { previsto: 13, n: 3 };
// por consumo: 13 × 1.25 − 5 = 11.25 ; por máx: 30 − 5 = 25 ; mezcla: 0.75·11.25 + 0.25·25 = 14.6875 -> 14.7
assert.equal(P.sugerir({ s: 5, mn: 10, mx: 30, prev }), 14.7);
// sin máx: solo consumo (redondea para arriba a 0,1)
assert.equal(P.sugerir({ s: 5, prev }), 11.3);
// con 4+ semanas manda el consumo
assert.equal(P.sugerir({ s: 5, mn: 10, mx: 30, prev: { previsto: 13, n: 6 } }), 11.3);
// stock alto: no pide
assert.equal(P.sugerir({ s: 40, prev }), 0);

// alertas
const H2 = [
  { desde: '2026-11-09', hasta: '2026-11-16', cons: { A: 10, B: 0, D: 8 } },
  { desde: '2026-11-16', hasta: '2026-11-23', cons: { A: 10, B: 0, D: 8 } },
  { desde: '2026-11-23', hasta: '2026-11-30', cons: { A: 10, B: 0, D: 8 } },
  { desde: '2026-11-30', hasta: '2026-12-07', cons: { A: 25, B: 0, D: 2 } }
];
const al = P.alertas(H2, [], { A: 5, B: 12, D: 3 });
assert.deepEqual(al.sinMovimiento, [{ id: 'B', semanas: 4, stock: 12 }]);
assert.deepEqual(al.sube.map((x) => [x.id, x.cambio]), [['A', 150]]);
assert.deepEqual(al.baja.map((x) => [x.id, x.cambio]), [['D', -75]]);
// sin movimiento pero sin stock: no es alerta
assert.equal(P.alertas(H2, [], { B: 0 }).sinMovimiento.length, 0);
// pocas semanas: sin alertas de tendencia
assert.deepEqual(P.alertas(H2.slice(0, 2), [], {}).sube, []);
console.log('PRONOSTICO OK');
