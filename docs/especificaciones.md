# Especificaciones de desarrollo

## Base y alcance

La fuente de continuación es **0.9.12 local con todos los cambios actuales**, incluidos los ajustes de interfaz confirmados el 9 de diciembre de 2026. `package.json` y `manifest.json` mantienen 0.9.12; no se ha creado ni publicado una versión nueva.

El producto es un plugin de escritorio para explorar ítems, colecciones, etiquetas y anotaciones de Zotero en Obsidian y generar salidas mediante plantillas Nunjucks. El código de `src/` y sus pruebas definen los contratos concretos; esta especificación consolida los requisitos vigentes.

## Comportamiento requerido

- Tres paneles coordinados: Ítems, Etiquetas y Resultados. En ancho reducido se usan pestañas.
- Ítems: filtros por colección, subcolecciones y campos; búsqueda simple y compleja; selección múltiple que puede conservar ítems fuera de la búsqueda.
- «Todos» añade los ítems que pasan el filtro, conserva la selección previa y excluye adjuntos sin contenedor. «Ninguno» vacía toda la selección.
- «Seleccionados» abre un menú flotante con búsqueda. Usa la plantilla de fila elegida, centra su título y limita su ancho al disparador/panel; los nombres largos terminan en puntos suspensivos.
- En ese menú, el doble clic retira un ítem; no hay botón individual «Quitar». Las filas muestran un resaltado sutil al pasar el puntero.
- Las etiquetas disponibles se muestran dentro del panel. «Etiquetas elegidas» abre únicamente los chips seleccionados; su título está centrado y su flotante toma el ancho del disparador.
- Los chips tienen fondo transparente, borde de color y texto con el color normal del tema. No muestran una X; un clic en el chip quita la etiqueta.
- Las etiquetas conservan su orden alfabético al seleccionarlas. El modo Y/O decide si las anotaciones cumplen todas o cualquiera de las etiquetas elegidas.
- Una sincronización no debe destruir los flotantes mientras sus paneles sigan montados. Su destrucción corresponde al desmontaje o reconstrucción de los paneles.
- La ayuda de búsqueda está en los botones «?». Contiene ejemplos de sintaxis como `@autor: Marx` y `|`, sin ejemplos pulsables ni ayuda duplicada en el campo.
- Los campos estándar de Zotero tienen etiquetas en español con mayúscula inicial, incluidos `originalDate`, `originalPlace` y `originalPublisher`. Los identificadores originales siguen disponibles para buscar; los campos personalizados conservan su nombre.
- Resultados: modos Ítems y Anotaciones; filtro, orden, dirección, agrupación y carga de anotaciones por lotes. El selector visual recuerda una plantilla por modo y es independiente de las plantillas de salida.
- El contador de Resultados queda al extremo derecho. La distribución debe reservar espacio a la lista cuando crecen las condiciones de búsqueda.
- Los adjuntos sin contenedor muestran «Sin archivo» junto a «Adjunto» cuando se confirma que el archivo local falta. No inferir ausencia solo por no poder comprobarlo.
- «Encontrar local» valida la existencia y admite enlaces `file://`. Las rutas de adjuntos enlazados relativas a una carpeta base de Zotero siguen siendo una limitación pendiente.
- Salidas: copiar, insertar en la nota activa o crear nota; metadata, anotaciones, bibliografía y enlace Markdown. Conservar el orden y los filtros visibles y evitar sobrescrituras de notas nuevas.

## Arquitectura y contratos

Flujo: API de Zotero → modelo normalizado → índice/caché → filtros y selección → paneles → plantillas → salidas.

- `src/source/`: API y sincronización; `src/model/`, `src/index/`: datos, índice y caché.
- `src/filter/`: consulta, selección, orden y agrupación.
- `src/template/`: contextos, plantillas incluidas y Nunjucks.
- `src/ui/`: vista, paneles, listas y componentes flotantes.
- `src/output/`: generación de Markdown, nombres de nota e imágenes.
- `src/settings.ts` y `src/settings/SettingTab.ts`: ajustes persistidos y su interfaz.
- Conservar los contratos de ciclo de vida, nota dorada y concurrencia PNG recogidos en [AGENTS.md](../AGENTS.md) y [CONSTRAINTS.md](../CONSTRAINTS.md).

## Datos y límites de confianza

La API es de lectura y usa loopback por defecto. Otro host requiere habilitación explícita y HTTPS. Nunjucks se ejecuta sin sandbox y con autoescape desactivado: usar plantillas de confianza.

La caché opcional contiene datos bibliográficos y vive en la carpeta del plugin. La lectura de adjuntos e imágenes fuera del vault debe validar las rutas canónicas; la copia de PNG al vault es opcional. El portapapeles solo se escribe a petición del usuario. Los registros deben revisarse antes de compartirlos.

Las pruebas usan fixtures sintéticos de `tests/`. No trasladar bibliotecas privadas, cachés, registros ni configuraciones personales a esta carpeta o a bóvedas sintéticas.

## Pendientes de continuación

El [plan de estabilización](superpowers/plans/2026-12-09-estabilizacion.md) define las correcciones propuestas. Los siguientes defectos de la fuente actual tienen reproducciones sintéticas y permanecen pendientes de implementación:

1. La caché y el índice no distinguen completamente el servidor de origen; una versión idéntica puede conservar datos de otro servidor.
2. La sincronización incremental descarta el indicador de truncamiento y puede guardar una versión nueva sin todos sus cambios.
3. Elegir determinadas etiquetas traducidas de campos pierde su identificador canónico y deja el filtro sin coincidencias.
4. Una sincronización después de un fallo inicial puede anunciar éxito sin montar los paneles ausentes.
5. Una preparación antigua del motor de plantillas puede terminar tarde y sustituir los resultados de una selección más reciente.
6. El menú de seleccionados abierto puede conservar filas anteriores a la sincronización. La ayuda de contadores en modo O también debe ajustarse a su significado actual.

La preparación de desarrollo añade el comando agregado de smoke y su ejecución en el archivo de CI; la ejecución remota se comprobará después de subir la rama.

Continúan abiertas la comprobación visual en Obsidian con condiciones largas, flotantes y temas claro/oscuro, y la reproducción de «Encontrar local» con rutas relativas a la carpeta base de adjuntos enlazados. Antes de publicar se debe elegir la siguiente versión, instalar el candidato en una bóveda sintética y completar [la lista de publicación](lista-release.md). Los mocks no sustituyen la revisión visual ni certifican el estado de GitHub o la revisión comunitaria.

## Verificación de esta copia

Los controles automatizados se pueden ejecutar en esta carpeta con los comandos de [desarrollo](desarrollo.md). Dependencias y compilados quedan excluidos de Git y se regeneran desde el lockfile y `src/`.

Verificación local del 9 de diciembre de 2026, en Windows con Node.js 26.13.1 y pnpm 12.18.0:

| Control | Resultado |
| --- | --- |
| Instalación con lockfile congelado | Correcta, sin actualizar dependencias ni lockfile |
| TypeScript y Vitest, mediante `pnpm run check` | Correctos: 477 pruebas en 31 archivos |
| Compilación de producción | Correcta |
| Smoke de bundle, vista, sincronización, salida y escala | Los cinco correctos |
| Preparación y verificación del candidato local | Correctas; tres archivos instalables, versión 0.9.12 |

Estos resultados corresponden a esta copia y sustituyen cifras anteriores; no constituyen un historial de auditorías. La validación visual en Obsidian y el caso pendiente de «Encontrar local» permanecen abiertos.
