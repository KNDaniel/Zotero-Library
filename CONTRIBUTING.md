# Contribuir a Zotero Library

El desarrollo parte de `main` en [KNDaniel/Zotero-Library](https://github.com/KNDaniel/Zotero-Library). Lee [AGENTS.md](AGENTS.md), [las restricciones](CONSTRAINTS.md) y [las especificaciones](docs/especificaciones.md) antes de modificar el plugin. El [plan de estabilización](docs/superpowers/plans/2026-12-09-estabilizacion.md) identifica las correcciones pendientes y sus pruebas de aceptación.

## Preparar el entorno

Usa Node.js 26.13.1 y pnpm 12.18.0. Instala con `pnpm install --frozen-lockfile`. No uses npm ni npx; conserva el lockfile de pnpm. No hace falta abrir Obsidian para ejecutar las pruebas automatizadas.

## Proponer un cambio

1. Crea una rama breve desde `main`, por ejemplo `fix/cache-origin` o `docs/development`.
2. Describe el problema y el comportamiento esperado. Las decisiones nuevas de producto se acuerdan antes de implementarlas.
3. Para un fallo, añade una regresión que falle antes de corregirlo; usa fixtures sintéticos y promesas controladas cuando haya concurrencia.
4. Mantén el cambio centrado en un problema revisable y actualiza la documentación vigente. Evita refactorizaciones y cambios de dependencias ajenos a la tarea.
5. Ejecuta `pnpm run check`, `pnpm run build` y `pnpm run smoke`. Para un candidato, ejecuta también la preparación y verificación de paquete de la [guía de desarrollo](docs/desarrollo.md).
6. Abre un PR con el problema, el comportamiento resultante, las verificaciones y los límites pendientes. Espera la revisión y CI antes de integrar.

Usa commits descriptivos, por ejemplo `fix: descartar la caché de otro servidor`. Cada commit debe poder revisarse sin recurrir a una transcripción de chat.

## Contratos del plugin

- Conserva `strict` en TypeScript y `tests/fixtures/golden-note.md` byte por byte.
- Conserva los espacios finales que forman parte del Markdown en las plantillas y fixtures; `.editorconfig` y `.gitattributes` los exceptúan expresamente.
- Respeta el ciclo de vida de las vistas y libera recursos al desmontarlas.
- Mantén las rutas dentro de sus raíces permitidas y el límite de ocho comprobaciones PNG concurrentes.
- Nunjucks no tiene sandbox. No uses plantillas de procedencia desconocida en pruebas o ejemplos.
- No incluyas bóvedas, cachés, registros, credenciales ni datos bibliográficos privados. Los mocks nunca deben consultar la biblioteca real.
- Las pruebas DOM no certifican el aspecto visual ni la integración real de Obsidian. Usa una bóveda sintética para esa revisión.

## Publicación

La carga de fuentes a GitHub y la publicación de una versión son operaciones distintas. Los builds se generan desde `src/`; no edites ni incluyas `main.js` en commits. El release instalable lleva `main.js`, `manifest.json` y `styles.css` como adjuntos. El tag debe coincidir con la versión estable `x.y.z` del paquete y del manifiesto, sin `v`.

Completa [la lista de publicación](docs/lista-release.md). El workflow produce candidatos de revisión y no crea releases automáticamente.
