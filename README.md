# Stock semanal (PWA)

App de conteo de stock por área. Funciona sin conexión y envía cada área a Google Sheets.

## Estructura
- `index.html`, `styles.css`, `app.js`: la app (sin dependencias ni build).
- `catalogo.json`: productos y áreas en orden de recorrido. Se genera con `python tools/exportar_catalogo.py "<planilla.xlsx>" catalogo.json` (usa `../fase0/generar_catalogo.py`).
- `sw.js`: service worker (offline). **Al cambiar cualquier archivo, subir `VERSION` en `sw.js` y el `?v=` de `index.html`** para que las tablets bajen lo nuevo (GitHub Pages cachea 10 minutos).
- `config.js`: URL del Apps Script (también se puede cargar desde la app, en Configuración).
- `apps-script/Code.gs`: backend que se pega en la planilla de Google.
- `tests/e2e.js`: test end-to-end con Playwright.

## Cómo se guarda el conteo
- En la tablet (localStorage), producto por producto: si se corta o se cierra la app, no se pierde nada.
- "No hay (0)" guarda 0. Lo que no se toca queda como **no contado** (se envía vacío, no como 0).
- Al enviar, si no hay señal queda en cola y sale solo cuando vuelve.
- La semana arranca el lunes. Al cambiar de semana, lo contado pasa a ser "semana pasada".

## Publicar el backend (una vez)
1. Crear una planilla de Google nueva → Extensiones → Apps Script.
2. Pegar `apps-script/Code.gs` y guardar.
3. Implementar → Nueva implementación → tipo **Aplicación web** → Ejecutar como **yo**, acceso **cualquier persona** → Implementar y autorizar.
4. Copiar la URL que termina en `/exec` y pegarla en la app: Inicio → Configuración.
5. Probar: abrir la URL en el navegador tiene que mostrar `{"ok":true,"app":"stock",...}`.

## Catálogo (Fase 0)
`fase0/` arma el catálogo maestro desde la planilla semanal. La planilla (.xlsx) no se sube al repo: `PLANILLA=/ruta/planilla.xlsx pytest -q fase0`.

## GitHub Pages
Settings → Pages → Deploy from a branch → `main` / root.
