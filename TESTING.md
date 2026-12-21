# Checklist de pruebas: Fase 1 (conteo)

Probar en la tablet en vertical y en un celular. Marcar ✅ / ❌ y anotar qué pasó.

## Inicio
- [ ] Se ven las 12 áreas con "Pendiente · N productos".
- [ ] Sin nombre cargado, al tocar un área pide "¿Quién cuenta hoy?". Cancelar no entra al área.
- [ ] "Cambiar" responsable funciona y queda guardado al recargar.

## Conteo
- [ ] El orden de productos coincide con el recorrido real del área (izquierda a derecha, heladera por heladera).
- [ ] Teclado: números, coma (solo una), borrar. Máximo 3 decimales.
- [ ] − y + suman/restan 1 y nunca bajan de 0.
- [ ] Tocar rápido + / − o el teclado no hace zoom (doble tap) y cuenta cada toque. El pellizco sí hace zoom.
- [ ] "No hay (0)" guarda 0 y pasa al siguiente.
- [ ] "Siguiente" sin tocar nada deja el producto **sin contar** (no 0).
- [ ] Flecha atrás vuelve al anterior con su valor.
- [ ] "Semana pasada" muestra el valor de la planilla del 13/12.
- [ ] Cargar 10 veces más que la semana pasada muestra el aviso naranja (ej. Lomo entero: 48 en vez de 4,8).
- [ ] Cerrar la app a mitad de área y volver: retoma en el primer producto sin contar, con lo cargado.
- [ ] En el último producto el botón dice "Terminar" y lleva al resumen.

## Resumen y envío
- [ ] Los contadores (sin problemas / para revisar / sin contar) cuadran con lo cargado.
- [ ] "Corregir" y "Contar" llevan al producto correcto.
- [ ] "No hay (0)" desde el resumen lo pasa a contados.
- [ ] Enviar sin internet (modo avión): queda "se envía solo cuando haya señal" y en Inicio "1 envío en cola · sin conexión".
- [ ] Al volver la señal se envía solo y en la planilla aparece **una sola vez** (sin duplicados).
- [ ] En la hoja `conteos`: no contados con `contado = NO` y cantidad vacía; los 0 con `SI` y 0.
- [ ] Modificar un área ya enviada la marca "Con cambios sin enviar" y deja "Enviar de nuevo".

## Offline e instalación
- [ ] "Agregar a pantalla de inicio" la instala con ícono propio y abre sin barra del navegador.
- [ ] Con la app instalada y en modo avión, abre y deja contar.

## Casos raros (QA)
- [ ] Dos tablets contando áreas distintas a la vez → ambas llegan a la planilla.
- [ ] Dos envíos de la misma área → en la Fase 2 vale el último (anotar si molesta ver los dos en la hoja).
- [ ] Cambio de semana (poner la fecha del sistema al lunes siguiente): lo contado pasa a "semana pasada" y todo vuelve a Pendiente.

## Pedido sugerido (Fase 2)
Antes: enviá el conteo de al menos un área (ej. Cámara negativa) desde la tablet.
- [ ] En Inicio aparece el botón **Ver pedido**; al tocarlo abre "Pedido sugerido" con la semana actual.
- [ ] Si faltan áreas por enviar, arriba avisa cuáles faltan (el stock puede estar incompleto).
- [ ] Un producto con stock por debajo del mínimo aparece tildado con una cantidad sugerida (máximo − stock).
- [ ] Un producto en 0 sin máximo aparece **sin tildar** ("en 0"), para que decidas vos.
- [ ] Cambiar una cantidad o la unidad de compra (texto libre: kg, cajas, horma…) queda guardado si salís y volvés.
- [ ] Destildar un producto lo saca del pedido (el contador de arriba baja).
- [ ] "Agregar otro producto": al escribir 2+ letras aparecen hasta 8 coincidencias (sin importar acentos ni el orden de las palabras); tocar una la agrega en su categoría. Enter agrega la primera.
- [ ] **Actualizar** trae el stock nuevo de la planilla sin pisar lo que editaste a mano.
- [ ] **Descargar Excel** baja `pedido-AAAA-MM-DD.csv` y abre bien en Excel/Sheets (acentos OK, columnas separadas).
- [ ] **Compartir por WhatsApp** abre WhatsApp con el pedido agrupado por categoría.
- [ ] Después de descargar o compartir, en la planilla aparece la hoja **pedidos** con esas filas.
- [ ] La primera vez, la planilla crea la hoja **parametros** (mín/máx sugeridos). Si cambiás un mín/máx ahí, el pedido lo usa al tocar Actualizar.

