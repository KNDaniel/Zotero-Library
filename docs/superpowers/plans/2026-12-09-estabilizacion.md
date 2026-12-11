# Plan de implementación de la estabilización de Zotero Library

> **Para agentes:** usa `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Como alternativa, usa `superpowers:subagent-driven-development` si el usuario elige delegación. Las casillas registran resultados verificados; este plan no autoriza publicar ni implementar producto antes de su revisión.

**Objetivo:** corregir la identidad e integridad de datos y los fallos de interfaz reproducidos, y continuar el desarrollo en GitHub con comprobaciones reproducibles.

**Arquitectura:** mantener las capas actuales. Añadir identidad y generación a las operaciones de biblioteca, rechazar descargas incompletas en la fuente y ordenar la adopción de renders en la vista. Corregir los controles afectados sin reestructurar las cachés ni el renderizador Markdown.

**Tecnologías:** TypeScript estricto, Obsidian de escritorio, Nunjucks, esbuild, Vitest, jsdom, Node.js 26.13.1 y pnpm 12.18.0.

**Diseño:** [contratos de estabilización](../specs/2026-12-09-estabilizacion-design.md). Leer también [especificaciones vigentes](../../especificaciones.md), [AGENTS.md](../../../AGENTS.md) y [CONSTRAINTS.md](../../../CONSTRAINTS.md).

## Restricciones globales

- Node.js `26.13.1`, pnpm `12.18.0`, Obsidian mínimo `1.15.0`, solo escritorio.
- Mantener `0.9.12` en paquete y manifiesto hasta preparar la siguiente versión; esa base local no equivale al release publicado.
- Usar exclusivamente pnpm. Conservar dependencias, `pnpm-lock.yaml` y `pnpm-workspace.yaml`; cualquier actualización requiere una tarea justificada.
- No editar `main.js`; compilar desde `src/` antes de los cinco smoke.
- Conservar `tests/fixtures/golden-note.md` byte por byte y `strict` de TypeScript.
- No declarar métodos reservados de Obsidian en clases de vista. Respetar `tests/viewContract.test.ts`.
- Nunjucks usa `autoescape: false` y no tiene sandbox. Las plantillas deben ser de confianza.
- Concurrencia de comprobación PNG limitada a 8; conservar el orden de resultados y propagar errores.
- No refactorizar componentes Markdown por tarjeta, caché de plantillas ni alturas dinámicas de `VirtualList` sin medición o reproducción.
- Usar únicamente fixtures sintéticos. No copiar cachés reales ni abrir una bóveda personal para verificar.
- El paquete instalable contiene solo `main.js`, `manifest.json` y `styles.css`.

## Enfoque de revisión

Estos cinco casos deben quedar cubiertos en las tareas indicadas, además de las reproducciones originales:

1. Cambiar de origen mientras terminan cargas, cachés, salidas o diálogos del anterior: no adoptar ni mezclar datos, ni iniciar efectos de una generación caducada. Tareas 1 y 2.
2. Reabrir después de una descarga parcial o de una vía alternativa de anotaciones: conservar el último snapshot completo y recuperar altas, cambios y bajas. Tarea 3.
3. Campos con etiquetas traducidas iguales: preservar identificadores distintos y producir coincidencias correctas desde la UI. Tarea 4.
4. Recuperar conexión, cerrar la vista o resolver renders fuera de orden: montar una sola vez y pintar únicamente la petición vigente. Tareas 5 y 6.
5. Sincronizar con un menú abierto y una selección eliminada: actualizar filas, contador, búsqueda y scroll sin destruir el flotante. Tarea 7.

## Orden y alcance de los cambios

| Tarea | Prioridad | Entregable |
| --- | --- | --- |
| 0 | Preparación solicitada | Git local, CI, normas y documentación de colaboración |
| 1 | Alta | Identidad canónica y caché vinculada al origen |
| 2 | Alta | Aislamiento de operaciones, salidas y vistas por generación |
| 3 | Alta | Carga y sincronización completas antes de promover versión |
| 4 | Media | Sugerencias de campos que filtran por identificador |
| 5 | Media | Recuperación de la vista después de un fallo inicial |
| 6 | Media | Render vigente pese a lecturas fuera de orden |
| 7 | Baja | Flotante actualizado y ayuda fiel a los contadores |
| 8 | Publicación | Validación manual y candidato de la siguiente versión |

Las tareas 1, 2 y 3 comparten contratos y se ejecutan en ese orden. Después se recomienda ejecución secuencial con un commit por tarea. La tarea 8 depende de todas las correcciones y de CI remoto. No hacen falta nuevas dependencias para las tareas propuestas.

## Tarea 0 Preparar la continuidad en GitHub

**Archivos:** modificar `package.json`, `.github/workflows/ci.yml`, `.gitignore`, `.gitattributes`, `README.md`, `AGENTS.md`, `docs/desarrollo.md`, `docs/especificaciones.md` y `docs/lista-release.md`. Crear `.editorconfig`, `CONTRIBUTING.md`, `SECURITY.md`, `docs/github.md`, `.github/CODEOWNERS`, `.github/pull_request_template.md`, `.github/ISSUE_TEMPLATE/bug_report.yml` y `feature_request.yml`. Conservar este diseño y un único plan activo.

**Interfaces:** `pnpm run smoke` ejecuta los cinco scripts existentes en orden y propaga el primer código de error. CI ofrece `compatibility (ubuntu-latest)`, `compatibility (windows-latest)`, `compatibility (macos-latest)` y `verify`. `attest` es una puerta adicional de tags públicos o privados habilitados expresamente.

- [x] Incorporar los archivos anteriores sin tocar `src/`, fixtures ni dependencias. Fijar acciones por SHA, separar permisos de atestación, comprobar el tag exacto y generar candidatos también en PR.
- [x] Validar los YAML y ejecutar `pnpm run check`, `pnpm run build`, `pnpm run smoke`, `pnpm run release:prepare` y `pnpm run release:verify -- dist/zotero-library-0.9.12`; todos deben terminar con código 0. Verificar además determinismo y hash de la nota dorada.
- [x] Conectar Git local con `https://github.com/KNDaniel/Zotero-Library.git` y conservar `origin/main` como padre. No usar `push --force` ni cambiar la visibilidad.
- [x] Revisar el índice Git: incluir fuente, pruebas, scripts, guías y licencias; excluir dependencias, bundle, candidatos, secretos y datos locales. Crear el commit local `chore: preparar desarrollo y verificación en GitHub` en `chore/github-readiness`.
- [ ] Al autorizar la subida, subir esa rama y abrir PR hacia `main`. Configurar comprobaciones requeridas y revisión según la disponibilidad del repositorio; comprobar CI remoto antes de integrar. Esta casilla no se cierra con pruebas locales.

