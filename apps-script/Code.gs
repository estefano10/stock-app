/**
 * Backend de la app de stock (Fase 1).
 * Recibe los conteos de la app y los guarda en la hoja "conteos" de esta planilla.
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
  if (p.accion !== 'anterior') return json_({ ok: true, app: 'stock', version: 1 });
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
