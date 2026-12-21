/* Fase 4: pronóstico estacional sin IA. Funciones puras (se usan en la app y en los tests de Node).
 *
 * Idea:
 *  1. Consumo semanal de cada producto (stock anterior + ingresos − stock actual), de las últimas semanas.
 *  2. Se le saca el efecto de la temporada: base = consumo ÷ factor de esa semana.
 *  3. Base = promedio móvil ponderado de hasta 4 semanas (la más reciente pesa más).
 *  4. Previsto para los próximos 7 días = base × factor de temporada de esos días.
 *  5. Pedido = previsto × (1 + seguridad) − stock. Con poco historial se mezcla con la regla de mín/máx:
 *     1 semana de datos = 25% pronóstico, 2 = 50%, 3 = 75%, 4 o más = 100%.
 */
(function (raiz) {
  'use strict';
  const SEMANAS_MAX = 4;        // promedio móvil
  const SEGURIDAD = 0.25;       // stock de seguridad: 25% del consumo previsto
  const DIAS_COBERTURA = 7;     // el pedido cubre una semana

  const DIA = 86400000;
  const aFecha = (s) => new Date(s + 'T12:00:00Z');
  const aTxt = (d) => d.toISOString().slice(0, 10);
  const sumarDias = (s, n) => aTxt(new Date(aFecha(s).getTime() + n * DIA));
  const diasEntre = (a, b) => Math.round((aFecha(b) - aFecha(a)) / DIA);
  const redondear = (n) => Math.round(n * 1000) / 1000;

  /** Factor de un día: el mayor de las temporadas que lo incluyen (1 si ninguna). */
  function factorDia(fecha, temporadas) {
    let f = 1;
    (temporadas || []).forEach((t) => { if (t.desde <= fecha && fecha <= t.hasta && t.factor > f) f = t.factor; });
    return f;
  }
  /** Promedio del factor de los días entre inicio y fin, ambos inclusive. */
  function factorPeriodo(inicio, fin, temporadas) {
    const n = Math.max(1, diasEntre(inicio, fin) + 1);
    let suma = 0;
    for (let i = 0; i < n; i++) suma += factorDia(sumarDias(inicio, i), temporadas);
    return redondear(suma / n);
  }
  /** Temporadas que tocan el período (para mostrarlas). */
  function temporadasEn(inicio, fin, temporadas) {
    return (temporadas || []).filter((t) => t.desde <= fin && t.hasta >= inicio);
  }

  /**
   * historial: [{desde, hasta, cons: {id: n}}] de la más vieja a la más nueva (como lo da el servidor).
   * Devuelve {id: {base, previsto, n, factor}} para el período [inicio, inicio + 6].
   */
  function pronosticar(historial, temporadas, inicio) {
    const fin = sumarDias(inicio, DIAS_COBERTURA - 1);
    const factor = factorPeriodo(inicio, fin, temporadas);
    const porProducto = {};
    (historial || []).forEach((h) => {
      if (!h.desde || !h.hasta || h.hasta <= h.desde) return;
      const dias = diasEntre(h.desde, h.hasta);
      const f = factorPeriodo(sumarDias(h.desde, 1), h.hasta, temporadas);
      Object.entries(h.cons || {}).forEach(([id, c]) => {
        if (typeof c !== 'number' || c < 0) return;   // negativo = error de carga: no se usa
        (porProducto[id] = porProducto[id] || []).push({ base: c / f * (7 / dias), real: c, semana: h.hasta });
      });
    });
    const res = {};
    Object.entries(porProducto).forEach(([id, vals]) => {
      const ult = vals.slice(-SEMANAS_MAX);
      let suma = 0, pesos = 0;
      ult.forEach((v, i) => { suma += v.base * (i + 1); pesos += i + 1; });
      const base = suma / pesos;
      res[id] = { base: redondear(base), previsto: redondear(base * factor * DIAS_COBERTURA / 7), n: ult.length, factor, ultimos: vals.map((v) => v.base) };
    });
    return res;
  }

  /** Cantidad a pedir. p = {s, mn, mx, prev}. null = no hay con qué sugerir. */
  function sugerir({ s, mn, mx, prev }) {
    if (s === undefined || s === null) return null;
    const minimo = mn ?? mx;
    const porMax = mx != null ? (s <= minimo ? mx - s : 0) : null;
    const porConsumo = prev ? Math.max(0, prev.previsto * (1 + SEGURIDAD) - s) : null;
    let q;
    if (porConsumo === null) q = porMax;
    else if (porMax === null) q = porConsumo;
    else { const w = Math.min(prev.n, SEMANAS_MAX) / SEMANAS_MAX; q = w * porConsumo + (1 - w) * porMax; }
    if (q === null) return null;
    return Math.ceil(q * 10 - 1e-9) / 10;
  }

  /** Alertas: productos sin movimiento y cambios fuertes de consumo (ya sin el efecto de temporada). */
  function alertas(historial, temporadas, stock) {
    const p = pronosticar(historial, temporadas, (historial && historial.length ? historial[historial.length - 1].hasta : aTxt(new Date())));
    const sinMov = [], sube = [], baja = [];
    Object.entries(p).forEach(([id, x]) => {
      const v = x.ultimos;
      if (v.length >= 3 && v.slice(-3).every((b) => b === 0) && (stock || {})[id] > 0) sinMov.push({ id, semanas: v.length - 1 - v.map((b) => b > 0).lastIndexOf(true), stock: stock[id] });
      if (v.length >= 3) {
        const ult = v[v.length - 1];
        const antes = v.slice(-1 - SEMANAS_MAX, -1);
        const prom = antes.reduce((a, b) => a + b, 0) / antes.length;
        if (prom > 0 && ult >= prom * 1.5 && ult - prom >= 1) sube.push({ id, antes: redondear(prom), ahora: redondear(ult), cambio: Math.round((ult / prom - 1) * 100) });
        if (prom >= 1 && ult <= prom * 0.5) baja.push({ id, antes: redondear(prom), ahora: redondear(ult), cambio: Math.round((ult / prom - 1) * 100) });
      }
    });
    sube.sort((a, b) => b.cambio - a.cambio); baja.sort((a, b) => a.cambio - b.cambio);
    return { sinMovimiento: sinMov, sube, baja };
  }

  const api = { factorDia, factorPeriodo, temporadasEn, pronosticar, sugerir, alertas, sumarDias, SEGURIDAD, SEMANAS_MAX, DIAS_COBERTURA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Pronostico = api;
})(typeof window !== 'undefined' ? window : this);
