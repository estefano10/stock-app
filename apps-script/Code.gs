/**
 * Backend de la app de stock (Fases 1 a 4).
 * Hojas: "conteos" (lo que mandan las tablets), "parametros" (mínimo, máximo y presentación de compra,
 * editables por el encargado), "pedidos" (cada pedido que se descarga o comparte) e "ingresos"
 * (mercadería recibida, para calcular el consumo real) y "temporadas" (factores de temporada, editables).
 * Publicar: Implementar > Nueva implementación > Aplicación web
 *   - Ejecutar como: yo   - Quién tiene acceso: cualquier persona
 * Copiar la URL que termina en /exec y pegarla en la app (Inicio > Configuración).
 */
// ID de la planilla (el código largo de su URL). Vacío = la planilla a la que está pegado el script.
const PLANILLA_ID = '';
const HOJA = 'conteos';
const COLUMNAS = ['recibido', 'envio_id', 'semana', 'area_id', 'area', 'responsable', 'enviado_en',
  'orden', 'producto_id', 'nombre', 'subzona', 'cantidad', 'unidad', 'contado', 'catalogo_version'];

function hoja_() {
  const ss = PLANILLA_ID ? SpreadsheetApp.openById(PLANILLA_ID) : SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(HOJA);
  if (!sh) {
    sh = ss.insertSheet(HOJA);
    sh.appendRow(COLUMNAS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, COLUMNAS.length).setFontWeight('bold');
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const d = JSON.parse(e.postData.contents);
    if (d && d.tipo === 'parametros_init') return json_(parametrosInit_(d));
    if (d && d.tipo === 'pedido') return json_(guardarPedido_(d));
    if (d && d.tipo === 'ingreso') return json_(guardarIngreso_(d));
    const error = validar_(d);
    if (error) return json_({ ok: false, error: error });
    const sh = hoja_();
    // idempotente: si la app reintenta el mismo envío, no se duplica
    const n = sh.getLastRow();
    if (n > 1) {
      const ids = sh.getRange(2, 2, n - 1, 1).getValues();
      for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] === d.envio_id) return json_({ ok: true, duplicado: true });
    }
    const ahora = new Date();
    const filas = d.items.map(function (it) {
      const contado = it.cantidad !== null && it.cantidad !== undefined;
      return [ahora, d.envio_id, "'" + d.semana, // como texto, para que no se corra de día por zona horaria
        d.area_id, d.area, d.responsable, d.enviado_en,
        it.orden, it.producto_id, it.nombre, it.subzona || '', contado ? Number(it.cantidad) : '', it.unidad,
        contado ? 'SI' : 'NO', d.catalogo_version || ''];
    });
    sh.getRange(n + 1, 1, filas.length, COLUMNAS.length).setValues(filas);
    return json_({ ok: true, filas: filas.length });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function validar_(d) {
  if (!d || d.tipo !== 'conteo') return 'tipo inválido';
  if (!d.envio_id || !/^\d{4}-\d{2}-\d{2}$/.test(d.semana || '')) return 'faltan envio_id o semana';
  if (!d.area_id || !Array.isArray(d.items) || !d.items.length || d.items.length > 500) return 'items inválidos';
  for (let i = 0; i < d.items.length; i++) {
    const c = d.items[i].cantidad;
    if (!d.items[i].producto_id) return 'item sin producto_id';
    if (c !== null && (typeof c !== 'number' || !isFinite(c) || c < 0 || c > 100000)) return 'cantidad inválida en ' + d.items[i].producto_id;
  }
  return null;
}

