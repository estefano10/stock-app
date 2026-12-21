/* Stock semanal: conteo offline, pedido, ingresos, consumo y pronóstico (Fases 1 a 4). Sin dependencias. */
(function () {
  'use strict';

  const CLAVE_ESTADO = 'stock.estado.v1';
  const CLAVE_ANT = 'stock.anterior.v1';
  const CLAVE_URL = 'stock.url.v1';
  const CLAVE_SRV = 'stock.servidor.v1';     // último stock/parámetros traídos de la planilla
  const CLAVE_DISP = 'stock.dispositivo.v1';
  const CLAVE_ING = 'stock.ingresos.v1';     // historial de ingresos y el que se está cargando
  const CLAVE_CONS = 'stock.consumo.v1';     // último consumo traído de la planilla
  const CLAVE_PRON = 'stock.pronostico.v1';  // historial de consumo + temporadas (Fase 4)
  const $app = document.getElementById('app');
  const $dlg = document.getElementById('dlg');
  const $toast = document.getElementById('toast');

  let CAT = null;            // catalogo.json
  let estado = null;         // conteo de la semana (localStorage)
  let anterior = null;       // valores de la semana pasada {areaId: {k: n}}
  let buffer = null;         // texto que se está tipeando en la pantalla de conteo
  let bufferKey = null;

  // ---------- utilidades ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n === null || n === undefined || n === '') ? '—' : String(Math.round(n * 1000) / 1000).replace('.', ',');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

  function lunesDe(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const dia = (x.getDay() + 6) % 7; // lunes = 0
    x.setDate(x.getDate() - dia);
    return iso(x);
  }
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16);
    });
  }
  function unidadPlural(u, n) {
    if (n === 1) return u;
    const m = { unidad: 'unidades', botella: 'botellas', caja: 'cajas', lata: 'latas', paquete: 'paquetes', maple: 'maples',
      porción: 'porciones', porcion: 'porciones', pote: 'potes', pack: 'packs', rollo: 'rollos', bobina: 'bobinas', blister: 'blisters', litro: 'litros' };
    return m[u] || u;
  }
  function toast(msg) {
    $toast.textContent = msg; $toast.classList.add('ver');
    clearTimeout(toast.t); toast.t = setTimeout(() => $toast.classList.remove('ver'), 2600);
  }
  const icono = {
    atras: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    sig: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    ok: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>',
    alerta: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
    carrito: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="17" cy="20" r="1"/></svg>',
    bajar: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12M6 10l6 6 6-6M4 20h16"/></svg>',
    compartir: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 1-13.5 7.8L3 21l1.2-4.5A9 9 0 1 1 21 12z"/></svg>',
    camion: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 4h14v12H1zM15 9h4l3 3v4h-7"/><circle cx="6" cy="18.5" r="1.8"/><circle cx="18" cy="18.5" r="1.8"/></svg>',
    grafico: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    mas: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    lista: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>'
  };

  // ---------- persistencia ----------
  function guardar() { localStorage.setItem(CLAVE_ESTADO, JSON.stringify(estado)); }
  function guardarAnterior() { localStorage.setItem(CLAVE_ANT, JSON.stringify(anterior)); }
  function urlScript() { return (localStorage.getItem(CLAVE_URL) || (window.STOCK_CONFIG || {}).APPS_SCRIPT_URL || '').trim(); }

  function cargarEstado() {
    const semana = lunesDe(new Date());
    try { estado = JSON.parse(localStorage.getItem(CLAVE_ESTADO)); } catch (e) { estado = null; }
    try { anterior = JSON.parse(localStorage.getItem(CLAVE_ANT)); } catch (e) { anterior = null; }
    if (!anterior) {
      // primera vez: la "semana pasada" sale de la planilla de Excel
      anterior = { semana: CAT.semana_anterior, origen: 'planilla', vals: {} };
      CAT.areas.forEach((a) => { anterior.vals[a.id] = {}; a.items.forEach((it) => { if (it.ant !== undefined) anterior.vals[a.id][it.k] = it.ant; }); });
      guardarAnterior();
    }
    if (!estado || !estado.areas) {
      estado = { semana, responsable: estado?.responsable || '', areas: {}, cola: estado?.cola || [] };
    } else if (estado.semana !== semana) {
      // cambió la semana: lo contado pasa a ser "la semana pasada" (área por área)
      Object.entries(estado.areas).forEach(([id, a]) => {
        if (a.vals && Object.keys(a.vals).length) { anterior.vals[id] = a.vals; }
      });
      anterior.semana = estado.semana; anterior.origen = 'app';
      guardarAnterior();
      estado = { semana, responsable: estado.responsable, areas: {}, cola: estado.cola || [] };
    }
    CAT.areas.forEach((a) => { if (!estado.areas[a.id]) estado.areas[a.id] = { vals: {}, envio: null }; });
    guardar();
  }

  // ---------- consultas ----------
  const area = (id) => CAT.areas.find((a) => a.id === id);
  const prod = (pid) => CAT.productos[pid];
  const valorAnt = (aid, k) => (anterior.vals[aid] || {})[k];
  function esRaro(aid, k, v) {
    const ant = valorAnt(aid, k);
    if (v === undefined || v === null) return false;
    if (ant === undefined || ant === null || ant === 0) return v > 50; // sin referencia: solo valores muy grandes
    return v > ant * 3 && v - ant > 2;
  }
  function resumenArea(a) {
    const st = estado.areas[a.id];
    let contados = 0, revisar = 0;
    a.items.forEach((it) => {
      const v = st.vals[it.k];
      if (v !== undefined) { contados++; if (esRaro(a.id, it.k, v)) revisar++; }
    });
    return { total: a.items.length, contados, revisar, faltan: a.items.length - contados };
  }
  function estadoArea(a) {
    const st = estado.areas[a.id];
    const r = resumenArea(a);
    if (st.envio && st.envio.estado === 'ok' && !st.envio.cambiosDespues) return { clase: 'listo', txt: `Enviado · ${r.contados} de ${r.total}` };
    if (st.envio && st.envio.estado === 'cola' && !st.envio.cambiosDespues) return { clase: 'cola', txt: 'Listo · se envía al tener señal' };
    if (r.contados === 0) return { clase: 'pend', txt: `Pendiente · ${r.total} productos` };
    if (st.envio && st.envio.cambiosDespues) return { clase: 'curso', txt: `Con cambios sin enviar · ${r.contados} de ${r.total}` };
    return { clase: 'curso', txt: `En curso · ${r.contados} de ${r.total}` };
  }

  // ---------- router ----------
  function ir(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  function render() {
    const partes = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    window.scrollTo(0, 0);
    if (partes[0] === 'pedido') { teclaFisica = null; pantallaPedido.cargado = false; return pantallaPedido(); }
    if (partes[0] === 'ingreso') { teclaFisica = null; return pantallaIngreso(); }
    if (partes[0] === 'consumo') { teclaFisica = null; pantallaConsumo.cargado = false; return pantallaConsumo(); }
    if (partes[0] === 'area' && area(partes[1])) {
      if (partes[2] === 'resumen') return pantallaResumen(area(partes[1]));
      const i = Math.max(0, Math.min(parseInt(partes[2] || '0', 10) || 0, area(partes[1]).items.length - 1));
      return pantallaConteo(area(partes[1]), i);
    }
    return pantallaInicio();
  }

  // ---------- Inicio ----------
  function pantallaInicio() {
    const hoy = new Date();
    const estados = CAT.areas.map((a) => ({ a, e: estadoArea(a) }));
    const listas = estados.filter((x) => x.e.clase === 'listo' || x.e.clase === 'cola').length;
    const enCurso = estados.filter((x) => x.e.clase === 'curso').length;
    const cola = estado.cola.length;
    $app.innerHTML = `
    <div class="pantalla">
      <div class="inicio-cab">
        <div>
          <p class="sobre">Stock semanal · semana del ${esc(estado.semana.split('-').reverse().slice(0, 2).join('/'))}</p>
          <h1 class="titulo-display">${DIAS[hoy.getDay()]} ${pad(hoy.getDate())}/${pad(hoy.getMonth() + 1)}</h1>
          <p class="responsable">Responsable: <strong>${estado.responsable ? esc(estado.responsable) : 'sin cargar'}</strong>
            <button class="link-btn" data-acc="responsable">${estado.responsable ? 'Cambiar' : 'Cargar nombre'}</button></p>
        </div>
      </div>
      <nav class="accesos" aria-label="Pedido, ingresos y consumo">
        <a class="btn-pedido" href="#/pedido">${icono.carrito} Ver pedido</a>
        <a class="acceso" href="#/ingreso">${icono.camion} Registrar ingreso</a>
        <a class="acceso" href="#/consumo">${icono.grafico} Consumo</a>
      </nav>
      <section class="tarjeta progreso-gral" aria-label="Progreso de la semana">
        <div class="fila"><p style="font-size:18px;font-weight:600">${listas} de ${CAT.areas.length} áreas listas</p>
          <p class="sub">${enCurso} en curso</p></div>
        <div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="${CAT.areas.length}" aria-valuenow="${listas}">
          <span class="ok" style="width:${(listas / CAT.areas.length) * 100}%"></span>
          <span class="curso" style="width:${(enCurso / CAT.areas.length) * 100}%"></span></div>
      </section>
      <div class="grilla-areas">
        ${estados.map(({ a, e }) => `
          <button class="area ${e.clase}" data-area="${esc(a.id)}">
            <span class="chip">${esc(a.corto)}</span>
            <span class="txt"><span class="nom">${esc(a.n)}</span><span class="est">${esc(e.txt)}</span></span>
          </button>`).join('')}
      </div>
      <div class="pie">
        <span class="estado-envio"><span class="punto ${cola ? 'cola' : ''}"></span>${cola ? `${cola} envío${cola > 1 ? 's' : ''} en cola${navigator.onLine ? '' : ' · sin conexión'}` : (urlScript() ? 'Todo enviado' : 'Planilla sin configurar')}</span>
        <span style="display:flex;gap:8px">
          ${cola && urlScript() ? '<button class="link-btn" data-acc="reintentar">Reintentar envío</button>' : ''}
          <button class="link-btn" data-acc="config">Configuración</button>
        </span>
      </div>
    </div>`;
    $app.querySelectorAll('[data-area]').forEach((b) => b.addEventListener('click', () => abrirArea(b.dataset.area)));
    $app.querySelector('[data-acc="responsable"]').addEventListener('click', () => pedirResponsable());
    $app.querySelector('[data-acc="config"]').addEventListener('click', dialogoConfig);
    const r = $app.querySelector('[data-acc="reintentar"]');
    if (r) r.addEventListener('click', () => procesarCola(true));
  }

  function abrirArea(id) {
    const go = () => {
      const a = area(id);
      const st = estado.areas[id];
      const r = resumenArea(a);
      if (st.envio && st.envio.estado !== 'error' && !st.envio.cambiosDespues) return ir(`#/area/${id}/resumen`);
      // retoma en el primer producto sin contar
      const i = a.items.findIndex((it) => st.vals[it.k] === undefined);
      ir(r.faltan === 0 ? `#/area/${id}/resumen` : `#/area/${id}/${Math.max(0, i)}`);
    };
    if (!estado.responsable) pedirResponsable(go); else go();
  }

  function pedirResponsable(despues) {
    $dlg.innerHTML = `<form method="dialog">
      <h2>¿Quién cuenta hoy?</h2>
      <label>Tu nombre<input name="n" autocomplete="name" required maxlength="40" value="${esc(estado.responsable)}"></label>
      <div class="botones"><button class="btn btn-sec" value="cancel" formnovalidate>Cancelar</button><button class="btn btn-pri" value="ok">Guardar</button></div>
    </form>`;
    const f = $dlg.querySelector('form');
    f.addEventListener('submit', (ev) => {
      if (ev.submitter && ev.submitter.value === 'cancel') return;
      const n = f.n.value.trim();
      if (!n) { ev.preventDefault(); return; }
      estado.responsable = n; guardar();
      setTimeout(() => (despues ? despues() : render()), 0);
    });
    $dlg.showModal();
    f.n.focus();
  }

  function dialogoConfig() {
    $dlg.innerHTML = `<form method="dialog">
      <h2>Configuración</h2>
      <label>URL de la planilla (Apps Script)<input name="u" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(urlScript())}"></label>
      <p class="sub">Catálogo v${CAT.version} · ${Object.keys(CAT.productos).length} productos · semana pasada: ${esc(anterior.semana)} (${anterior.origen === 'planilla' ? 'de la planilla Excel' : anterior.origen === 'servidor' ? 'de Google Sheets' : 'de esta tablet'})</p>
      <div class="botones"><button class="btn btn-sec" value="cancel" formnovalidate>Cancelar</button><button class="btn btn-pri" value="ok">Guardar</button></div>
    </form>`;
    const f = $dlg.querySelector('form');
    f.addEventListener('submit', (ev) => {
      if (ev.submitter && ev.submitter.value === 'cancel') return;
      const u = f.u.value.trim();
      if (u && !/^https:\/\/script\.google(usercontent)?\.com\//.test(u)) { ev.preventDefault(); toast('La URL tiene que ser de script.google.com'); return; }
      if (u) localStorage.setItem(CLAVE_URL, u); else localStorage.removeItem(CLAVE_URL);
      setTimeout(() => { render(); procesarCola(); traerAnterior(); }, 0);
    });
    $dlg.showModal();
  }

  // ---------- Conteo ----------
  function pantallaConteo(a, i) {
    const it = a.items[i];
    const p = prod(it.p);
    const st = estado.areas[a.id];
    if (bufferKey !== a.id + '|' + it.k) {
      bufferKey = a.id + '|' + it.k;
      const v = st.vals[it.k];
      buffer = v === undefined ? '' : String(v);
    }
    const total = a.items.length;
    const ant = valorAnt(a.id, it.k);
    const num = buffer === '' ? undefined : parseFloat(buffer);
    const raro = esRaro(a.id, it.k, num);
    $app.innerHTML = `
    <div class="pantalla">
      <div class="cab">
        <a class="volver" href="#/" aria-label="Volver a las áreas">${icono.atras}</a>
        <div class="centro"><h1>${esc(a.n)}</h1>${a.nota ? `<p class="sub">${esc(a.nota)}</p>` : ''}</div>
        <a class="volver" href="#/area/${esc(a.id)}/resumen" aria-label="Ver resumen del área">${icono.lista}</a>
        <p class="pos">${i + 1}<span> / ${total}</span></p>
      </div>
      <div class="barra barra-conteo" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${i + 1}"><span class="ok" style="width:${((i + 1) / total) * 100}%"></span></div>
      <section class="tarjeta producto">
        <div class="arriba">
          <div><p class="sobre">${esc(p.c)}${it.s ? ' · ' + esc(it.s) : ''}</p><h2>${esc(p.n)}</h2></div>
          <span class="unidad">${esc(p.u)}</span>
        </div>
        <div class="valor-fila">
          <button class="mm" data-paso="-1" aria-label="Restar uno">−</button>
          <div class="valor ${buffer === '' ? 'vacio' : ''} ${raro ? 'alerta' : ''}" aria-live="polite" aria-label="Cantidad">${buffer === '' ? '—' : esc(buffer.replace('.', ','))}</div>
          <button class="mm" data-paso="1" aria-label="Sumar uno">+</button>
        </div>
        <p class="anterior">Semana pasada: <strong>${ant === undefined ? 'sin dato' : fmt(ant) + ' ' + esc(unidadPlural(p.u, ant))}</strong></p>
        ${raro ? `<div class="aviso" role="status">${icono.alerta}Es mucho más que la semana pasada. ¿Revisás si falta una coma?</div>` : ''}
      </section>
      <div class="teclado">
        ${['7', '8', '9', '4', '5', '6', '1', '2', '3', ',', '0', '⌫'].map((k) =>
          `<button class="tecla" data-k="${k}" aria-label="${k === '⌫' ? 'Borrar' : k === ',' ? 'Coma decimal' : k}">${k}</button>`).join('')}
      </div>
      <div class="acciones">
        <button class="btn btn-atras" data-acc="ant" aria-label="Producto anterior" ${i === 0 ? 'disabled' : ''}>${icono.atras}</button>
        <button class="btn btn-sec" data-acc="cero">No hay (0)</button>
        <button class="btn btn-pri" data-acc="sig">${i === total - 1 ? 'Terminar' : 'Siguiente'} ${icono.sig}</button>
      </div>
    </div>`;

    const setBuf = (b) => {
      buffer = b;
      if (b === '' ) delete st.vals[it.k]; else { const n = parseFloat(b); if (!isNaN(n)) st.vals[it.k] = n; }
      marcarCambio(st); guardar();
      pantallaConteo(a, i);
    };
    $app.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => tecla(b.dataset.k)));
    function tecla(k) {
      if (k === '⌫') return setBuf(buffer.slice(0, -1));
      if (k === ',' || k === '.') { if (buffer.includes('.')) return; return setBuf((buffer === '' ? '0' : buffer) + '.'); }
      if (buffer.replace('.', '').length >= 6) return;
      if (buffer.includes('.') && buffer.split('.')[1].length >= 3) return;
      setBuf(buffer === '0' ? k : buffer + k);
    }
    $app.querySelectorAll('[data-paso]').forEach((b) => b.addEventListener('click', () => {
      const n = buffer === '' ? 0 : parseFloat(buffer) || 0;
      const r = Math.max(0, Math.round((n + Number(b.dataset.paso)) * 1000) / 1000);
      setBuf(String(r));
    }));
    const siguiente = () => {
      if (buffer.endsWith('.')) setBuf(buffer.slice(0, -1));
      bufferKey = null;
      ir(i === total - 1 ? `#/area/${a.id}/resumen` : `#/area/${a.id}/${i + 1}`);
    };
    $app.querySelector('[data-acc="sig"]').addEventListener('click', siguiente);
    $app.querySelector('[data-acc="cero"]').addEventListener('click', () => { setBuf('0'); siguiente(); });
    $app.querySelector('[data-acc="ant"]').addEventListener('click', () => { bufferKey = null; ir(`#/area/${a.id}/${i - 1}`); });
    teclaFisica = (ev) => {
      if ($dlg.open) return;
      if (/^[0-9]$/.test(ev.key) || ev.key === ',' || ev.key === '.') { tecla(ev.key === '.' ? ',' : ev.key); ev.preventDefault(); }
      else if (ev.key === 'Backspace') { tecla('⌫'); ev.preventDefault(); }
      else if (ev.key === 'Enter') { siguiente(); ev.preventDefault(); }
      else if (ev.key === '+' ) { $app.querySelector('[data-paso="1"]').click(); }
      else if (ev.key === '-') { $app.querySelector('[data-paso="-1"]').click(); }
    };
  }
  let teclaFisica = null;
  document.addEventListener('keydown', (ev) => {
    if (teclaFisica && /^#\/area\/[^/]+(\/\d+)?$/.test(location.hash) && !ev.ctrlKey && !ev.metaKey && !ev.altKey) teclaFisica(ev);
  });

  function marcarCambio(st) {
    if (st.envio && st.envio.estado === 'ok') st.envio.cambiosDespues = true;
    if (st.envio && st.envio.estado === 'cola') {
      // todavía no salió: se reemplaza el envío en cola por uno nuevo al volver a enviar
      st.envio.cambiosDespues = true;
    }
  }

  // ---------- Resumen ----------
  function pantallaResumen(a) {
    teclaFisica = null;
    const st = estado.areas[a.id];
    const r = resumenArea(a);
    const filas = a.items.map((it, i) => ({ it, i, p: prod(it.p), v: st.vals[it.k] }));
    const rev = filas.filter((f) => f.v !== undefined && esRaro(a.id, f.it.k, f.v));
    const falta = filas.filter((f) => f.v === undefined);
    const ok = filas.filter((f) => f.v !== undefined && !esRaro(a.id, f.it.k, f.v));
    const enviado = st.envio && !st.envio.cambiosDespues && (st.envio.estado === 'ok' || st.envio.estado === 'cola');
    const sub = (f) => f.it.s ? `<small>${esc(f.it.s)}</small>` : '';
    $app.innerHTML = `
    <div class="pantalla">
      <div class="cab">
        <a class="volver" href="#/area/${esc(a.id)}/0" aria-label="Volver al conteo">${icono.atras}</a>
        <div class="centro"><h1>Revisá antes de enviar</h1><p class="sub">${esc(a.n)} · ${r.contados} de ${r.total} contados</p></div>
      </div>
      <div class="contadores">
        <div class="contador ok"><b>${ok.length}</b><span>Sin problemas</span></div>
        <div class="contador ${rev.length ? 'rev' : ''}"><b>${rev.length}</b><span>Para revisar</span></div>
        <div class="contador ${falta.length ? 'falta' : ''}"><b>${falta.length}</b><span>Sin contar</span></div>
      </div>
      ${enviado ? `<div class="enviado-ok">${icono.ok}${st.envio.estado === 'ok' ? 'Enviado a la planilla' : 'Guardado: se envía solo cuando haya señal'} · ${esc(new Date(st.envio.en).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }))}</div>` : ''}
      ${rev.length ? `<section class="seccion rev"><h2>Para revisar</h2><div class="lista">
        ${rev.map((f) => `<div class="item rev"><span class="n">${esc(f.p.n)}<small>Cargaste ${fmt(f.v)} ${esc(unidadPlural(f.p.u, f.v))} · la semana pasada había ${fmt(valorAnt(a.id, f.it.k) ?? 0)} ${esc(unidadPlural(f.p.u, valorAnt(a.id, f.it.k) ?? 0))}</small></span>
          <a class="mini borde" style="display:inline-flex;align-items:center" href="#/area/${esc(a.id)}/${f.i}">Corregir</a></div>`).join('')}
      </div></section>` : ''}
      ${falta.length ? `<section class="seccion"><h2>Sin contar</h2><div class="lista">
        ${falta.map((f) => `<div class="item"><span class="n">${esc(f.p.n)}${sub(f)}</span>
          <button class="mini borde" data-cero="${esc(f.it.k)}">No hay (0)</button>
          <a class="mini" style="display:inline-flex;align-items:center" href="#/area/${esc(a.id)}/${f.i}">Contar</a></div>`).join('')}
      </div></section>` : ''}
      <section class="seccion"><h2>Contados (${r.contados})</h2><div class="lista">
        ${filas.filter((f) => f.v !== undefined).map((f) => `<a class="item" href="#/area/${esc(a.id)}/${f.i}"><span class="n">${esc(f.p.n)}${sub(f)}</span>
          <span class="q">${fmt(f.v)}</span><span class="u">${esc(f.p.u)}</span></a>`).join('') || '<p class="item sub">Todavía no contaste nada.</p>'}
      </div></section>
      <button class="btn btn-pri enviar" data-acc="enviar" ${r.contados === 0 || enviado ? 'disabled' : ''}>${icono.ok} ${enviado ? 'Ya enviado' : st.envio ? 'Enviar de nuevo' : 'Enviar conteo'}</button>
      ${!enviado && falta.length && r.contados ? `<p class="nota-envio">Los ${falta.length} sin contar se envían como “no contado” (no como 0).</p>` : ''}
    </div>`;
    $app.querySelectorAll('[data-cero]').forEach((b) => b.addEventListener('click', () => {
      st.vals[b.dataset.cero] = 0; marcarCambio(st); guardar(); pantallaResumen(a);
    }));
    $app.querySelector('[data-acc="enviar"]').addEventListener('click', () => enviarArea(a));
  }

  // ---------- Envío ----------
  function armarEnvio(a) {
    const st = estado.areas[a.id];
    return {
      tipo: 'conteo', envio_id: uuid(), semana: estado.semana, area_id: a.id, area: a.n,
      responsable: estado.responsable, enviado_en: new Date().toISOString(), catalogo_version: CAT.version,
      items: a.items.map((it, idx) => ({
        producto_id: it.p, nombre: prod(it.p).n, subzona: it.s || '', orden: idx + 1,
        unidad: prod(it.p).u, cantidad: st.vals[it.k] === undefined ? null : st.vals[it.k]
      }))
    };
  }
  function enviarArea(a) {
    const st = estado.areas[a.id];
    const envio = armarEnvio(a);
    // si había uno en cola de esta área, se reemplaza
    estado.cola = estado.cola.filter((e) => e.area_id !== a.id || e.semana !== estado.semana);
    estado.cola.push(envio);
    st.envio = { id: envio.envio_id, estado: 'cola', en: envio.enviado_en, cambiosDespues: false };
    guardar();
    procesarCola(true).then(() => render());
    render();
  }
  async function postear(envio, url) {
    const resp = await fetch(url, { method: 'POST', body: JSON.stringify(envio), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const data = await resp.json();
    if (!data.ok) throw new Error(data.error || 'error del servidor');
    return data;
  }
  const idCola = (e) => e.envio_id || e.pedido_id || e.ingreso_id;
  let procesando = false;
  async function procesarCola(avisar) {
    const url = urlScript();
    if (procesando || !estado.cola.length) return;
    if (!url) { if (avisar) toast('Guardado en la tablet. Falta configurar la planilla para enviar.'); return; }
    if (!navigator.onLine) { if (avisar) toast('Sin conexión: se envía solo cuando vuelva la señal.'); return; }
    procesando = true;
    let enviados = 0, fallo = null;
    for (const envio of [...estado.cola]) {
      try {
        await postear(envio, url);
        estado.cola = estado.cola.filter((e) => idCola(e) !== idCola(envio));
        const st = envio.area_id ? estado.areas[envio.area_id] : null;
        if (st && st.envio && st.envio.id === envio.envio_id) { st.envio.estado = 'ok'; st.envio.en = new Date().toISOString(); }
        if (envio.tipo === 'pedido' && estado.pedido) estado.pedido.guardado = new Date().toISOString();
        enviados++;
        guardar();
      } catch (e) { fallo = e; break; }
    }
    procesando = false;
    if (avisar || enviados) toast(fallo ? `No se pudo enviar (${fallo.message}). Queda en cola.` : `Enviado a la planilla ✓`);
    if (location.hash.startsWith('#/ingreso')) { const h = document.getElementById('historial'); if (h) h.innerHTML = historialIngresos(leerIng()); }
    if (!pantallaPropia()) render();
  }
  const pantallaPropia = () => /^#\/(pedido|ingreso|consumo)/.test(location.hash);
  async function traerAnterior() {
    const url = urlScript();
    if (!url || !navigator.onLine) return;
    try {
      const resp = await fetch(`${url}?accion=anterior&antes=${encodeURIComponent(estado.semana)}`);
      const data = await resp.json();
      if (!data.ok || !data.semana) return;
      // el servidor guarda por producto+subzona; se mapea a los items del área
      const nuevo = {};
      CAT.areas.forEach((a) => {
        const vals = (data.areas || {})[a.id];
        if (!vals) return;
        nuevo[a.id] = {};
        a.items.forEach((it) => { const v = vals[`${it.p}|${it.s || ''}`]; if (v !== undefined && v !== null && v !== '') nuevo[a.id][it.k] = Number(v); });
      });
      if (Object.keys(nuevo).length) {
        Object.assign(anterior.vals, nuevo); anterior.semana = data.semana; anterior.origen = 'servidor'; guardarAnterior();
      }
    } catch (e) { /* sin red o sin backend: se usa lo que había */ }
  }


  // ---------- Pedido (Fase 2) ----------
  function dispositivo() {
    let d = localStorage.getItem(CLAVE_DISP);
    if (!d) { d = uuid().slice(0, 8); localStorage.setItem(CLAVE_DISP, d); }
    return d;
  }
  function leerSrv() { try { return JSON.parse(localStorage.getItem(CLAVE_SRV)) || {}; } catch (e) { return {}; } }
  function guardarSrv(x) { localStorage.setItem(CLAVE_SRV, JSON.stringify(x)); }

  // ---------- Pronóstico (Fase 4) ----------
  function leerPron() { try { return JSON.parse(localStorage.getItem(CLAVE_PRON)) || { historial: [], temporadas: [] }; } catch (e) { return { historial: [], temporadas: [] }; } }
  async function traerPronostico() {
    const url = urlScript();
    if (!url || !navigator.onLine) return false;
    try {
      const r = await fetch(`${url}?accion=pronostico`).then((x) => x.json());
      if (!r.ok || !Array.isArray(r.historial)) return false;   // script viejo: sin pronóstico
      localStorage.setItem(CLAVE_PRON, JSON.stringify({ historial: r.historial, temporadas: r.temporadas || [], stock: r.stock_ultimo || {}, en: new Date().toISOString() }));
      return true;
    } catch (e) { return false; }
  }
  const factorTxt = (f) => '×' + String(f).replace('.', ',');

  async function traerPedidoServidor() {
    const url = urlScript();
    if (!url || !navigator.onLine) return { ok: false, motivo: url ? 'sin conexión' : 'planilla sin configurar' };
    try {
      const [st, pa] = await Promise.all([
        fetch(`${url}?accion=stock&semana=${encodeURIComponent(estado.semana)}`).then((r) => r.json()),
        fetch(`${url}?accion=parametros`).then((r) => r.json()),
        traerPronostico()
      ]);
      if (!st.ok || !pa.ok) throw new Error(st.error || pa.error || 'error');
      const srv = { semana: estado.semana, stock: st.stock || {}, areas: st.areas || {}, parametros: pa.parametros || {}, en: new Date().toISOString() };
      guardarSrv(srv);
      if (!pa.existe || !Object.keys(pa.parametros || {}).length) inicializarParametros(url);
      return { ok: true };
    } catch (e) { return { ok: false, motivo: 'no se pudo leer la planilla' }; }
  }
  function inicializarParametros(url) {
    const filas = Object.entries(CAT.productos).map(([id, p]) => ({
      producto_id: id, nombre: p.n, categoria: p.c, unidad: p.u, presentacion: p.pc || '',
      min: p.mn ?? null, max: p.mx ?? null
    }));
    fetch(url, { method: 'POST', body: JSON.stringify({ tipo: 'parametros_init', filas }), headers: { 'Content-Type': 'text/plain;charset=utf-8' } }).catch(() => {});
  }

  function datosPedido() {
    const srv = leerSrv();
    const deServidor = srv.semana === estado.semana;
    const stock = {}, areasOk = {};
    if (deServidor) { Object.assign(stock, srv.stock); Object.keys(srv.areas || {}).forEach((a) => { areasOk[a] = 'planilla'; }); }
    // áreas contadas en esta tablet que la planilla todavía no tiene
    CAT.areas.forEach((a) => {
      if (areasOk[a.id]) return;
      const vals = estado.areas[a.id].vals;
      const ks = Object.keys(vals);
      if (!ks.length) return;
      areasOk[a.id] = 'tablet';
      a.items.forEach((it) => { if (vals[it.k] !== undefined) stock[it.p] = Math.round(((stock[it.p] || 0) + vals[it.k]) * 1000) / 1000; });
    });
    const param = (deServidor || srv.parametros) ? (srv.parametros || {}) : {};
    return { stock, areasOk, param, actualizado: deServidor ? srv.en : null };
  }

  function pantallaPedido() {
    if (!estado.pedido || estado.pedido.semana !== estado.semana) estado.pedido = { semana: estado.semana, sel: {}, qty: {}, uc: {}, extra: [] };
    const ped = estado.pedido;
    const { stock, areasOk, param, actualizado } = datosPedido();
    const faltan = CAT.areas.filter((a) => !areasOk[a.id]);
    const soloTablet = CAT.areas.filter((a) => areasOk[a.id] === 'tablet');
    const filas = [];
    const ids = Object.keys(CAT.productos);
    // pronóstico para los próximos 7 días
    const pron = leerPron();
    const hoyTxt = iso(new Date());
    const prevs = Pronostico.pronosticar(pron.historial, pron.temporadas, hoyTxt);
    const finTxt = Pronostico.sumarDias(hoyTxt, Pronostico.DIAS_COBERTURA - 1);
    const factorProx = Pronostico.factorPeriodo(hoyTxt, finTxt, pron.temporadas);
    const tempsProx = Pronostico.temporadasEn(hoyTxt, finTxt, pron.temporadas);
    const semHist = pron.historial.length;
    ids.forEach((id) => {
      const p = CAT.productos[id];
      const pr = param[id] || {};
      const mx = pr.mx ?? p.mx ?? null;
      const mn = pr.mn ?? p.mn ?? mx;
      const pc = pr.pc || p.pc || '';
      const s = stock[id];
      const pv = prevs[id];
      let sugerido = Pronostico.sugerir({ s, mn, mx, prev: pv }), motivo = '';
      if (sugerido > 0) motivo = 'sugerido';
      else if (s === 0 && mx == null && !pv) motivo = 'en 0';
      const manual = ped.qty[id] !== undefined || ped.sel[id] !== undefined || ped.extra.includes(id);
      if (!(sugerido > 0) && motivo !== 'en 0' && !manual) return;
      filas.push({ id, p, s, mx, pv, sugerido, motivo, uc: ped.uc[id] ?? (pc || p.u) });
    });
    const cats = [...new Set(filas.map((f) => f.p.c))];
    // lo que tocó el encargado manda; si no tocó nada, vale lo sugerido
    const sel = (f) => ped.sel[f.id] ?? (f.sugerido > 0 || ped.extra.includes(f.id));
    const qty = (f) => ped.qty[f.id] ?? (f.sugerido > 0 ? f.sugerido : undefined);
    pantallaPedido.efectivo = { sel, qty };
    const enPedido = filas.filter((f) => sel(f) && qty(f) > 0).length;
    const disponibles = ids.filter((id) => !filas.some((f) => f.id === id));
    $app.innerHTML = `
    <div class="pantalla">
      <div class="cab">
        <a class="volver" href="#/" aria-label="Volver al inicio">${icono.atras}</a>
        <div class="centro"><h1>Pedido sugerido</h1><p class="sub">Semana del ${esc(estado.semana.split('-').reverse().slice(0, 2).join('/'))} · <span id="cuenta">${enPedido}</span> productos en el pedido</p></div>
        <button class="link-btn" data-acc="actualizar">Actualizar</button>
      </div>
      ${faltan.length ? `<div class="aviso" role="status">${icono.alerta}<span>Faltan ${faltan.length} de ${CAT.areas.length} áreas: ${esc(faltan.map((a) => a.n).join(', '))}. El stock puede estar incompleto.</span></div>` : ''}
      ${soloTablet.length ? `<p class="sub">Sin enviar, tomado de esta tablet: ${esc(soloTablet.map((a) => a.n).join(', '))}.</p>` : ''}
      <div class="pronostico-info">
        <p><b>${semHist ? `Pronóstico con ${semHist} semana${semHist === 1 ? '' : 's'} de consumo` : 'Todavía sin historial de consumo'}</b>
        ${semHist >= Pronostico.SEMANAS_MAX ? 'El pedido sale del consumo previsto más un 25% de margen.' : semHist ? `El pedido combina el consumo previsto (${Math.round(Math.min(semHist, 4) / 4 * 100)}%) con el mínimo y máximo de la planilla; con 4 semanas pasa a usar solo el consumo.` : 'Se usa el mínimo y máximo de la planilla. Con cada conteo semanal el pronóstico se va afinando.'}</p>
        ${factorProx !== 1 ? `<p class="temporada">${icono.alerta}<span>Próximos 7 días: ${esc(tempsProx.map((t) => `${t.nombre} (${factorTxt(t.factor)})`).join(', '))}. Consumo previsto ${factorTxt(factorProx)} sobre lo normal.</span></p>` : ''}
      </div>
      <p class="sub">${actualizado ? `Stock de la planilla, actualizado ${esc(new Date(actualizado).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }))} h.` : 'Sin datos de la planilla: se usa lo contado en esta tablet.'} Lo sugerido es orientativo: ajustá las cantidades.</p>
      ${cats.length ? cats.map((c) => `<section class="seccion"><h2>${esc(c)}</h2><div class="lista">
        ${filas.filter((f) => f.p.c === c).map((f) => `
          <div class="fila-pedido ${sel(f) ? '' : 'apagada'}" data-id="${esc(f.id)}">
            <label class="check"><input type="checkbox" data-sel ${sel(f) ? 'checked' : ''} aria-label="Incluir ${esc(f.p.n)}"></label>
            <span class="n">${esc(f.p.n)}<small>${f.s === undefined ? 'sin contar' : `stock ${fmt(f.s)} ${esc(f.p.u)}`}${f.pv ? ` · consumo previsto ${fmt(Math.round(f.pv.previsto * 10) / 10)}/sem` : ''}${f.mx != null ? ` · máx ${fmt(f.mx)}` : ''}${f.motivo === 'en 0' ? ' · en 0, sin máximo' : ''}</small></span>
            <input class="cant" data-qty inputmode="decimal" aria-label="Cantidad a pedir de ${esc(f.p.n)}" value="${qty(f) !== undefined ? esc(String(qty(f)).replace('.', ',')) : ''}" placeholder="0">
            <input class="uc" data-uc aria-label="Unidad de compra de ${esc(f.p.n)}" value="${esc(f.uc)}" placeholder="unidad">
          </div>`).join('')}
      </div></section>`).join('') : '<p class="tarjeta sub">No hay nada para pedir según lo contado. Podés agregar productos abajo.</p>'}
      ${formBuscador('Agregar otro producto')}
      <div class="acciones-pedido">
        <button class="btn btn-sec" data-acc="excel">${icono.bajar} Descargar Excel</button>
        <button class="btn btn-pri" data-acc="whatsapp">${icono.compartir} Compartir por WhatsApp</button>
      </div>
      <p class="nota-envio">${ped.guardado ? `Pedido guardado en la planilla · ${esc(new Date(ped.guardado).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }))}` : 'Al descargar o compartir, el pedido se guarda en la planilla.'}</p>
    </div>`;

    const cuenta = () => { $app.querySelector('#cuenta').textContent = filas.filter((f) => sel(f) && qty(f) > 0).length; };
    $app.querySelectorAll('.fila-pedido').forEach((row) => {
      const id = row.dataset.id;
      row.querySelector('[data-sel]').addEventListener('change', (e) => { ped.sel[id] = e.target.checked; row.classList.toggle('apagada', !e.target.checked); guardar(); cuenta(); });
      row.querySelector('[data-qty]').addEventListener('input', (e) => {
        const v = e.target.value.replace(',', '.').replace(/[^0-9.]/g, '');
        const n = parseFloat(v);
        ped.qty[id] = (v === '' || isNaN(n)) ? 0 : n;
        if (n > 0 && !row.querySelector('[data-sel]').checked) { ped.sel[id] = true; row.querySelector('[data-sel]').checked = true; row.classList.remove('apagada'); }
        guardar(); cuenta();
      });
      row.querySelector('[data-uc]').addEventListener('input', (e) => { ped.uc[id] = e.target.value.slice(0, 40); guardar(); });
    });
    const agregar = (id) => {
      if (!ped.extra.includes(id)) ped.extra.push(id);
      ped.sel[id] = true; guardar(); pantallaPedido();
      const nueva = $app.querySelector(`.fila-pedido[data-id="${id}"] [data-qty]`);
      if (nueva) { nueva.scrollIntoView({ block: 'center' }); nueva.focus(); }
      toast(`Agregado: ${CAT.productos[id].n}`);
    };
    crearBuscador($app.querySelector('[data-acc="agregar"]'), disponibles, agregar);
    $app.querySelector('[data-acc="actualizar"]').addEventListener('click', async () => {
      toast('Actualizando…');
      const r = await traerPedidoServidor();
      if (!r.ok) toast(`No se pudo actualizar: ${r.motivo}`);
      if (location.hash.startsWith('#/pedido')) pantallaPedido();
    });
    $app.querySelector('[data-acc="excel"]').addEventListener('click', () => { const it = itemsPedido(filas); if (!it.length) return toast('El pedido está vacío'); descargarCsv(it); guardarPedido(it); });
    $app.querySelector('[data-acc="whatsapp"]').addEventListener('click', () => { const it = itemsPedido(filas); if (!it.length) return toast('El pedido está vacío'); compartirWhatsapp(it); guardarPedido(it); });
    if (!pantallaPedido.cargado) { pantallaPedido.cargado = true; traerPedidoServidor().then((r) => { if (r.ok && location.hash.startsWith('#/pedido')) pantallaPedido(); }); }
  }
  const normalizarTxt = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

  // buscador: muestra coincidencias mientras se escribe (todas las palabras, sin importar acentos)
  const formBuscador = (titulo) => `
      <form class="agregar" data-acc="agregar">
        <label for="buscar" class="sub">${esc(titulo)}</label>
        <input id="buscar" type="search" placeholder="Escribí parte del nombre…" autocomplete="off" aria-controls="resultados">
        <div id="resultados" class="resultados" role="listbox" aria-label="Productos encontrados"></div>
      </form>`;
  function crearBuscador(form, disponibles, alElegir) {
    const $buscar = form.querySelector('#buscar');
    const $res = form.querySelector('#resultados');
    let encontrados = [];
    const buscar = () => {
      const q = normalizarTxt($buscar.value);
      if (q.length < 2) { encontrados = []; $res.innerHTML = q ? '<p class="sub">Seguí escribiendo…</p>' : ''; return; }
      const palabras = q.split(' ');
      encontrados = disponibles.map((id) => ({ id, n: normalizarTxt(CAT.productos[id].n) }))
        .filter((x) => palabras.every((w) => x.n.includes(w)))
        .sort((a, b) => (b.n.startsWith(q) - a.n.startsWith(q)) || a.n.localeCompare(b.n))
        .slice(0, 8).map((x) => x.id);
      $res.innerHTML = encontrados.length
        ? encontrados.map((id) => `<button type="button" class="resultado" role="option" data-add="${esc(id)}">${icono.mas}<span>${esc(CAT.productos[id].n)}<small>${esc(CAT.productos[id].c)} · se cuenta en ${esc(CAT.productos[id].u)}</small></span></button>`).join('')
        : '<p class="sub">No hay productos con ese nombre.</p>';
    };
    $buscar.addEventListener('input', buscar);
    $res.addEventListener('click', (e) => { const b = e.target.closest('[data-add]'); if (b) alElegir(b.dataset.add); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      buscar();
      if (encontrados.length) alElegir(encontrados[0]); else toast('No encontré ese producto');
    });
  }

  function itemsPedido(filas) {
    const ped = estado.pedido;
    const { sel, qty } = pantallaPedido.efectivo;
    return filas.filter((f) => sel(f) && qty(f) > 0).map((f) => ({
      producto_id: f.id, nombre: f.p.n, categoria: f.p.c, stock: f.s === undefined ? null : f.s,
      cantidad: qty(f), unidad_compra: (ped.uc[f.id] ?? f.uc) || f.p.u
    }));
  }
  function textoPedido(items) {
    const sem = estado.semana.split('-').reverse().slice(0, 2).join('/');
    const cats = [...new Set(items.map((i) => i.categoria))];
    return `*Pedido semana del ${sem}*` + (estado.responsable ? ` (${estado.responsable})` : '') + '\n' +
      cats.map((c) => `\n*${c}*\n` + items.filter((i) => i.categoria === c).map((i) => `- ${i.nombre}: ${fmt(i.cantidad)} ${i.unidad_compra}`).join('\n')).join('\n');
  }
  function descargarCsv(items) {
    const cel = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const num = (n) => (n === null || n === undefined) ? '' : String(n).replace('.', ',');
    const lineas = [['Categoría', 'Producto', 'Cantidad', 'Unidad de compra', 'Stock actual'].map(cel).join(';')]
      .concat(items.map((i) => [cel(i.categoria), cel(i.nombre), num(i.cantidad), cel(i.unidad_compra), num(i.stock)].join(';')));
    const blob = new Blob(['\ufeff' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pedido-${estado.semana}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function compartirWhatsapp(items) {
    const texto = textoPedido(items);
    if (navigator.share) { try { await navigator.share({ text: texto }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  }
  function guardarPedido(items) {
    estado.pedido.items = items;  // para "Cargar los productos del pedido" en Ingresos
    const envio = { tipo: 'pedido', pedido_id: `${estado.semana}-${dispositivo()}`, semana: estado.semana, encargado: estado.responsable, items };
    estado.cola = estado.cola.filter((e) => e.pedido_id !== envio.pedido_id);
    estado.cola.push(envio);
    guardar();
    procesarCola();
  }

  // ---------- Ingresos (Fase 3) ----------
  // Se guardan aparte del estado semanal: el historial no se borra al cambiar de semana.
  function leerIng() {
    let x; try { x = JSON.parse(localStorage.getItem(CLAVE_ING)); } catch (e) { x = null; }
    x = x || {};
    x.lista = x.lista || [];
    if (!x.borrador) x.borrador = nuevoBorrador();
    return x;
  }
  function guardarIng(x) { localStorage.setItem(CLAVE_ING, JSON.stringify(x)); }
  function nuevoBorrador() { return { ingreso_id: `ing-${dispositivo()}-${uuid().slice(0, 8)}`, fecha: iso(new Date()), proveedor: '', items: [], editando: false }; }
  const fechaCorta = (f) => f ? f.split('-').reverse().slice(0, 2).join('/') : '';
  const mismaUnidad = (a, b) => { const n = (t) => normalizarTxt(t).replace(/s$/, ''); return !!a && n(a) === n(b); };

  function pantallaIngreso() {
    const ing = leerIng();
    const b = ing.borrador;
    const enBorrador = new Set(b.items.map((x) => x.id));
    // productos del último pedido que todavía no están cargados
    const delPedido = pedidoGuardadoItems().filter((x) => !enBorrador.has(x.producto_id));
    const disponibles = Object.keys(CAT.productos).filter((id) => !enBorrador.has(id));
    const hoy = iso(new Date());
    $app.innerHTML = `
    <div class="pantalla">
      <div class="cab">
        <a class="volver" href="#/" aria-label="Volver al inicio">${icono.atras}</a>
        <div class="centro"><h1>${b.editando ? 'Editar ingreso' : 'Registrar ingreso'}</h1><p class="sub">Mercadería que llegó: sirve para calcular el consumo real</p></div>
        ${b.editando ? '<button class="link-btn" data-acc="descartar">Cancelar edición</button>' : ''}
      </div>
      <div class="ingreso-datos">
        <label class="campo">Fecha en que llegó<input type="date" data-campo="fecha" value="${esc(b.fecha)}" max="${hoy}"></label>
        <label class="campo">Proveedor (opcional)<input data-campo="proveedor" value="${esc(b.proveedor)}" maxlength="80" placeholder="Ej.: Frigorífico, verdulería…" autocomplete="off"></label>
      </div>
      ${delPedido.length ? `<button class="mini borde cargar-pedido" data-acc="cargar-pedido">${icono.carrito} Cargar los ${delPedido.length} productos del pedido de esta semana</button>` : ''}
      <section class="seccion"><h2>Productos recibidos (${b.items.length})</h2>
        <p class="sub">Poné la cantidad en la misma unidad en que se cuenta (kg, unidad, botella…), así el consumo da bien.</p>
        ${b.items.length ? `<div class="lista">${b.items.map((x) => {
          const p = CAT.productos[x.id];
          return `<div class="fila-ingreso" data-id="${esc(x.id)}">
            <span class="n">${esc(p.n)}<small>${esc(p.c)}${x.pedido ? ` · pedido: ${esc(x.pedido)}` : ''}</small></span>
            <input class="cant" data-cant inputmode="decimal" aria-label="Cantidad recibida de ${esc(p.n)}" value="${x.cant != null ? esc(String(x.cant).replace('.', ',')) : ''}" placeholder="0">
            <span class="u">${esc(unidadPlural(p.u, 2))}</span>
            <button class="quitar" data-quitar aria-label="Quitar ${esc(p.n)}">×</button>
          </div>`;
        }).join('')}</div>` : '<p class="tarjeta sub">Todavía no cargaste productos. Buscalos abajo o cargá los del pedido.</p>'}
      </section>
      ${formBuscador('Agregar producto recibido')}
      <button class="btn btn-pri" data-acc="guardar-ingreso">${icono.ok} ${b.editando ? 'Guardar cambios' : 'Guardar ingreso'}</button>
      <section class="seccion historial"><h2>Últimos ingresos de esta tablet</h2>
        <div id="historial">${historialIngresos(ing)}</div>
      </section>
    </div>`;

    const cambiar = (fn) => { const x = leerIng(); fn(x.borrador); guardarIng(x); };
    $app.querySelectorAll('[data-campo]').forEach((el) => el.addEventListener('input', () => cambiar((bb) => { bb[el.dataset.campo] = el.value.slice(0, 80); })));
    $app.querySelectorAll('.fila-ingreso').forEach((row) => {
      const id = row.dataset.id;
      row.querySelector('[data-cant]').addEventListener('input', (e) => {
        const v = e.target.value.replace(',', '.').replace(/[^0-9.]/g, '');
        const n = parseFloat(v);
        cambiar((bb) => { const it = bb.items.find((x) => x.id === id); if (it) it.cant = (v === '' || isNaN(n)) ? null : n; });
      });
      row.querySelector('[data-quitar]').addEventListener('click', () => { cambiar((bb) => { bb.items = bb.items.filter((x) => x.id !== id); }); pantallaIngreso(); });
    });
    const agregar = (id, enfocar = true) => {
      cambiar((bb) => { if (!bb.items.some((x) => x.id === id)) bb.items.push({ id, cant: null }); });
      pantallaIngreso();
      if (enfocar) { const el = $app.querySelector(`.fila-ingreso[data-id="${id}"] [data-cant]`); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } }
    };
    crearBuscador($app.querySelector('[data-acc="agregar"]'), disponibles, agregar);
    const cp = $app.querySelector('[data-acc="cargar-pedido"]');
    if (cp) cp.addEventListener('click', () => {
      cambiar((bb) => delPedido.forEach((x) => {
        const p = CAT.productos[x.producto_id];
        if (!p || bb.items.some((y) => y.id === x.producto_id)) return;
        // solo se precarga la cantidad si se pidió en la misma unidad en que se cuenta
        const igual = mismaUnidad(x.unidad_compra, p.u) || mismaUnidad(x.unidad_compra, unidadPlural(p.u, 2));
        bb.items.push({ id: x.producto_id, cant: igual ? x.cantidad : null, pedido: `${fmt(x.cantidad)} ${x.unidad_compra}` });
      }));
      pantallaIngreso();
      toast('Revisá las cantidades: cargá lo que llegó de verdad');
    });
    const ds = $app.querySelector('[data-acc="descartar"]');
    if (ds) ds.addEventListener('click', () => { const x = leerIng(); x.borrador = nuevoBorrador(); guardarIng(x); pantallaIngreso(); });
    $app.querySelector('[data-acc="guardar-ingreso"]').addEventListener('click', () => {
      if (!estado.responsable) return pedirResponsable(() => pantallaIngreso());
      guardarIngreso();
    });
    // delegado: el historial se redibuja cuando sale un envío de la cola
    $app.querySelector('#historial').addEventListener('click', (ev) => {
      const el = ev.target.closest('[data-editar]');
      if (!el) return;
      const x = leerIng();
      const h = x.lista.find((y) => y.ingreso_id === el.dataset.editar);
      if (!h) return;
      x.borrador = { ingreso_id: h.ingreso_id, fecha: h.fecha, proveedor: h.proveedor, items: h.items.map((y) => ({ id: y.producto_id, cant: y.cantidad })), editando: true };
      guardarIng(x); pantallaIngreso(); window.scrollTo(0, 0);
    });
  }
  function historialIngresos(ing) {
    if (!ing.lista.length) return '<p class="sub">Todavía no registraste ingresos en esta tablet.</p>';
    const enCola = new Set(estado.cola.filter((e) => e.tipo === 'ingreso').map((e) => e.ingreso_id));
    return `<div class="lista">${ing.lista.slice(0, 15).map((h) => `
      <div class="fila-hist">
        <span class="n">${esc(fechaCorta(h.fecha))}${h.proveedor ? ` · ${esc(h.proveedor)}` : ''}<small>${h.items.length} producto${h.items.length === 1 ? '' : 's'} · ${enCola.has(h.ingreso_id) ? 'en cola, se envía con señal' : 'guardado en la planilla'}</small></span>
        <button class="link-btn" data-editar="${esc(h.ingreso_id)}">Editar</button>
      </div>`).join('')}</div>`;
  }
  function pedidoGuardadoItems() {
    // lo que quedó en el pedido de esta semana (lo que se descargó o compartió)
    const ped = estado.pedido;
    if (!ped || ped.semana !== estado.semana || !ped.items) return [];
    return ped.items;
  }
  function guardarIngreso() {
    const x = leerIng();
    const b = x.borrador;
    if (!b.items.length) return toast('Agregá al menos un producto');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '')) return toast('Falta la fecha');
    if (b.fecha > iso(new Date())) return toast('La fecha no puede ser futura');
    const falta = b.items.find((it) => it.cant == null);
    if (falta) {
      toast(`Falta la cantidad de ${CAT.productos[falta.id].n}`);
      const el = $app.querySelector(`.fila-ingreso[data-id="${falta.id}"] [data-cant]`);
      if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); }
      return;
    }
    const items = b.items.filter((it) => it.cant > 0).map((it) => {
      const p = CAT.productos[it.id];
      return { producto_id: it.id, nombre: p.n, categoria: p.c, cantidad: it.cant, unidad: p.u };
    });
    if (!items.length) return toast('Todas las cantidades están en 0');
    const envio = { tipo: 'ingreso', ingreso_id: b.ingreso_id, fecha: b.fecha, proveedor: b.proveedor.trim(), responsable: estado.responsable, items };
    estado.cola = estado.cola.filter((e) => e.ingreso_id !== envio.ingreso_id);
    estado.cola.push(envio);
    guardar();
    x.lista = [{ ingreso_id: b.ingreso_id, fecha: b.fecha, proveedor: envio.proveedor, items }].concat(x.lista.filter((h) => h.ingreso_id !== b.ingreso_id)).slice(0, 30);
    x.borrador = nuevoBorrador();
    guardarIng(x);
    toast(b.editando ? 'Ingreso actualizado' : 'Ingreso guardado');
    pantallaIngreso();
    procesarCola();
  }

  // ---------- Consumo (Fase 3) ----------
  function leerCons() { try { return JSON.parse(localStorage.getItem(CLAVE_CONS)) || null; } catch (e) { return null; } }
  async function traerConsumo(semana) {
    const url = urlScript();
    if (!url || !navigator.onLine) return { ok: false, motivo: url ? 'sin conexión' : 'planilla sin configurar' };
    try {
      const r = await fetch(`${url}?accion=consumo${semana ? `&semana=${encodeURIComponent(semana)}` : ''}`).then((x) => x.json());
      if (!r.ok) throw new Error(r.error || 'error');
      r.en = new Date().toISOString();
      localStorage.setItem(CLAVE_CONS, JSON.stringify(r));
      return { ok: true };
    } catch (e) { return { ok: false, motivo: 'no se pudo leer la planilla' }; }
  }
  function filasConsumo(d) {
    return Object.entries(d.filas || {}).filter(([id]) => CAT.productos[id]).map(([id, f]) => {
      const p = CAT.productos[id];
      const ok = f.ant !== null && f.act !== null;
      const cons = ok ? Math.round((f.ant + f.ing - f.act) * 1000) / 1000 : null;
      return { id, p, ...f, cons, revisar: ok && cons < 0 };
    });
  }
  function pantallaConsumo() {
    const d = leerCons();
    const cab = (extra) => `
      <div class="cab">
        <a class="volver" href="#/" aria-label="Volver al inicio">${icono.atras}</a>
        <div class="centro"><h1>Consumo real</h1><p class="sub">${extra}</p></div>
        <button class="link-btn" data-acc="actualizar">Actualizar</button>
      </div>`;
    if (!d || !d.semana || !d.anterior) {
      $app.innerHTML = `<div class="pantalla">${cab('Stock anterior + ingresos − stock actual')}
        <p class="tarjeta sub">${!d ? 'Cargando datos de la planilla…' : !d.semana ? 'Todavía no hay conteos en la planilla.' : `Hace falta el conteo de dos semanas para calcular el consumo. Por ahora solo está la semana del ${esc(fechaCorta(d.semana))}.`}</p></div>`;
    } else {
      const filas = filasConsumo(d);
      const calc = filas.filter((f) => f.cons !== null);
      const sinDato = filas.length - calc.length;
      const revisar = calc.filter((f) => f.revisar);
      const soloRev = !!pantallaConsumo.soloRevisar;
      const ver = (soloRev ? revisar : calc).sort((a, b) => a.p.n.localeCompare(b.p.n));
      const cats = [...new Set(ver.map((f) => f.p.c))].sort();
      const i = d.semanas.indexOf(d.semana);
      const total = CAT.areas.length;
      const incompleta = [d.areas_anterior < total ? `la semana del ${fechaCorta(d.anterior)} tiene ${d.areas_anterior} de ${total} áreas` : '', d.areas < total ? `la del ${fechaCorta(d.semana)} tiene ${d.areas} de ${total}` : ''].filter(Boolean);
      $app.innerHTML = `<div class="pantalla">${cab(`Del conteo del ${esc(fechaCorta(d.desde))} al del ${esc(fechaCorta(d.hasta))}`)}
        <div class="semana-nav">
          <button class="mini borde" data-sem="${esc(d.semanas[i - 1] || '')}" ${i > 1 ? '' : 'disabled'} aria-label="Semana anterior">‹<span class="ancho"> Anterior</span></button>
          <span>Semana del ${esc(fechaCorta(d.semana))}</span>
          <button class="mini borde" data-sem="${esc(d.semanas[i + 1] || '')}" ${i < d.semanas.length - 1 ? '' : 'disabled'} aria-label="Semana siguiente"><span class="ancho">Siguiente </span>›</button>
        </div>
        ${incompleta.length ? `<div class="aviso" role="status">${icono.alerta}<span>Conteo incompleto: ${esc(incompleta.join(' y '))}. Los productos de las áreas que faltan quedan sin dato.</span></div>` : ''}
        <div class="resumen-cons">
          <div><b>${calc.length}</b><span>con consumo</span></div>
          <div class="${revisar.length ? 'rev' : ''}"><b>${revisar.length}</b><span>para revisar</span></div>
          <div><b>${sinDato}</b><span>sin dato</span></div>
        </div>
        ${seccionAlertas()}
        <p class="sub">Consumo = stock anterior + ingresos − stock actual. Si da negativo, seguro falta cargar un ingreso o hay un error de conteo.</p>
        ${revisar.length || soloRev ? `<label class="filtro"><input type="checkbox" data-acc="solo-revisar" ${soloRev ? 'checked' : ''}> Ver solo los que hay que revisar</label>` : ''}
        ${cats.length ? cats.map((c) => `<section class="seccion"><h2>${esc(c)}</h2><div class="lista">
          <div class="fila-cons enc" aria-hidden="true"><span></span><span>Anterior</span><span>+ Ingresos</span><span>− Actual</span><span>= Consumo</span></div>
          ${ver.filter((f) => f.p.c === c).map((f) => `
            <div class="fila-cons ${f.revisar ? 'rev' : ''}" data-id="${esc(f.id)}">
              <span class="n">${esc(f.p.n)}<small>${esc(unidadPlural(f.p.u, 2))}${f.revisar ? ' · negativo: revisar' : ''}</small></span>
              <span data-l="Anterior">${fmt(f.ant)}</span><span data-l="Ingresos">${f.ing ? '+' + fmt(f.ing) : '—'}</span><span data-l="Actual">${fmt(f.act)}</span>
              <b data-l="Consumo">${fmt(f.cons)}</b>
            </div>`).join('')}
        </div></section>`).join('') : '<p class="tarjeta sub">No hay productos contados en las dos semanas.</p>'}
        <div class="acciones-pedido una"><button class="btn btn-sec" data-acc="excel-cons">${icono.bajar} Descargar Excel</button></div>
        <p class="nota-envio">Datos de la planilla · actualizado ${esc(new Date(d.en).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }))} h</p>
      </div>`;
      const sr = $app.querySelector('[data-acc="solo-revisar"]');
      if (sr) sr.addEventListener('change', () => { pantallaConsumo.soloRevisar = sr.checked; pantallaConsumo(); });
      $app.querySelectorAll('[data-sem]').forEach((b) => b.addEventListener('click', async () => {
        if (!b.dataset.sem) return;
        toast('Cargando…');
        const r = await traerConsumo(b.dataset.sem);
        if (!r.ok) toast(`No se pudo cargar: ${r.motivo}`);
        if (location.hash.startsWith('#/consumo')) pantallaConsumo();
      }));
      $app.querySelector('[data-acc="excel-cons"]').addEventListener('click', () => descargarConsumo(d, filas));
    }
    $app.querySelector('[data-acc="actualizar"]').addEventListener('click', async () => {
      toast('Actualizando…');
      const r = await traerConsumo(leerCons()?.semana);
      if (!r.ok) toast(`No se pudo actualizar: ${r.motivo}`);
      if (location.hash.startsWith('#/consumo')) pantallaConsumo();
    });
    if (!pantallaConsumo.cargado) {
      pantallaConsumo.cargado = true;
      Promise.all([traerConsumo(null), traerPronostico()]).then(([r]) => {
        if (!r.ok && !leerCons()) toast(`No se pudo cargar: ${r.motivo}`);
        if (location.hash.startsWith('#/consumo')) pantallaConsumo();
      });
    }
  }
  function seccionAlertas() {
    const pron = leerPron();
    const n = pron.historial.length;
    if (n < 3) return `<p class="sub alertas-nota">Las alertas de tendencia y de productos sin movimiento aparecen con 3 semanas de consumo (hay ${n}).</p>`;
    const al = Pronostico.alertas(pron.historial, pron.temporadas, pron.stock);
    const nom = (id) => CAT.productos[id] ? CAT.productos[id].n : id;
    const u = (id) => CAT.productos[id] ? unidadPlural(CAT.productos[id].u, 2) : '';
    const filas = [
      ...al.sube.slice(0, 8).map((x) => `<div class="alerta sube"><span class="ic" aria-hidden="true">↑</span><span><b>${esc(nom(x.id))}</b> la última semana se consumió ${x.cambio}% más que su promedio</span></div>`),
      ...al.baja.slice(0, 8).map((x) => `<div class="alerta baja"><span class="ic" aria-hidden="true">↓</span><span><b>${esc(nom(x.id))}</b> la última semana se consumió ${Math.abs(x.cambio)}% menos que su promedio</span></div>`),
      ...al.sinMovimiento.slice(0, 12).map((x) => `<div class="alerta quieto"><span class="ic" aria-hidden="true">•</span><span><b>${esc(nom(x.id))}</b> sin consumo hace ${x.semanas} semanas y hay ${fmt(x.stock)} ${esc(u(x.id))}</span></div>`)
    ];
    return `<section class="seccion"><h2>Alertas</h2>
      ${filas.length ? `<div class="lista alertas">${filas.join('')}</div><p class="sub">Se compara la última semana con las anteriores, descontando el efecto de la temporada (en verano se espera que todo suba).</p>` : '<p class="tarjeta sub">Sin cambios fuertes de consumo ni productos quietos.</p>'}</section>`;
  }
  function descargarConsumo(d, filas) {
    const cel = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const num = (n) => (n === null || n === undefined) ? '' : String(n).replace('.', ',');
    const orden = [...filas].sort((a, b) => a.p.c.localeCompare(b.p.c) || a.p.n.localeCompare(b.p.n));
    const lineas = [['Categoría', 'Producto', 'Unidad', 'Stock anterior', 'Ingresos', 'Stock actual', 'Consumo', 'Revisar'].map(cel).join(';')]
      .concat(orden.map((f) => [cel(f.p.c), cel(f.p.n), cel(f.p.u), num(f.ant), num(f.ing), num(f.act), num(f.cons), f.revisar ? 'SI' : ''].join(';')));
    const blob = new Blob(['\ufeff' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `consumo-${d.semana}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- arranque ----------
  window.addEventListener('hashchange', render);
  window.addEventListener('online', () => { procesarCola(); traerAnterior(); });
  window.addEventListener('offline', () => { if (!location.hash.includes('/area/') && !pantallaPropia()) render(); });

  async function iniciar() {
    try {
      const resp = await fetch('catalogo.json');
      CAT = await resp.json();
    } catch (e) {
      $app.innerHTML = '<div class="pantalla"><h1 class="titulo-display">No se pudo cargar el catálogo</h1><p class="sub">Abrí la app una vez con internet para que quede guardada.</p></div>';
      return;
    }
    cargarEstado();
    render();
    procesarCola();
    traerAnterior();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }
  // para los tests
  window.__stock = { lunesDe, esRaro: (...a) => esRaro(...a), textoPedido, get estado() { return estado; }, get catalogo() { return CAT; } };
  iniciar();
})();
