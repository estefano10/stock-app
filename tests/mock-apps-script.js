// Ejecuta apps-script/Code.gs en Node con una planilla falsa en memoria (para los tests).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function crear() {
  const hojas = {};
  class Hoja {
    constructor(nombre) { this.nombre = nombre; this.filas = []; }
    appendRow(r) { this.filas.push(r.map(limpiar)); }
    setFrozenRows() {}
    getLastRow() { return this.filas.length; }
    deleteRow(n) { this.filas.splice(n - 1, 1); }
    getRange(r, c, nr = 1, nc = 1) {
      const h = this;
      return {
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (h.filas[r - 1 + i] || [])[c - 1 + j] ?? '')),
        setValues: (vals) => vals.forEach((fila, i) => { h.filas[r - 1 + i] = h.filas[r - 1 + i] || []; fila.forEach((v, j) => { h.filas[r - 1 + i][c - 1 + j] = limpiar(v); }); }),
        setFontWeight: () => {}
      };
    }
  }
  // Sheets guarda "'2026-12-21" como el texto 2026-12-21
  const limpiar = (v) => (typeof v === 'string' && v.startsWith("'")) ? v.slice(1) : v;
  const libro = {
    getSheetByName: (n) => hojas[n] || null,
    insertSheet: (n) => (hojas[n] = new Hoja(n))
  };
  const ctx = {
    SpreadsheetApp: { getActive: () => libro, openById: () => libro },
    ContentService: { createTextOutput: (t) => ({ texto: t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { formatDate: (d) => d.toISOString().slice(0, 10) },
    Session: { getScriptTimeZone: () => 'America/Argentina/Cordoba' },
    Date, JSON, Math, Number, String, Array, Object, isFinite
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8'), ctx);
  return {
    hojas,
    get: (params) => JSON.parse(ctx.doGet({ parameter: params }).texto),
    post: (body) => JSON.parse(ctx.doPost({ postData: { contents: body } }).texto)
  };
}
module.exports = { crear };