/**
 * GET ?accion=anterior&antes=YYYY-MM-DD
 * Devuelve el último conteo de cada área de la semana más reciente anterior a "antes".
 * Formato: { ok, semana, areas: { area_id: { "producto_id|subzona": cantidad } } }
 */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.accion === 'stock') return json_(stock_(p.semana));
  if (p.accion === 'parametros') return json_(parametros_());
  if (p.accion === 'consumo') return json_(consumo_(p.semana));
  if (p.accion === 'pronostico') return json_(pronostico_());
  if (p.accion !== 'anterior') return json_({ ok: true, app: 'stock', version: 4 });
  const antes = p.antes || '9999-12-31';
  const sh = hoja_();
  const n = sh.getLastRow();
  if (n < 2) return json_({ ok: true, semana: null, areas: {} });
  const datos = sh.getRange(2, 1, n - 1, COLUMNAS.length).getValues();
  const semanaTxt = function (v) { return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(v); };
  let semana = null;
  datos.forEach(function (r) { const s = semanaTxt(r[2]); if (s < antes && (!semana || s > semana)) semana = s; });
  if (!semana) return json_({ ok: true, semana: null, areas: {} });
  // el último envío de cada área en esa semana gana
  const ultimoEnvio = {};
  datos.forEach(function (r) { if (semanaTxt(r[2]) === semana) ultimoEnvio[r[3]] = r[1]; });
  const areas = {};
  datos.forEach(function (r) {
    if (semanaTxt(r[2]) !== semana || ultimoEnvio[r[3]] !== r[1] || r[13] !== 'SI') return;
    areas[r[3]] = areas[r[3]] || {};
    const k = r[8] + '|' + r[10];
    areas[r[3]][k] = (areas[r[3]][k] || 0) + Number(r[11]);
  });
  return json_({ ok: true, semana: semana, areas: areas });
}

// ---------------- Fase 2: pedido ----------------
const PARAM_COLS = ['producto_id', 'nombre', 'categoria', 'unidad_conteo', 'presentacion_compra', 'stock_min', 'stock_max', 'notas'];
const PEDIDO_COLS = ['guardado', 'pedido_id', 'semana', 'encargado', 'producto_id', 'nombre', 'categoria', 'stock', 'cantidad', 'unidad_compra'];

function libro_() { return PLANILLA_ID ? SpreadsheetApp.openById(PLANILLA_ID) : SpreadsheetApp.getActive(); }
function hojaCon_(nombre, cols) {
  const ss = libro_();
  let sh = ss.getSheetByName(nombre);
  if (!sh) {
    sh = ss.insertSheet(nombre);
    sh.appendRow(cols);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, cols.length).setFontWeight('bold');
  }
  return sh;
}
function semanaTxt_(v) { return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(v); }

/** Stock total por producto: el último envío de cada área en la semana pedida. */
function stock_(semana) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(semana || '')) return { ok: false, error: 'semana inválida' };
  const sh = hoja_();
  const n = sh.getLastRow();
  const res = { ok: true, semana: semana, areas: {}, stock: {}, contado: {} };
  if (n < 2) return res;
  const datos = sh.getRange(2, 1, n - 1, COLUMNAS.length).getValues().filter(function (r) { return semanaTxt_(r[2]) === semana; });
  const ultimo = {};
  datos.forEach(function (r) { ultimo[r[3]] = { envio: r[1], area: r[4], responsable: r[5], enviado_en: r[6] }; });
  Object.keys(ultimo).forEach(function (a) { res.areas[a] = { area: ultimo[a].area, responsable: ultimo[a].responsable, enviado_en: ultimo[a].enviado_en }; });
  datos.forEach(function (r) {
    if (ultimo[r[3]].envio !== r[1] || r[13] !== 'SI') return;
    res.stock[r[8]] = Math.round(((res.stock[r[8]] || 0) + Number(r[11])) * 1000) / 1000;
    res.contado[r[8]] = true;
  });
  return res;
}

