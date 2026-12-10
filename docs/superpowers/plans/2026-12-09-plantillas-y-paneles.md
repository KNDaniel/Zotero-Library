# Plan de plantillas disponibles y controles

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans para ejecutar en esta sesión; una revisión independiente al terminar.

**Goal:** habilitar varias plantillas por función y corregir los controles solicitados.
**Architecture:** listas tipadas por función en ajustes, controles de adición/eliminación con nodos estables, opciones de panel filtradas por función y nombres cortos. El explorador reutiliza VirtualList con altura fija y un flotante contenido en el modal.
**Tech Stack:** TypeScript, Obsidian, esbuild, Vitest/jsdom, pnpm.
**Spec:** `docs/superpowers/specs/2026-12-09-plantillas-y-paneles-design.md`.

## Restricciones

Solo pnpm; conservar nota dorada y lockfile; API fija `http://localhost:23119/api/` sin redirecciones. No modificar alturas dinámicas de VirtualList ni caché de plantillas. Sin datos personales ni publicación.

## Foco de revisión

- Nombres de archivo iguales en carpetas distintas deben conservar rutas/identidades distintas.
- Listas vacías y opciones retiradas nunca deben reutilizar una plantilla personalizada oculta.
- Dos vistas abiertas deben recibir opciones nuevas sin sobrescribir el estado de filtros guardado.
- Buscar y desplazarse hasta el último ítem en bibliotecas de más de 200 entradas debe funcionar dentro del modal.
- Cierre de modales y reconstrucción de ajustes deben retirar flotantes y referencias a controles.

## Tarea 1 Controles y explorador

**Archivos:** `ItemsPanel.ts`, `ResultsPanel.ts`, `explorer.ts`, `floating.ts`, `styles.css`; `tests/panels.test.ts`, `tests/v090.test.ts`, nueva `tests/explorerPicker.test.ts`.
**Interfaces:** `FloatingOptions.container?: HTMLElement`; Explorador conserva `ExplorerSource` y usa `VirtualList` de 28 px. El botón de colecciones modifica únicamente el conjunto local de ramas expandidas.

- [x] Añadir y observar regresiones RED: plegar/desplegar todas, texto Limpiar, posición del selector de visualización; foco atrapado en modal, límite de anchura y acceso al último de 1000 ítems sin buscarlo.
- [x] Implementar controles, contenedor del flotante y lista virtual completa; mantener buscador fijo fuera del área de scroll.
- [x] Ejecutar focalizadas y `pnpm run check`; commit local.

## Tarea 2 Listas de plantillas y formatos incluidos

**Archivos:** `settings.ts`, nueva `template/choices.ts`, `settings/SettingTab.ts`, `ItemsPanel.ts`, `ResultsPanel.ts`, `ZoteroLibraryView.ts`, `template/rowFormats.ts`, `output/OutputService.ts`; pruebas settings/panels/viewIntegration/v070 y smoke-view.
**Interfaces:** `TemplateKind` con item/annotation/full/meta/annotations/bibliography/link; `templateLists: Record<TemplateKind,string[]>`. `ResultsHost.templateNames(kind: TemplateKind): string[]`; `resolveRowFormat(choice: string)` solo incluidos. Quitar ajustes individuales antiguos tras migrar. Los contextos/plantillas Nunjucks conservan contratos.

- [x] Añadir y observar RED de migración/deduplicación, listas explícitas vacías, siete listas en ajustes con rutas completas, selecciones persistentes y controles estables al cambiar carpeta; ninguna opción general de fila ni fila personalizada.
- [x] Implementar listas, controles con limpieza, nombres cortos en paneles y filtrado por función. Restablecer a incluida las elecciones retiradas; migrar formatos de fila incluidos y descartar personalizados.
- [x] Verificar defaults incluidos de render y salida, separación entre funciones, nombres iguales/rutas distintas y dos vistas. Adaptar pruebas de contratos anteriores y smoke a la solicitud vigente; focalizadas y suite completas; commit local.

## Tarea 3 Verificar y preparar

**Archivos:** guías, especificaciones, changelog y matriz de publicación; candidato local `dist/zotero-library-0.9.13`.

- [x] Verificar geometría con fixtures en Chromium aislado, foco/búsqueda y selección del último ítem; no certificar Obsidian real si no se comprueba.
- [x] Una revisión independiente de todo el cambio. Corregir hallazgos importantes con RED→GREEN y suite completa.
- [x] `pnpm run check`, build determinista, cinco smoke, prepare/verify, hashes de golden/lock y solo tres archivos instalables. Actualizar documentación vigente, commit y limpiar temporales propios. Sin integrar ni publicar.

La revisión independiente cerró cuatro defectos importantes con regresiones observadas RED→GREEN: elecciones retiradas que reaparecían al reabrir, rutas exactas sustituidas por alias o por archivos no habilitados, espacios iniciales perdidos y plegado con colecciones huérfanas. La suite final pasa 593 pruebas en 37 archivos. Las operaciones de plantilla actualizan elecciones persistidas sin sobrescribir filtros; los eventos de archivos actualizan listas y paneles.

El 10 de diciembre se repitieron cuatro casos en Chromium aislado con CSS de Obsidian, anchos 280/760 y temas claro/oscuro. Se verificaron ancho, puntos suspensivos, recorrido al último de 1000 ítems, cierre, foco, clic y escritura en el buscador y la posición del selector de visualización. Esta evidencia no certifica integración nativa en Obsidian.

Se aplaza un detalle menor de texto: la lista vacía de enlaces muestra «Solo la plantilla incluida», aunque conserva cinco formatos incluidos. La funcionalidad de estos cinco formatos está verificada y no queda bloqueada por ese mensaje.