## Tarea 1 Vincular cada caché a su origen

**Archivos:** crear `src/source/identity.ts` y `tests/sourceIdentity.test.ts`; modificar `src/index/cache.ts`, `src/main.ts`, `tests/cache.test.ts` y los productores de metadata de caché en `tests/scale.test.ts` y `scripts/smoke-sync.mjs` si los requieren.

**Interfaces:** exportar `sourceIdentity(settings: Pick<ZoteroLibrarySettings, "libraryPath">): string`. Usa la constante y el validador de `src/source/endpoint.ts` y devuelve `${ZOTERO_LOCAL_API_URL}${libraryPath}`. Añadir `sourceId: string` a `CacheMeta`, conservar `libraryPath` y subir `CACHE_SCHEMA` de 1 a 2. Rechazar metadata incompleta y esquemas anteriores en `unpackCache`.

- [x] Añadir pruebas: la biblioteca se normaliza bajo la URL local fija; bibliotecas diferentes generan IDs diferentes; las URL heredadas no cambian el destino. Una caché de esquema 1 o sin identidad devuelve `null`; la del origen actual conserva sus datos al descomprimir.
- [x] Ejecutar `pnpm exec vitest run tests/sourceIdentity.test.ts tests/cache.test.ts`: las regresiones deben fallar por ausencia de identidad o por aceptación de la caché ajena.
- [x] Implementar la identidad y el nuevo esquema. `saveCache` escribe la identidad capturada; `loadFromCache` solo adopta el snapshot si su identidad coincide con la conexión validada actual.
- [x] Repetir las pruebas focalizadas y `pnpm run check`: todo debe pasar. La caché antigua se descarta; no se migra atribuyéndole un servidor desconocido.
- [x] Commit: `fix: vincular la caché a la identidad de la biblioteca`.