/** Parámetros que el encargado edita a mano en la hoja "parametros". */
function parametros_() {
  const sh = libro_().getSheetByName('parametros');
  if (!sh || sh.getLastRow() < 2) return { ok: true, existe: !!sh, parametros: {} };
  const datos = sh.getRange(2, 1, sh.getLastRow() - 1, PARAM_COLS.length).getValues();
  const out = {};
  datos.forEach(function (r) {
    if (!r[0]) return;
    out[r[0]] = { pc: String(r[4] || ''), mn: r[5] === '' ? null : Number(r[5]), mx: r[6] === '' ? null : Number(r[6]) };
  });
  return { ok: true, existe: true, parametros: out };
}

/** Crea la hoja "parametros" con los valores sugeridos (solo agrega productos que no estén). */
function parametrosInit_(d) {
  if (!Array.isArray(d.filas) || d.filas.length > 2000) return { ok: false, error: 'filas inválidas' };
  {  // doPost ya tiene el lock
    const sh = hojaCon_('parametros', PARAM_COLS);
    const n = sh.getLastRow();
    const hay = {};
    if (n > 1) sh.getRange(2, 1, n - 1, 1).getValues().forEach(function (r) { hay[r[0]] = true; });
    const nuevas = d.filas.filter(function (f) { return f && f.producto_id && !hay[f.producto_id]; }).map(function (f) {
      return [f.producto_id, f.nombre || '', f.categoria || '', f.unidad || '', f.presentacion || '',
        typeof f.min === 'number' ? f.min : '', typeof f.max === 'number' ? f.max : '', f.max != null ? 'sugerido (editar)' : ''];
    });
    if (nuevas.length) sh.getRange(n + 1, 1, nuevas.length, PARAM_COLS.length).setValues(nuevas);
    return { ok: true, agregadas: nuevas.length };
  }
}

/** Guarda un pedido (idempotente por pedido_id: si se vuelve a mandar, reemplaza). */
function guardarPedido_(d) {
  if (!d.pedido_id || !/^\d{4}-\d{2}-\d{2}$/.test(d.semana || '') || !Array.isArray(d.items) || d.items.length > 1000) return { ok: false, error: 'pedido inválido' };
  {  // doPost ya tiene el lock
    const sh = hojaCon_('pedidos', PEDIDO_COLS);
    const n = sh.getLastRow();
    if (n > 1) {
      const ids = sh.getRange(2, 2, n - 1, 1).getValues();
      for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] === d.pedido_id) sh.deleteRow(i + 2);
    }
    const ahora = new Date();
    const filas = d.items.map(function (it) {
      return [ahora, d.pedido_id, "'" + d.semana, d.encargado || '', it.producto_id, it.nombre || '', it.categoria || '',
        typeof it.stock === 'number' ? it.stock : '', Number(it.cantidad) || 0, it.unidad_compra || ''];
    });
    if (filas.length) sh.getRange(sh.getLastRow() + 1, 1, filas.length, PEDIDO_COLS.length).setValues(filas);
    return { ok: true, filas: filas.length };
  }
}

// ---------------- Fase 3: ingresos y consumo ----------------
const INGRESO_COLS = ['registrado', 'ingreso_id', 'fecha', 'proveedor', 'responsable', 'producto_id', 'nombre', 'categoria', 'cantidad', 'unidad'];
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
function fechaTxt_(v) { return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(v); }

/** Guarda un ingreso de mercadería (idempotente por ingreso_id: si se edita y se vuelve a mandar, reemplaza). */
function guardarIngreso_(d) {
  if (!d.ingreso_id || !FECHA_RE.test(d.fecha || '') || !Array.isArray(d.items) || d.items.length > 500) return { ok: false, error: 'ingreso inválido' };
  for (let i = 0; i < d.items.length; i++) {
    const c = d.items[i].cantidad;
    if (!d.items[i].producto_id || typeof c !== 'number' || !isFinite(c) || c < 0 || c > 100000) return { ok: false, error: 'cantidad inválida' };
  }
  const sh = hojaCon_('ingresos', INGRESO_COLS);  // doPost ya tiene el lock
  const n = sh.getLastRow();
  if (n > 1) {
    const ids = sh.getRange(2, 2, n - 1, 1).getValues();
    for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] === d.ingreso_id) sh.deleteRow(i + 2);
  }
  const ahora = new Date();
  const filas = d.items.map(function (it) {
    return [ahora, d.ingreso_id, "'" + d.fecha, String(d.proveedor || '').slice(0, 80), String(d.responsable || '').slice(0, 60),
      it.producto_id, it.nombre || '', it.categoria || '', Number(it.cantidad), it.unidad || ''];
  });
  if (filas.length) sh.getRange(sh.getLastRow() + 1, 1, filas.length, INGRESO_COLS.length).setValues(filas);
  return { ok: true, filas: filas.length };
}

