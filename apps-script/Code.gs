/**
 * Backend de la app de stock (Fases 1 y 2).
 * Hojas: "conteos" (lo que mandan las tablets), "parametros" (mínimo, máximo y presentación de compra,
 * editables por el encargado) y "pedidos" (cada pedido que se descarga o comparte).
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
  if (p.accion !== 'anterior') return json_({ ok: true, app: 'stock', version: 2 });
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
