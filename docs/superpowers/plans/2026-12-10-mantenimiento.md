# Plan de mantenimiento del candidato 0.9.13

> **Para ejecutar este plan:** usar superpowers:executing-plans o superpowers:subagent-driven-development. Cada corrección funcional requiere observar una regresión fallida antes de cambiar producción.

**Objetivo:** cerrar funciones incompletas y deuda verificable sin alterar los contratos de Zotero, plantillas ni la nota dorada.

**Estrategia:** completar los comportamientos visibles y la validación nativa. Limpiar después el código sin uso comprobado. Medir antes de cambiar las cachés o introducir virtualización.

**Tecnología:** TypeScript estricto, Vitest, esbuild, Obsidian de escritorio y pnpm.

**Contrato:** [especificaciones](../../especificaciones.md) y [restricciones](../../../CONSTRAINTS.md). La API sigue en `http://localhost:23119/api/`.

## Hallazgos comprobados

| Prioridad | Evidencia | Consecuencia |
| --- | --- | --- |
| P1 | `src/ui/ItemsPanel.ts` reconstruye cada campo complejo con `fieldLabel(c.field)`. `issue` y `number` pueden compartir la etiqueta traducida. | La desambiguación visible se pierde al reconstruir filas, aunque se conserva el identificador. |
| P1 | Varios comandos de `src/main.ts` llaman `loadLibrary(false)`. `openSearchPreview()` termina sin aviso si no obtiene índice. | Una orden puede finalizar sin explicación visible cuando falla la carga. |
| P1 | `scripts/mock-local-api.mjs` responde 404 en `/api/`, recurso usado por el diagnóstico. | El fixture no permite probar la conexión con el recorrido documentado. |
| P2 | El compilador con `--noUnusedLocals --noUnusedParameters` detecta un parámetro sin uso en `syncRowFormat`, dos imports de pruebas y `headerOf` en `tests/panels.test.ts`. `ResultsPanel` inserta `summary` dos veces seguidas. | Código de mantenimiento redundante, sin fallo funcional observado. |
| P2 | El comentario de `TagEntry.count` describe el modo O como una unión; la implementación cuenta cada etiqueta por sí misma. | La documentación interna contradice el comportamiento. |
| P2 | `createEngine()` lee todas las plantillas al preparar el renderer; la firma de tarjeta incluye el contenido de todas. | Puede invalidar tarjetas por cambios ajenos. Requiere medición antes de optimizar. |

La lectura de `baseUrl`, `defaultRowFormat` y las plantillas individuales antiguas en `src/settings.ts` y `src/template/choices.ts` mantiene la migración de ajustes. `EXPLORER_PAGE` se usa en el Explorador. No hay evidencia para retirarlos.

## Trabajo previsto

### 1. Completar los comportamientos visibles

- [ ] En `tests/panels.test.ts`, reproducir la pérdida de desambiguación al añadir o quitar una condición. Corregir `ItemsPanel.syncRows` y comprobar que los identificadores `issue` y `number` siguen intactos.
- [ ] En `tests/viewIntegration.test.ts`, simular carga fallida desde búsqueda previa, comparación, Explorador e informe. Exigir aviso visible y ausencia de modal obsoleto; unificar la respuesta en `src/main.ts`.
- [ ] Añadir a `scripts/mock-local-api.mjs` una respuesta de API sintética para `/api/`. Verificar el diagnóstico y los recursos `users/0` en el puerto fijo.
- [ ] Ejecutar pruebas focalizadas, `pnpm run check`, build y `pnpm run smoke`.

### 2. Retirar solo código sin uso confirmado

- [ ] Quitar el parámetro `templates` de `syncRowFormat` y su argumento. Quitar los dos imports y `headerOf` de pruebas. Retirar la segunda inserción consecutiva de `summary`.
- [ ] Actualizar el comentario de `TagEntry.count` para explicar el total propio en modo O.
- [ ] Repetir el comando de TypeScript con comprobaciones de símbolos sin uso, `pnpm run check` y `git diff --check`. Conservar las pruebas de migración en `tests/settings.test.ts` y `tests/localEndpoint.test.ts`.

### 3. Validar el candidato en Obsidian

- [ ] Instalar el bundle exacto en una bóveda sintética y repetir apertura, sincronización, siete listas de plantillas, retirada y renombrado, filtros largos, Explorador con más de 200 ítems, salida sin sobrescritura, teclado y ancho reducido. Registrar versión y errores en [la matriz de publicación](../../lista-release.md).
- [ ] Probar la versión mínima declarada, Obsidian 1.15.0. Corregir cualquier incompatibilidad o revisar el mínimo antes de distribuir.
- [ ] Verificar `pnpm run check`, dos builds deterministas, `pnpm run smoke`, `pnpm run release:prepare` y `pnpm run release:verify -- dist/zotero-library-0.9.13`. Confirmar la nota dorada y los tres archivos instalables.

### 4. Medir antes de ampliar rendimiento

- [ ] Repetir la [medición de tarjetas](../../desarrollo.md#medición-de-las-tarjetas-de-resultados) tras editar una plantilla habilitada y otra ajena. Registrar lecturas, invalidaciones y tiempo de presentación.
- [ ] Desplazarse continuamente hasta acumular cientos de tarjetas. Medir DOM y memoria tras recolección. Decidir con esos datos si conviene una firma de caché más selectiva o virtualización, conservando el contexto `index` de las plantillas.

### 5. Integrar tras validar

- [ ] Preparar un PR en borrador y comprobar CI en Windows, macOS y Linux sobre el mismo commit cuando se autorice la subida.
- [ ] Actualizar matriz y changelog con lo probado. Completar la revisión comunitaria antes de etiquetar una versión.

## Criterio de cierre

Las correcciones funcionales tienen regresiones observadas antes y después. La limpieza deja cero errores de símbolos sin uso en la comprobación adicional. La matriz distingue pruebas simuladas, Obsidian nativo y CI remoto. Las migraciones se conservan y la virtualización se decide con mediciones nuevas.