/** Stock de una semana (último envío de cada área) y la fecha del último conteo de esa semana. */
function stockSemana_(datos, semana) {
  const ultimo = {};
  let fecha = '';
  datos.forEach(function (r) { if (semanaTxt_(r[2]) === semana) ultimo[r[3]] = r[1]; });
  const stock = {};
  datos.forEach(function (r) {
    if (semanaTxt_(r[2]) !== semana || ultimo[r[3]] !== r[1]) return;
    const f = r[6] ? fechaTxt_(new Date(r[6])) : fechaTxt_(r[0]);
    if (f > fecha) fecha = f;
    if (r[13] !== 'SI') return;
    stock[r[8]] = Math.round(((stock[r[8]] || 0) + Number(r[11])) * 1000) / 1000;
  });
  return { stock: stock, fecha: fecha, areas: Object.keys(ultimo).length };
}

/**
 * GET ?accion=consumo&semana=YYYY-MM-DD (opcional: por defecto la última semana contada)
 * Consumo = stock de la semana anterior + ingresos entre los dos conteos − stock de esta semana.
 * Un ingreso cuenta si su fecha es posterior al conteo anterior y no posterior al conteo actual.
 */
function consumo_(semana) {
  const datos = datosConteos_();
  const semanas = semanasDe_(datos);
  if (!semanas.length) return { ok: true, semana: null, anterior: null, semanas: [], filas: {} };
  const w = FECHA_RE.test(semana || '') && semanas.indexOf(semana) >= 0 ? semana : semanas[semanas.length - 1];
  const i = semanas.indexOf(w);
  const act = stockSemana_(datos, w);
  const res = { ok: true, semana: w, anterior: null, semanas: semanas, hasta: act.fecha, areas: act.areas, filas: {} };
  if (i === 0) return res;
  const ant = stockSemana_(datos, semanas[i - 1]);
  res.anterior = semanas[i - 1]; res.desde = ant.fecha; res.areas_anterior = ant.areas;
  const ing = ingresosEntre_(filasIngresos_(), ant.fecha, act.fecha);
  const ids = {};
  [ant.stock, act.stock, ing].forEach(function (o) { Object.keys(o).forEach(function (k) { ids[k] = true; }); });
  Object.keys(ids).forEach(function (id) {
    res.filas[id] = { ant: id in ant.stock ? ant.stock[id] : null, ing: ing[id] || 0, act: id in act.stock ? act.stock[id] : null };
  });
  return res;
}
function datosConteos_() {
  const sh = hoja_();
  const n = sh.getLastRow();
  return n > 1 ? sh.getRange(2, 1, n - 1, COLUMNAS.length).getValues() : [];
}
function semanasDe_(datos) {
  const semanas = [];
  datos.forEach(function (r) { const s = semanaTxt_(r[2]); if (semanas.indexOf(s) < 0) semanas.push(s); });
  return semanas.sort();
}
function filasIngresos_() {
  const shi = libro_().getSheetByName('ingresos');
  return shi && shi.getLastRow() > 1 ? shi.getRange(2, 1, shi.getLastRow() - 1, INGRESO_COLS.length).getValues() : [];
}
/** Ingresos por producto con fecha posterior a "desde" y no posterior a "hasta". */
function ingresosEntre_(filas, desde, hasta) {
  const ing = {};
  filas.forEach(function (r) {
    const f = fechaTxt_(r[2]);
    if (f > desde && f <= hasta) ing[r[5]] = Math.round(((ing[r[5]] || 0) + Number(r[8])) * 1000) / 1000;
  });
  return ing;
}