## Tarea 2 Invalidar operaciones de una conexión anterior

**Archivos:** modificar `src/source/identity.ts`, `src/main.ts`, `src/settings/SettingTab.ts`, `src/ui/ZoteroLibraryView.ts`, `src/output/OutputService.ts` y los diálogos que retienen biblioteca (`CompareModal.ts`, `DataExplorerModal.ts`, `SearchPreviewModal.ts`, solo en lo necesario). Crear `tests/librarySession.test.ts` y un arnés mínimo `tests/pluginHarness.ts`; ampliar `tests/settings.test.ts` y `scripts/smoke-sync.mjs`.

**Interfaces:** exportar `LibraryOperationToken { sourceId: string; generation: number }`. El plugin expone `captureLibraryOperation(): LibraryOperationToken`, `isCurrentLibraryOperation(token: LibraryOperationToken): boolean`, `invalidateLibrary(): void` y `onLibraryInvalidated(listener: () => void): () => void`. Las vistas y salidas consumen ese contrato a través de `ViewHost` y `OutputHost`; actualiza sus dobles de prueba sin `@ts-ignore`.

- [x] Crear el arnés con API y adaptador en memoria, promesas diferidas y un stub mínimo de Obsidian. Añadir pruebas de dos bibliotecas bajo la misma API local, versión 7 y claves distintas: tras cambiar conexión, solo se muestran datos nuevos y nunca se devuelve `unchanged` por el índice antiguo. Añadir cambio de `libraryPath` y su representación normalizada.
- [x] Añadir casos de cambio A→B durante `fetchLibrary`, `loadFromCache`, `syncLibrary` y guardado de caché; terminar A después de B y comprobar índice, versión, fecha y caché final de B. Una finalización antigua no puede limpiar la promesa compartida de B. Verificar salida pausada en `createEngine`/bibliografía y cierre de diálogos: no mezclar fuente, ni empezar escrituras de nota, imágenes o portapapeles después de detectar invalidación.
- [x] Ejecutar `pnpm exec vitest run tests/librarySession.test.ts tests/settings.test.ts` y comprobar fallos por adopción/mezcla del origen anterior.
- [x] Capturar token y fuente antes del primer `await`; comprobar vigencia antes de adoptar datos y de iniciar efectos. Limitar la deduplicación de promesas a su generación y ordenar guardados. Cambiar ajustes invalida solo cuando la identidad efectiva de biblioteca cambia; escribir el mismo valor normalizado no descarta el índice. Conservar la identidad del snapshot en cola y esperar escrituras anteriores antes de guardar uno nuevo.
- [x] Notificar la invalidación a vistas y diálogos. Limpiar estado dependiente del origen y mostrar «La conexión cambió. Sincroniza para cargar la biblioteca.»; la descarga se inicia con la acción de sincronizar. Cancelar solo lo pendiente: una escritura ya enviada puede terminar y debe informarse si hubo efectos parciales. Liberar las suscripciones al cerrar.
- [x] Repetir pruebas focalizadas, `pnpm run check`, build y `pnpm exec node scripts/smoke-sync.mjs`: deben pasar, incluida la reproducción de dos bibliotecas sobre el bundle.
- [x] Commit: `fix: aislar las operaciones por generación de conexión`.

## Tarea 3 Promover solo descargas completas

**Archivos:** modificar `src/source/LocalApiSource.ts`, `src/source/ZoteroSource.ts`, `src/main.ts`, `src/index/cache.ts` y, si no conserva la procedencia, `src/index/LibraryIndex.ts`. Ampliar `tests/source.test.ts`, `tests/cache.test.ts`, `tests/librarySession.test.ts` y `scripts/smoke-sync.mjs`.

**Interfaces:** exportar `IncompleteLibraryError extends Error` desde `LocalApiSource.ts`, con `resource: string`. Las firmas de `fetchLibrary`, `fetchChanges` y `syncLibrary` se mantienen; una fuente incompleta rechaza la promesa. `annotationSource` se conserva en el recorrido RawLibrary→índice→RawLibrary→caché.

