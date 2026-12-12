# Zotero Library — instrucciones de desarrollo

Plugin de escritorio de Obsidian (`zotero-library`), escrito en TypeScript y empaquetado con esbuild. Responde en español.

## Fuente de verdad

- Base de continuación: `main` de [KNDaniel/Zotero-Library](https://github.com/KNDaniel/Zotero-Library). La [lista de publicación](docs/lista-release.md) indica la versión disponible en GitHub y en el directorio de Obsidian.
- Comportamiento y contratos: [docs/especificaciones.md](docs/especificaciones.md).
- Código y tipos: `src/`; ajustes: `src/settings.ts` y `src/settings/SettingTab.ts`.
- Contexto de plantillas: `src/template/context.ts`; plantillas incluidas: `src/template/defaults.ts`.
- Comandos y dependencias: `package.json`, `pnpm-lock.yaml` y `pnpm-workspace.yaml`.
- Guías: [usuario](docs/guia-usuario.md), [desarrollo](docs/desarrollo.md), [publicación](docs/lista-release.md).
- Restricciones de calidad: [CONSTRAINTS.md](CONSTRAINTS.md). No uses informes antiguos como estado vigente.
- Estabilización: [plan de estabilización](docs/superpowers/plans/2026-12-09-estabilizacion.md) y su diseño enlazado. Un paso pendiente del plan no describe comportamiento implementado.
- Colaboración y GitHub: [CONTRIBUTING.md](CONTRIBUTING.md) y [continuidad del repositorio](docs/github.md).

## Reglas de trabajo

- Usa siempre pnpm para instalar, actualizar, quitar y ejecutar paquetes o scripts. No uses npm ni npx ni generes `package-lock.json`.
- Antes de implementar cambios de producto, resume el cambio previsto y pide confirmación si la tarea no lo autoriza expresamente o quedan decisiones de producto pendientes. La documentación, pruebas y verificación solicitadas pueden ejecutarse directamente.
- Ejecuta `pnpm run check`; para empaquetar, compila y ejecuta `pnpm run smoke`, que reúne los cinco smoke de la guía de desarrollo.
- La conexión usa exclusivamente `http://localhost:23119/api/`. Usa Node HTTP sin seguir redirecciones. No agregues configuración de servidor o puerto; `users/0` y `groups/<id>` son recursos de esa misma API.
- No edites `main.js` manualmente: se genera desde `src/`.
- No declares métodos del ciclo de vida/API de Obsidian (`open`, `close`, `load`, `unload`, `register*`) en clases de vista. `tests/viewContract.test.ts` protege este contrato.
- La nota dorada `tests/fixtures/golden-note.md` debe coincidir byte por byte.
- Nunjucks usa `autoescape: false` y no tiene sandbox; las plantillas deben ser de confianza.
- No refactorices componentes Markdown por tarjeta, caché de plantillas ni alturas dinámicas de `VirtualList` sin medición o reproducción.
- Concurrencia de comprobación PNG limitada a 8; conserva el orden de resultados y propaga errores.
- No copies cachés reales a bóvedas sintéticas. Las pruebas automatizadas utilizan sus propios fixtures.
- La entrega instalable contiene solo `main.js`, `manifest.json` y `styles.css`; las versiones de `package.json` y `manifest.json` deben coincidir.
- Mantén la documentación como descripción vigente, sin acumular informes, transcripciones o copias de versiones.

## Herramientas y skills

Esta carpeta es autónoma y no depende de skills locales copiadas. Usa solo las skills globales o de plugins que estén disponibles y sean pertinentes; lee sus instrucciones antes de aplicarlas. No supongas que una skill instala herramientas o autoriza cambios de producto. Para Obsidian, usa las skills de su plugin cuando estén disponibles.