// ---------------- Fase 4: pronóstico estacional ----------------
const TEMP_COLS = ['desde', 'hasta', 'nombre', 'factor', 'notas'];
// Valores iniciales: factores del plan, a validar con el negocio. Se editan en la hoja "temporadas".
const TEMPORADAS_INICIALES = [
  ['2026-12-26', '2026-12-31', 'Fiestas de fin de año', 2, 'a validar'],
  ['2027-01-01', '2027-02-28', 'Temporada de verano', 2.5, 'a validar'],
  ['2027-03-24', '2027-03-28', 'Semana Santa', 2, 'a validar'],
  ['2027-04-02', '2027-04-04', 'Fin de semana largo (Malvinas)', 1.4, 'a validar'],
  ['2027-06-19', '2027-06-21', 'Fin de semana largo (Güemes y Belgrano)', 1.4, 'a validar'],
  ['2027-07-09', '2027-07-11', 'Fin de semana largo (Independencia)', 1.4, 'a validar'],
  ['2027-07-10', '2027-07-25', 'Vacaciones de invierno Córdoba', 1.6, 'a validar'],
  ['2027-08-14', '2027-08-16', 'Fin de semana largo (San Martín)', 1.4, 'a validar'],
  ['2027-10-09', '2027-10-11', 'Fin de semana largo (Diversidad Cultural)', 1.4, 'a validar'],
  ['2027-12-26', '2027-12-31', 'Fiestas de fin de año', 2, 'a validar']
];
function temporadas_() {
  let sh = libro_().getSheetByName('temporadas');
  if (!sh) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      sh = libro_().getSheetByName('temporadas');
      if (!sh) {
        sh = hojaCon_('temporadas', TEMP_COLS);
        sh.getRange(2, 1, TEMPORADAS_INICIALES.length, TEMP_COLS.length).setValues(TEMPORADAS_INICIALES.map(function (t) { return ["'" + t[0], "'" + t[1], t[2], t[3], t[4]]; }));
      }
    } finally { lock.releaseLock(); }
  }
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, TEMP_COLS.length).getValues()
    .map(function (r) { return { desde: fechaTxt_(r[0]), hasta: fechaTxt_(r[1]), nombre: String(r[2] || ''), factor: Number(r[3]) }; })
    .filter(function (t) { return FECHA_RE.test(t.desde) && FECHA_RE.test(t.hasta) && t.factor > 0; });
}
/** GET ?accion=pronostico: consumo de las últimas 8 semanas (por par de conteos) y el calendario de temporadas. */
function pronostico_() {
  const datos = datosConteos_();
  const semanas = semanasDe_(datos).slice(-9);
  const ingresos = filasIngresos_();
  const stocks = semanas.map(function (w) { return stockSemana_(datos, w); });
  const historial = [];
  for (let i = 1; i < semanas.length; i++) {
    const ant = stocks[i - 1], act = stocks[i];
    const ing = ingresosEntre_(ingresos, ant.fecha, act.fecha);
    const cons = {};
    Object.keys(act.stock).forEach(function (id) {
      if (!(id in ant.stock)) return;
      cons[id] = Math.round((ant.stock[id] + (ing[id] || 0) - act.stock[id]) * 1000) / 1000;
    });
    historial.push({ semana: semanas[i], anterior: semanas[i - 1], desde: ant.fecha, hasta: act.fecha, cons: cons });
  }
  const ultimo = stocks.length ? stocks[stocks.length - 1] : null;
  return { ok: true, historial: historial, temporadas: temporadas_(), ultima_semana: semanas[semanas.length - 1] || null, stock_ultimo: ultimo ? ultimo.stock : {} };
}
