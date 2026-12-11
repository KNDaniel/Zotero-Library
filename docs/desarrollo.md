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

`pnpm run smoke` ejecuta en orden los cinco comandos siguientes y se detiene en el primero que falle. CI los ejecuta, junto a tipos, suite y build, en Windows. No se añaden dependencias para este comando.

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
- `.github/workflows/ci.yml`: tipos, suite, build y smoke en Windows, build determinista, candidato en PR y tags y atestaciones cuando estén habilitadas. Las acciones se fijan por SHA y los permisos de atestación pertenecen a un job separado.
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

## Medición de las tarjetas de Resultados

El instrumento abre la vista real del plugin en Obsidian con índice y plantillas sintéticos en memoria. Usa Nunjucks, el renderer Markdown de Obsidian y el CSS del plugin. La carga medida empieza al seleccionar el ítem en una vista con el índice listo.

Para repetirlo en Windows, desde la raíz del proyecto:

```powershell
pnpm exec node scripts/bench-results/prepare.mjs tarjetas
$perfilPrueba = (Resolve-Path dist/bench-tarjetas/profile).Path
Start-Process -FilePath 'C:/Obsidian/Obsidian.exe' -WindowStyle Normal -ArgumentList ('--enable-precise-memory-info --js-flags=--expose-gc --disable-features=CalculateNativeWinOcclusion --user-data-dir="' + $perfilPrueba + '"')
```

Ajusta la ruta del ejecutable a tu instalación. La preparación exige un nombre de ensayo nuevo. En la ventana recién creada, habilita el plugin sintético si Obsidian pide confiar en esa bóveda. Mantenla visible hasta que `dist/bench-tarjetas/vault/benchmark.json` indique `complete: true`. Para comparar ramas, ejecuta el mismo instrumento sobre cada revisión. Cada tamaño tiene tres repeticiones con la plantilla incluida y tres con una personalizada que incluye un PNG local embebido. El fixture comprueba la decodificación del PNG.

Resultados en Obsidian 1.15.1 para Windows, con seis observaciones por celda y versión. Cada par es la mediana en milisegundos de la base `1530bf7` y del candidato. La medida visible abarca desde la acción hasta el cuadro posterior a detectar contenido actualizado. Es una aproximación por cuadros de animación.

| Anotaciones | Primera tarjeta | Primeras 30 completas | Aplicar etiqueta | Quitar etiqueta | Buscar y resaltar texto | Primera tarjeta de la página siguiente al desplazar |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 30 | 163 → 51 | 164 → 97 | 116 → 44 | 118 → 50 | 128 → 50 | Una página |
| 300 | 129 → 52 | 129 → 73 | 109 → 46 | 115 → 50 | 151 → 65 | 52 → 37 |
| 1000 | 135 → 54 | 135 → 115 | 123 → 48 | 122 → 50 | 160 → 88 | 81 → 37 |

Con 1000 anotaciones, la mediana de derivación inicial fue 1,7 → 1,3 ms. El tiempo acumulado de plantillas fue 3,8 → 4,7 ms. El JSON también registra la suma de duraciones de las llamadas asíncronas de Markdown, que se solapan. La comparación visible incluye el cambio de espera de 80 a 16 ms al agrupar actualizaciones próximas.

En los 18 recorridos del candidato la primera tarjeta conservó su nodo al filtrar y al cambiar el estilo de salida. El cambio de estilo produjo cero llamadas adicionales de Markdown. Al invertir el orden de 500 coincidencias dentro de la biblioteca de 1000, el ancla quedó a 0,1 px de su posición inicial. Se montaron 80 tarjetas alrededor de ella y «Mostrar anteriores» añadió 30.

En los ciclos 4, 8 y 12 de aplicar y quitar filtros quedaron 392 elementos en el cuerpo de Resultados y 120 contenidos en caché. La memoria JavaScript de la ventana tras recolección fue 27,49, 27,51 y 27,51 MB, respectivamente. Esta muestra cubre filtros repetidos sobre páginas ya visitadas.

### Edición de plantillas y desplazamiento continuo

Para repetir este recorrido en una bóveda nueva, ejecuta los siguientes comandos y mantén visible la ventana hasta que `dist/bench-ediciones/vault/benchmark.json` indique `complete: true`.

```powershell
pnpm exec node scripts/bench-results/prepare.mjs ediciones maintenance
$perfilPrueba = (Resolve-Path dist/bench-ediciones/profile).Path
Start-Process -FilePath 'C:/Obsidian/Obsidian.exe' -WindowStyle Normal -ArgumentList ('--enable-precise-memory-info --js-flags=--expose-gc --disable-features=CalculateNativeWinOcclusion --disable-background-timer-throttling --disable-renderer-backgrounding --user-data-dir="' + $perfilPrueba + '"')
```

En Obsidian 1.15.1 para Windows, el ensayo abrió un ítem sintético con 1000 anotaciones. La carpeta tenía dos archivos. Solo `Ficha.md` estaba habilitada y mostraba el `index`, el texto y una imagen PNG por tarjeta. La plantilla no incluía ni importaba `Ajena.md`. Se modificó cada archivo tres veces con la primera página de 30 tarjetas visible. El observador de archivos, el motor y el renderer fueron los del plugin.

| Archivo editado | Llamadas a `vault.cachedRead` por edición | Vaciados de caché | Entradas descartadas | Tarjetas dibujadas con Markdown | Página completa, mediana (mín.–máx.) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `Ficha.md` | 2 | 1 | 30 | 30 | 117,8 ms (99,9–166,3) |
| `Ajena.md` | 2 | 1 | 30 | 30 | 116,8 ms (116,8–132,4) |

Cada edición leyó una vez cada plantilla mediante la API de caché de Obsidian. La tabla cuenta llamadas a esa API. El tiempo empieza antes de `vault.modify` y termina en el cuadro posterior a detectar que Resultados terminó de actualizar la página. Los seis cambios produjeron una actualización cada uno.

En la misma sesión, el instrumento llevó el scroll al final de cada página para activar la siguiente mediante el observador de intersección. En cuatro puntos esperó la decodificación de las imágenes y forzó dos recolecciones. Contó los elementos descendientes del cuerpo de Resultados y comprobó el `index` de cada tarjeta montada.

| Tarjetas montadas | Elementos del DOM | Contenidos en caché | Heap JavaScript de la ventana tras GC, MB |
| ---: | ---: | ---: | ---: |
| 30 | 362 | 30 | 25,82 |
| 300 | 3602 | 300 | 26,11 |
| 600 | 7202 | 600 | 26,47 |
| 1000 | 12 000 | 800 | 26,74 |

Conviene priorizar una firma de tarjeta que conserve el contenido al editar plantillas ajenas. Debe seguir invalidando por cambios en la plantilla activa o sus dependencias de Nunjucks (`include`, `import`, herencia y nombres dinámicos), y conservar la posición `index` cuando cambien los resultados. Este ensayo permite comparar la siguiente implementación con las 30 llamadas evitables actuales.

Se mantiene la paginación del candidato. Al llegar a 1000 tarjetas, el DOM creció hasta 12 000 elementos y el heap aumentó 0,92 MB. La cifra de memoria cubre solo JavaScript de la ventana. Para decidir una virtualización de alturas variables conviene contrastar el coste de diseño y pintado con tarjetas de tamaños reales y desplazamiento manual en equipos de referencia.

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
