# Renderizado incremental y progresivo en Resultados

La ejecución aprobada parte de 1530bf7. El contrato funcional está en [las especificaciones](../../especificaciones.md). Se conserva la paginación de 30 tarjetas, las plantillas de confianza y el alcance de salida de los grupos plegados.

- [x] Medir en Obsidian de escritorio con el panel y el índice del proyecto, 30, 300 y 1000 anotaciones sintéticas, en frío y al repetir filtros. Registrar primera presentación, lote completo, reutilización y desplazamiento.
- [x] Cubrir en pruebas los cambios exclusivos de salida, los cambios de índice, plantilla, resaltado y posición, las apariciones en varios grupos y la cancelación durante un lote.
- [x] Separar la actualización de controles de salida. Reconciliar las tarjetas montadas por grupo, clave y dependencias de contenido. Conservar grupos plegados y el ancla visible si sigue en los resultados.
- [x] Distribuir el trabajo nuevo en tandas cancelables, priorizando el contenido visible y manteniendo «Mostrar más».
- [x] Repetir la medición, verificar con `pnpm run check`, compilación y cinco pruebas de humo, y revisar la entrega. La virtualización se evaluará posteriormente.