- [x] Añadir pruebas donde `/items` anuncia dos cambios y entrega uno, y la página `start=1` está vacía. Probar también truncamiento de colecciones, del filtro de anotaciones y de hijos. Los endpoints alternativos no soportados pueden conducir a la siguiente vía; el agotamiento con anotaciones pendientes debe fallar.
- [x] Añadir regresión sobre el plugin: índice inicial completo versión 7, servidor versión 8, incremental y alternativa completa incompletos. Comprobar `status === "failed"`, índice y caché en versión 7, fecha de éxito sin cambios; al responder después con datos completos, el reintento recupera ambos cambios y adopta versión 8. Un incremental incompleto con recarga completa válida puede terminar `full`.
- [x] Añadir escenarios con `annotationSource` igual a `itemType-filter`, `children`, `none` o ausente. Al subir la versión, exigir carga completa y reflejar alta, modificación y baja de anotaciones. La versión idéntica mantiene el contrato actual de `unchanged`.
- [x] Ejecutar `pnpm exec vitest run tests/source.test.ts tests/cache.test.ts tests/librarySession.test.ts`: verificar que fallan las expectativas de integridad sobre la implementación anterior.
- [x] Comprobar completitud de cada recurso antes de devolverlo; propagar el error sin convertir datos parciales en un éxito. En sincronización, mantener el snapshot anterior hasta tener el siguiente completo y de generación vigente. Usar recarga completa en las vías alternativas indicadas y conservar su procedencia.
- [x] Repetir pruebas focalizadas, `pnpm run check`, build y smoke de sincronización: ningún snapshot incompleto puede avanzar la versión ni guardarse como completo.
- [x] Commit: `fix: conservar la última biblioteca completa al sincronizar`.

## Tarea 4 Mantener el identificador en las sugerencias de campos

**Archivos:** modificar `src/ui/ItemsPanel.ts`, `src/ui/operators.ts` y, si necesita centralizar opciones, `src/filter/fields.ts`. Ampliar `tests/panels.test.ts` y `tests/panelImprovements.test.ts`.

**Interfaces:** las sugerencias tienen `{ id: string; label: string }`; `Condition.field` sigue siendo un identificador canónico. La etiqueta traducida es presentación. `fieldFromText(text: string): string` conserva los alias y la escritura manual existentes.

- [x] Añadir un ítem con `originalDate: "1901"`. Elegir «Fecha original» por el menú real y buscar `1901`: la condición debe guardar `originalDate` y aparecer una coincidencia. Repetir para «Tipo de elemento» y los tres campos `original*`.
- [x] Añadir dos campos con etiqueta «Número»: `issue` y `number`. Ambos deben seguir siendo seleccionables y aplicar el filtro correcto; distinguirlos visualmente como `Número (issue)` y `Número (number)`. Mantener consultas con identificadores y alias escritos a mano.
- [x] Ejecutar `pnpm exec vitest run tests/panels.test.ts tests/panelImprovements.test.ts` y verificar el fallo de coincidencias de la sugerencia traducida.
- [x] Conservar el ID en cada opción y guardarlo al elegirla, sin deduplicar por etiqueta. Mantener independiente el texto mostrado del campo que evalúa el filtro.
- [x] Repetir pruebas focalizadas y `pnpm run check`; commit: `fix: conservar campos canónicos al elegir sugerencias`.

## Tarea 5 Montar paneles al recuperar una carga fallida

**Archivos:** modificar `src/ui/ZoteroLibraryView.ts`; ampliar `scripts/smoke-sync.mjs` y las pruebas de vista en `tests/ui.test.ts` o `tests/viewContract.test.ts`, usando el arnés ya existente cuando sea suficiente.

**Interfaces:** conservar `health()`, `ready` y `syncLibrary()`. Sincronización con `full` o `incremental` y un índice válido lleva la vista a `ready`. Con paneles existentes conserva sus instancias; con paneles ausentes monta una vez.