## Ingresos y consumo (Fase 3)
**Registrar ingreso** (Inicio > Registrar ingreso):
- [ ] La fecha viene con la de hoy; no deja poner una fecha futura.
- [ ] Si esta semana descargaste o compartiste un pedido, aparece "Cargar los N productos del pedido". Al tocarlo se cargan; si se pidió en la misma unidad en que se cuenta, viene con la cantidad del pedido, y si no (ej. "2 hormas" de algo que se cuenta en kg), viene vacío con el pedido como referencia.
- [ ] El buscador agrega productos que no estaban en el pedido.
- [ ] La × saca un producto.
- [ ] Si un producto queda sin cantidad, no deja guardar y te lleva a ese campo.
- [ ] Si salís a la mitad y volvés (o recargás), lo que estabas cargando sigue ahí.
- [ ] Al guardar: el formulario queda limpio, aparece en "Últimos ingresos" y en la planilla, hoja **ingresos**, una fila por producto.
- [ ] "Editar" en un ingreso viejo lo abre, y al guardar los cambios se **reemplaza** en la planilla (no se duplica).
- [ ] Sin internet: se guarda igual, dice "en cola", y se envía solo al volver la señal.

**Consumo** (Inicio > Consumo). Hace falta que la planilla tenga conteos de 2 semanas:
- [ ] Muestra "Del conteo del X al del Y" y, por producto: anterior, + ingresos, − actual, = consumo.
- [ ] Ejemplo para controlar a mano: anterior 30, ingresó 90, actual 20 → consumo 100.
- [ ] Un consumo negativo aparece en naranja "para revisar" (falta un ingreso o hay un error de conteo). "Ver solo los que hay que revisar" filtra esos.
- [ ] Si faltan áreas en alguna de las dos semanas, avisa arriba.
- [ ] Las flechas cambian de semana. "Descargar Excel" baja `consumo-AAAA-MM-DD.csv`.
- [ ] Regla de fechas: un ingreso cuenta para la semana si llegó **después** del conteo anterior y **hasta el día** del conteo actual (inclusive).

## Pronóstico por temporada (Fase 4)
Cómo funciona: el consumo de cada semana se divide por el factor de temporada de esa semana, se promedian las últimas 4 (la más nueva pesa más) y se multiplica por el factor de los próximos 7 días. El pedido es eso + 25% de margen − stock. Con menos de 4 semanas de datos se mezcla con el mín/máx (1 semana = 25% pronóstico, 2 = 50%, 3 = 75%).

**Planilla:**
- [ ] Al abrir el pedido aparece la hoja **temporadas** con el calendario 2027 (verano ×2,5, Semana Santa ×2, vacaciones de invierno de Córdoba ×1,6, fines de semana largos ×1,4, fiestas ×2). Son valores para validar con el negocio: se pueden cambiar, borrar o agregar filas (desde, hasta, nombre, factor).

**Pedido** (hoy, con una sola semana contada):
- [ ] Arriba dice "Todavía sin historial de consumo" y que se usa el mínimo y máximo.
- [ ] Del 21/12 en adelante avisa "Próximos 7 días: Fiestas de fin de año (×2)".
- [ ] Con 2 semanas contadas, dice "Pronóstico con 1 semana de consumo" y cada producto muestra "consumo previsto X/sem".
- [ ] Cambiar un factor en la hoja temporadas y tocar Actualizar cambia los previstos.

**Consumo:**
- [ ] Con menos de 3 semanas de consumo dice cuándo aparecen las alertas.
- [ ] Con 3 o más: lista los productos que subieron o bajaron fuerte (sin contar la temporada) y los que no se mueven hace semanas teniendo stock.
