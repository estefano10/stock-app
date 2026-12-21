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
