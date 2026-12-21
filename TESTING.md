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