- [x] Añadir un escenario al smoke: inicio sin caché y servidor caído; después recuperar servidor y pulsar el botón «Sincronizar con Zotero» de la misma vista. Comprobar `health() === "ready"`, exactamente tres paneles, ausencia del error inicial y estado «Sincronizado».
- [x] Añadir segundo clic, nueva sincronización y caso todavía offline: no duplicar paneles ni listeners; no anunciar éxito sin índice. Comprobar recuperación después de la invalidación de origen de la tarea 2.
- [x] Compilar y ejecutar `pnpm exec node scripts/smoke-sync.mjs`; el nuevo caso debe fallar antes de corregir la vista.
- [x] Montar cuando falten paneles, limpiar el mensaje previo y actualizar fase y origen de carga. Refrescar las instancias existentes en el recorrido normal; barrer solo flotantes de paneles desmontados.
- [x] Ejecutar `pnpm run check`, build y smoke de sincronización y vista; commit: `fix: recuperar la vista tras fallar la primera carga`.

## Tarea 6 Descartar renders que llegan tarde

**Archivos:** modificar `src/ui/ZoteroLibraryView.ts`; ampliar `tests/ui.test.ts` con el arnés DOM y promesas controladas. Mantener `src/ui/ResultsPanel.ts` salvo que una regresión demuestre que también necesita un cambio.

**Interfaces:** `renderResults(d: Derived): Promise<void>` sigue disponible. `makeRenderer` recibe también un snapshot `Readonly<ViewState>` y usa el índice capturado. Una revisión de render se asigna antes de esperar al motor; cerrar, invalidar o pedir resultados nuevos la invalida.

- [x] Pausar dos `createEngine()` mientras se seleccionan «Libro inicial» y después «Libro segundo». Resolver segundo y luego primero. Comprobar que la selección y tarjetas finales siguen siendo del segundo y que una salida usa esos mismos resultados.
- [x] Añadir cambio de modo/plantilla durante la espera, rechazo tardío de la petición vieja y cierre de la vista antes de resolver. No debe reaparecer DOM, mostrarse un error obsoleto ni repoblarse una caché de otra generación.
- [x] Ejecutar `pnpm exec vitest run tests/ui.test.ts tests/panels.test.ts` y verificar que falla el orden de tarjetas con la versión anterior.
- [x] Capturar estado, índice, generación y revisión antes del primer `await`; comprobar vigencia después de preparar renderer y antes de llamar a `ResultsPanel.update`. El token interno del panel sigue protegiendo su propia fase de dibujo. Usar el snapshot también dentro de los callbacks del renderer.
- [x] Repetir pruebas focalizadas, `pnpm run check`, build y smoke de vista; commit: `fix: impedir que un render antiguo sustituya resultados actuales`.

## Tarea 7 Mantener coherentes los flotantes y su ayuda

**Archivos:** modificar `src/ui/ItemsPanel.ts` y el texto de ayuda de `src/ui/TagsPanel.ts`; ampliar `tests/panels.test.ts` y `scripts/smoke-view.mjs`. Conservar `src/filter/selection.ts` y el significado de los contadores.

**Interfaces:** `ItemsPanel.update(d: Derived): void` actualiza contador y filas del menú abierto desde el mismo `Derived`. El `Floating` y el input de búsqueda conservan sus instancias durante sincronización normal.

- [x] Abrir «Seleccionados», escribir una búsqueda y sincronizar un índice donde se renombra un ítem y se elimina otro. Comprobar filas y contador nuevos, menú abierto e input conservado; verificar conservación de scroll cuando la altura resultante lo permita.
- [x] Añadir caso sin seleccionados y caso con título calculado por plantilla después de actualizar el formato de fila. Cambiar los datos del índice en el smoke; no simular sincronización devolviendo el mismo índice.
- [x] Comprobar modo O con etiquetas disjuntas de dos y tres anotaciones: el contador de la segunda es tres, la unión es cinco y su ayuda describe el total propio, sin prometer el de la unión.
- [x] Ejecutar `pnpm exec vitest run tests/panels.test.ts`; comprobar el fallo del menú obsoleto. Extraer su dibujo a un método reutilizable y actualizar solo el cuerpo, preservando búsqueda, apertura y scroll. Corregir la ayuda de etiquetas sin cambiar el cálculo.
- [x] Repetir pruebas focalizadas, `pnpm run check`, build y smoke de vista; commit: `fix: actualizar los seleccionados durante la sincronización`.

