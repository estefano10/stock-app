// Fase 3 backend: ingresos y consumo. Correr: node tests/backend-ingresos.js
const assert=require('assert');const {crear}=require('./mock-apps-script');
const b=crear();
const env=(id,sem,fecha,items)=>b.post(JSON.stringify({tipo:'conteo',envio_id:id,semana:sem,area_id:'cn',area:'CN',responsable:'x',enviado_en:fecha+'T15:00:00Z',catalogo_version:2,items}));
assert.equal(b.get({accion:'consumo'}).semana,null);
env('a','2026-12-14','2026-12-14',[{orden:0,producto_id:'P1',nombre:'p1',cantidad:10,unidad:'kg'},{orden:1,producto_id:'P2',nombre:'p2',cantidad:5,unidad:'u'},{orden:2,producto_id:'P3',nombre:'p3',cantidad:null,unidad:'u'}]);
let r=b.get({accion:'consumo'}); assert.equal(r.semana,'2026-12-14'); assert.equal(r.anterior,null);
env('b','2026-12-21','2026-12-21',[{orden:0,producto_id:'P1',nombre:'p1',cantidad:4,unidad:'kg'},{orden:1,producto_id:'P2',nombre:'p2',cantidad:6,unidad:'u'},{orden:2,producto_id:'P3',nombre:'p3',cantidad:2,unidad:'u'}]);
assert.ok(b.post(JSON.stringify({tipo:'ingreso',ingreso_id:'i1',fecha:'2026-12-16',proveedor:'Frigo',responsable:'E',items:[{producto_id:'P1',cantidad:3},{producto_id:'P2',cantidad:2}]})).ok);
assert.ok(b.post(JSON.stringify({tipo:'ingreso',ingreso_id:'i2',fecha:'2026-12-14',items:[{producto_id:'P1',cantidad:100}]})).ok); // mismo día del conteo anterior: no cuenta
assert.ok(b.post(JSON.stringify({tipo:'ingreso',ingreso_id:'i3',fecha:'2026-12-22',items:[{producto_id:'P1',cantidad:100}]})).ok); // después: no cuenta
// editar i1 reemplaza
assert.ok(b.post(JSON.stringify({tipo:'ingreso',ingreso_id:'i1',fecha:'2026-12-16',items:[{producto_id:'P1',cantidad:4},{producto_id:'P2',cantidad:2}]})).ok);
assert.equal(b.hojas.ingresos.filas.length-1,4);
assert.equal(b.post(JSON.stringify({tipo:'ingreso',ingreso_id:'x',fecha:'mal',items:[]})).ok,false);
assert.equal(b.post(JSON.stringify({tipo:'ingreso',ingreso_id:'x',fecha:'2026-12-16',items:[{producto_id:'P1',cantidad:-1}]})).ok,false);
r=b.get({accion:'consumo',semana:'2026-12-21'});
assert.equal(r.anterior,'2026-12-14'); assert.equal(r.desde,'2026-12-14'); assert.equal(r.hasta,'2026-12-21');
assert.deepEqual(r.filas.P1,{ant:10,ing:4,act:4});   // consumo 10
assert.deepEqual(r.filas.P2,{ant:5,ing:2,act:6});    // consumo 1
assert.deepEqual(r.filas.P3,{ant:null,ing:0,act:2}); // sin dato
assert.deepEqual(b.get({accion:'consumo',semana:'2026-12-14'}).filas,{});
console.log('BACKEND CONSUMO OK');
