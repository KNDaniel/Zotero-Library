# Desarrollo

## Inicio reproducible

Abre esta carpeta como raíz de trabajo. Requiere Node.js `26.13.1` (`.nvmrc`) y pnpm `12.18.0` (`packageManager`). No hacen falta las carpetas antiguas, un historial Git ni skills copiadas.

```powershell
pnpm install --frozen-lockfile
pnpm run check
pnpm run build
pnpm run smoke
```

`check` ejecuta TypeScript y Vitest. `build` genera `main.js`; no lo edites a mano. El lockfile fija las dependencias y `pnpm-workspace.yaml` autoriza la compilación de esbuild.

CI usa `pnpm/setup` fijado por SHA para descargar el ejecutable nativo de pnpm sin npm. Lee la versión del gestor de `package.json` y la de Node de `.nvmrc`; la instalación de dependencias se realiza después con el comando explícito de lockfile congelado.

## Verificación del bundle y paquete

Ejecuta los cinco smoke después de compilar. Usan adaptadores simulados y fixtures incluidos, sin Obsidian ni Zotero abiertos:

`pnpm run smoke` ejecuta en orden los cinco comandos siguientes y se detiene en el primero que falle. CI los ejecuta, junto a tipos, suite y build, en Windows, macOS y Linux. No se añaden dependencias para este comando.

```powershell
pnpm exec node scripts/smoke-bundle.mjs
pnpm exec node scripts/smoke-view.mjs
pnpm exec node scripts/smoke-sync.mjs
pnpm exec node scripts/smoke-output.mjs
pnpm exec node scripts/smoke-scale.mjs
pnpm run release:prepare
$pluginVersion = pnpm exec node -p 'require("./package.json").version'
pnpm run release:verify -- "dist/zotero-library-$pluginVersion"
```

Cada proceso debe terminar correctamente. Algunos smoke provocan fallos de caché simulados como parte de la prueba; revisa el resultado final y el código de salida.

El candidato contiene exclusivamente `main.js`, `manifest.json` y `styles.css`. El verificador también requiere README, CHANGELOG, avisos de terceros y LICENSE no vacíos en la raíz. No publica nada ni valida por sí mismo una instalación real o el estado de CI.

## Estructura y contratos

Consulta [las especificaciones](especificaciones.md) para el comportamiento vigente y los pendientes; [AGENTS.md](../AGENTS.md) y [CONSTRAINTS.md](../CONSTRAINTS.md) para las reglas de implementación.

- `src/`: fuente TypeScript; la lógica de dominio debe poder probarse sin clases reales de Obsidian.
- `tests/`: pruebas, adaptadores y fixtures. Mantén `golden-note.md` byte por byte.
- `scripts/`: smoke, servidores sintéticos, benchmark y empaquetado.
- `docs/`: especificaciones y guías vigentes.
- `.github/workflows/ci.yml`: tipos, suite, build y smoke en tres sistemas, build determinista, candidato en PR y tags y atestaciones cuando estén habilitadas. Las acciones se fijan por SHA y los permisos de atestación pertenecen a un job separado.
- `screenshots/`: recurso utilizado por el README; ilustra la interfaz y no certifica cada detalle visual actual.

No declares métodos de ciclo de vida de Obsidian en clases de vista. Pasa la vista como `Component` al renderizador Markdown. Los flotantes cuelgan de `document.body`: conserva los asociados a paneles aún montados durante una sincronización y límpialos al reconstruir o desmontar esos paneles.

Las plantillas se enumeran desde el árbol de la carpeta configurada. Nunjucks no tiene sandbox; las plantillas deben ser de confianza. Las rutas externas e imágenes se validan contra su raíz canónica y se vuelven a comprobar antes de escribir. La comprobación de PNG tiene concurrencia máxima 8.

## Validación manual aislada

Las bóvedas anteriores no se incluyen ni son necesarias para las pruebas automatizadas. Para revisar la interfaz crea una bóveda de prueba separada y copia únicamente los tres archivos instalables al directorio `.obsidian/plugins/zotero-library/`.

Los servidores sintéticos disponibles son:

- `pnpm exec node scripts/mock-local-api.mjs`: fixture funcional local.
- `pnpm exec node scripts/mock-security-api.mjs`: fixture de seguridad local.
- `pnpm exec node scripts/mock-scale-api.mjs`: fixture de escala local.

Los tres servidores sintéticos usan el mismo puerto oficial `23119`: cierra Zotero y ejecuta solo uno a la vez para una validación visual con fixtures. Si el puerto está ocupado, no lo cambies ni alteres el destino del plugin; detén el ensayo. Configura en la bóveda sintética la biblioteca `users/0`, carpeta de datos ficticia y caché en disco desactivada. Nunca copies una caché bibliográfica real a esa bóveda. Las pruebas automatizadas inyectan su transporte HTTP y no necesitan reservar ese puerto ni cerrar Zotero.

Para comprobar solo la conexión con Zotero real puede consultarse la raíz `/api/` o usar «Probar conexión» sin abrir la biblioteca ni generar una caché en una bóveda sintética.

El manifiesto requiere Obsidian 1.15.0 o posterior y declara uso exclusivo de escritorio. La verificación de Node en Windows y los mocks no prueban la integración visual en otros sistemas. Sigue [la lista de publicación](lista-release.md) antes de distribuir otra versión.

## Control de versiones y colaboración

Esta entrega contiene una sola copia del código actual y sus documentos. `node_modules/`, `.pnpm-store/`, `main.js` y `dist/` se crean al instalar o compilar y no forman parte de la entrega limpia.

Git local continúa desde el commit inicial de `KNDaniel/Zotero-Library`; la rama `chore/github-readiness` prepara la incorporación de esta fuente sin reemplazar ese historial. Los archivos generados siguen excluidos de Git. Consulta [la guía de GitHub](github.md) y [CONTRIBUTING.md](../CONTRIBUTING.md) para subir la rama, revisar el PR y continuar cada corrección.

La estabilización continúa en `fix/stabilization`, basada en `chore/github-readiness`; el candidato local es 0.9.13. Ambas ramas conservan el padre inicial y siguen pendientes de subida y CI remoto.

El [plan activo](superpowers/plans/2026-12-09-estabilizacion.md) distingue preparación, correcciones pendientes y publicación. Mantén sus casillas acordes con las verificaciones y actualiza las especificaciones solo cuando el comportamiento esté implementado. No acumules informes de sesiones como documentación permanente.

En la revisión de Obsidian aplica las [guías oficiales de plugins](https://docs.obsidian.md/plugins/releasing/guidelines): APIs públicas de `this.app`, recursos vinculados al ciclo de vida, DOM seguro, estilos compatibles con temas y operaciones de vault adecuadas. La preparación del repositorio no certifica por sí sola la conformidad completa del plugin.

## Regresiones de estabilización

`tests/librarySession.test.ts` ejercita el plugin y la fuente reales con transporte y vault en memoria. `tests/viewIntegration.test.ts` monta la vista y los paneles reales con el límite de Obsidian simulado y promesas controladas. Las pruebas de paneles comprueban selección de campos por ID, cambios de índice y menús abiertos. Los smoke de sincronización y vista repiten recuperaciones y cambios de datos sobre `main.js` compilado.

Ninguno de esos adaptadores certifica la apariencia o el ciclo de vida de una instalación real. La matriz vigente se conserva en [la lista de publicación](lista-release.md).

El transporte de producción es Node HTTP y no sigue redirecciones. Los smoke sustituyen explícitamente ese módulo mediante `makeHttpTransport`; incluso con Zotero abierto, no envían peticiones reales al puerto 23119.