## Tarea 8 Validar y preparar la siguiente versión

**Archivos:** actualizar `docs/especificaciones.md`, `docs/guia-usuario.md`, `docs/desarrollo.md`, `docs/lista-release.md`, `CHANGELOG.md`, `package.json` y `manifest.json` solo conforme se cierren los cambios. Actualizar `THIRD-PARTY-NOTICES.md` si cambian los componentes distribuidos.

**Interfaces:** candidato `dist/zotero-library-<version>/`, tag exactamente igual a `<version>`, adjuntos individuales `main.js`, `manifest.json` y `styles.css`. El número siguiente se elige al cerrar el alcance; no reutilizar el 0.9.12 local como si fuera un artefacto ya publicado equivalente.

- [x] Ejecutar instalación congelada, `pnpm run check`, build determinista, `pnpm run smoke`, preparación y verificación del candidato sobre la misma fuente. Conservar salida dorada y contratos PNG/ciclo de vida. No fijar un nuevo número mínimo de pruebas: todas las regresiones añadidas deben existir y pasar.
- [ ] Instalar, actualizar y reinstalar el candidato en una bóveda sintética. Comprobar fallo y recuperación de conexión, cambio de biblioteca, búsqueda compleja, salidas, notas sin sobrescritura y los flotantes durante sincronización.
- [ ] Comprobar ancho reducido, condiciones largas, títulos largos, teclado y temas claro/oscuro. Conservar una matriz de lo realmente comprobado en la documentación vigente; no certificar macOS/Linux con una sesión Windows ni con mocks.
- [x] Reproducir por separado «Encontrar local» con un adjunto enlazado relativo a una carpeta base. Si se decide implementar soporte, escribir antes un diseño acotado y pruebas de contención canónica; de lo contrario, documentar la limitación en las notas de la versión.
- [x] Cerrar los defectos corregidos en las especificaciones y el plan, elegir versión, sincronizar metadatos y redactar el changelog de esa versión. Commit: `chore: preparar el candidato de estabilización`.
- [ ] Con autorización para publicar, comprobar CI remoto, acceso al código, revisión comunitaria y atestaciones disponibles. Publicar únicamente los artefactos verificados y comparar sus hashes. La existencia del candidato local no cierra esta puerta.

La preparación automatizada local de 0.9.13 y la comprobación de ajustes y conexión en Obsidian 1.15.1 para Windows están verificadas. Los recorridos completos con fixtures de la API fija permanecen como puerta de publicación en la matriz vigente. La revisión independiente añadió diez correcciones de integridad y concurrencia, todas con regresiones aprobadas; la suite vigente se recoge en la matriz de publicación. La reproducción separada de rutas relativas es sintética; no equivale a una comprobación del shell en Obsidian. La cobertura real, los detalles menores aplazados y las puertas pendientes se mantienen en [la lista de publicación](../../lista-release.md).

## Criterio de cierre

La preparación local puede cerrarse con el commit revisado de la tarea 0 y las verificaciones locales. La corrección de producto se cierra cuando las tareas 1 a 7 tienen regresiones aprobadas y CI remoto correcto. La publicación exige además la tarea 8; la validación visual y el caso de rutas relativas conservan su estado explícito hasta comprobarlos.

## Tarea 9 Usar exclusivamente la API local oficial de Zotero

Solicitud expresa del usuario: el punto de conexión del producto queda fijo en `http://localhost:23119/api/`, conforme a la [documentación oficial](https://www.zotero.org/support/dev/web_api/v3/local_api). El transporte nativo mantiene la lectura local y no sigue redirecciones. `users/0` y `groups/<id>` seleccionan recursos de esa misma API.

**Archivos:** `src/source/endpoint.ts`, `LocalApiSource.ts`, `identity.ts`, `diagnose.ts`, `src/nodeHttp.ts`, `src/main.ts`, `src/settings.ts`, `src/settings/SettingTab.ts`; regresiones en `tests/localEndpoint.test.ts` y adaptación de fixtures de sesión, diagnóstico, identidad y smoke; guías, especificaciones y changelog.

**Interfaces:** exportar `ZOTERO_LOCAL_API_URL = "http://localhost:23119/api/"`. `LocalApiOptions` deja de admitir `baseUrl` y `allowRemoteHost`; conserva inyección de `http`, biblioteca y comprobación de vigencia. `diagnoseConnection(transports, libraryPath)` prueba solo esa API. Ajustes antiguos de URL y confianza se descartan; no hay controles de URL ni servidor remoto. Se mantienen la separación por biblioteca, generaciones y cancelación.

- [x] Escribir y observar fallos de regresión: destino fijo con opciones antiguas, ajustes migrados, controles retirados, fábrica real e identidad canónica y diagnóstico sin rutas alternativas.
- [x] Implementar constante única y retirar configuración variable. Adaptar reproducciones de dos orígenes a dos bibliotecas de la misma API; los fixtures se inyectan por transporte, sin habilitar otra ruta del producto.
- [x] Ejecutar pruebas focalizadas, `pnpm run check`, build y los cinco smoke. Conservar byte a byte nota dorada y lockfile.
- [x] Comprobar únicamente metadatos de conexión con Zotero real y ajustes en Obsidian, sin volcar bibliografía o cachés reales a la bóveda sintética. Preparar y verificar el candidato actualizado; revisión independiente y commit local. No publicar ni integrar.

La reproducción de `localhost` con Zotero cerrado mostró además un `AggregateError` de Node sin mensaje. `src/nodeHttp.ts` conserva su código en el texto del error para que el diagnóstico identifique la conexión rechazada; la regresión usa un puerto local cerrado.

La revisión confirmó que `requestUrl` de escritorio sigue redirecciones automáticamente. La fábrica y el diagnóstico usan exclusivamente Node HTTP, que devuelve 3xx sin seguirlos; una regresión de fábrica y un servidor sintético con 302 protegen este límite. Los cinco smoke inyectan también ese transporte para no consultar Zotero real.

## Tarea 10 Corregir controles de ítems y plantillas

Solicitud expresa: ejecutar las tres mejoras de interfaz sin alterar filtros, selección ni el motor de plantillas.

**Archivos:** `ItemsPanel.ts`, `styles.css`, `SettingTab.ts`, `main.ts`, `ZoteroLibraryView.ts`; regresiones de paneles e integración y documentación vigente.

- [x] Añadir regresiones y observar fallos: sugerencias ordenadas por etiqueta española (incluidos campos personalizados y etiquetas homónimas); lista de seleccionados con desplazamiento independiente y conservación de búsqueda/foco/scroll; cambiar carpeta actualiza los ocho selectores generales y los de una vista ya abierta, conservando la selección de una plantilla personalizada.
- [x] Ordenar las sugerencias después de desambiguarlas. Hacer que solo el cuerpo de seleccionados se desplace, con buscador y acción fuera de él. Al guardar la carpeta, renovar las opciones de los selectores de ajustes sin reemplazar los campos de edición y notificar a las vistas abiertas para actualizar sus selectores sin recargar Zotero.
- [x] Ejecutar pruebas focalizadas, `pnpm run check`, build y cinco smoke. Verificar la geometría del flotante y los ajustes en un entorno sintético, sin usar datos bibliográficos personales. Actualizar especificaciones/changelog, revisar el cambio y preparar el candidato local 0.9.13. No publicar ni integrar.

La tarea 10 tiene sus regresiones cubiertas por la suite vigente. La revisión independiente encontró y se corrigieron dos regresiones del cambio de carpeta: includes de fila obsoletos y guardado del estado de una vista secundaria. Ambas fallaron antes de la corrección. Se conserva también el foco del campo de carpeta al renovar las opciones en sus controles existentes. La geometría del panel real con 200 filas pasó 24 casos en Chromium aislado; la interacción de ajustes y vistas pasó en jsdom. La repetición de esta interacción en Obsidian continúa pendiente y está indicada en la matriz vigente.

La configuración de plantillas y los controles se rigen ahora por [el plan de plantillas y paneles](2026-12-09-plantillas-y-paneles.md), que retira los formatos de fila personalizados y sustituye los selectores generales individuales por siete listas.
