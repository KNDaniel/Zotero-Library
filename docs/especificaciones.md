# Especificaciones de desarrollo

## Base y alcance

Esta copia corresponde a la versión **0.9.16**, con ocho correcciones de interfaz sobre 0.9.15. Los cambios abarcan marcas, guardado al cerrar, grupos, foco, tamaño de listas, teclado, búsqueda sin tildes y paneles estrechos. [Notas de 0.9.16](../CHANGELOG.md#cambios-de-0916).

El producto es un plugin de escritorio para explorar ítems, colecciones, etiquetas y anotaciones de Zotero en Obsidian y generar salidas mediante plantillas Nunjucks. El código de `src/` y sus pruebas definen los contratos concretos; esta especificación consolida los requisitos vigentes.

## Comportamiento requerido

- Tres paneles coordinados: Ítems, Etiquetas y Resultados. En ancho reducido se usan pestañas.
- Ítems: filtros por colección, subcolecciones y campos; búsqueda simple y compleja; selección múltiple que puede conservar ítems fuera de la búsqueda.
- «Todos» añade los ítems que pasan el filtro, conserva la selección previa y excluye adjuntos sin contenedor. «Ninguno» vacía toda la selección.
- «Seleccionados» abre un menú flotante con el buscador fijo arriba y «Limpiar» fijo abajo; solo se desplaza la lista de ítems. Usa la plantilla de fila elegida, centra su título y limita su ancho al disparador/panel; los nombres largos terminan en puntos suspensivos.
- En ese menú, el doble clic o el botón individual «Quitar» retiran un ítem. El botón acepta teclado y mantiene el foco en la siguiente fila o en el buscador. La búsqueda ignora mayúsculas y tildes. Las filas muestran un resaltado sutil al pasar el puntero.
- Las etiquetas disponibles se muestran dentro del panel. «Etiquetas elegidas» abre únicamente los chips seleccionados; su título está centrado y su flotante toma el ancho del disparador.
- Los chips tienen fondo transparente, borde de color y texto con el color normal del tema. No muestran una X; un clic en el chip quita la etiqueta.
- Las etiquetas conservan su orden alfabético al seleccionarlas. El modo Y/O decide si las anotaciones cumplen todas o cualquiera de las etiquetas elegidas.
- Una sincronización no debe destruir los flotantes mientras sus paneles sigan montados. Su destrucción corresponde al desmontaje o reconstrucción de los paneles.
- Escape cierra el flotante que contiene el foco y lo devuelve a su disparador. El selector del Explorador permite recorrer con flechas, Inicio/Fin y elegir con Enter, conservando visible la opción activa.
- Las listas conservan el foco por identidad al actualizarse y redibujan su ventana al cambiar el tamaño del contenedor; sus observadores se liberan al desmontarlas. Las condiciones avanzadas reorganizan sus campos en paneles estrechos y la barra superior permite varias líneas.
- El cierre de una vista completa su guardado pendiente. Todas las copias visibles de una tarjeta reflejan la misma marca y el mismo alcance de salida.
- La ayuda de búsqueda está en los botones «?». Contiene ejemplos de sintaxis como `@autor: Marx` y `|`, sin ejemplos pulsables ni ayuda duplicada en el campo.
- El plugin usa español cuando Obsidian está configurado en español e inglés para los demás idiomas. Al recargar el plugin, los comandos, los ajustes, la interfaz y las plantillas incluidas toman ese idioma. Los campos estándar de Zotero tienen etiquetas localizadas. La búsqueda reconoce ambas traducciones y los identificadores originales. Los campos personalizados conservan su nombre.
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

La API es de lectura y usa exclusivamente `http://localhost:23119/api/`, conforme a la [documentación de Zotero](https://www.zotero.org/support/dev/web_api/v3/local_api). No hay ajuste de servidor, puerto ni permiso remoto. Se usa HTTP nativo de Node sin seguir redirecciones; los 3xx no autorizan peticiones a otra ruta o servidor. La biblioteca personal y los grupos son recursos dentro de ese mismo punto de conexión. Nunjucks se ejecuta sin sandbox y con autoescape desactivado: usar plantillas de confianza.

La caché opcional contiene datos bibliográficos y vive en la carpeta del plugin. Una copia válida permite abrir y consultar la última biblioteca sincronizada con Zotero cerrado. La primera carga y las actualizaciones necesitan la API local. Si la sincronización en segundo plano falla al abrir una copia, la vista conserva los datos guardados. La lectura de adjuntos e imágenes fuera del vault debe validar las rutas canónicas; la copia de PNG al vault es opcional. El portapapeles solo se escribe a petición del usuario. Los registros deben revisarse antes de compartirlos.

Las pruebas usan fixtures sintéticos de `tests/`. No trasladar bibliotecas privadas, cachés, registros ni configuraciones personales a esta carpeta o a bóvedas sintéticas.

## Contratos de estabilización implementados

- La identidad es la URL local fija más la ruta de biblioteca normalizada. La caché de esquema 2 exige esa identidad y datos completos; no se reasignan cachés antiguas de otro origen.
- Cambiar de biblioteca invalida la generación. Cargas, sincronizaciones, cachés, diálogos y salidas capturan fuente y generación; las operaciones caducadas no adoptan datos ni empiezan efectos nuevos. Cada petición HTTP nueva comprueba vigencia, incluidos los lotes sobre la misma URL. Las escrituras ya iniciadas pueden terminar y un aviso visible informa de posibles efectos parciales aunque el panel se haya desmontado. Las colecciones persistidas se limpian también con la vista cerrada.
- Los ajustes heredados `baseUrl` y `allowRemoteHost` se ignoran y no se exponen como controles. Si la URL antigua correspondía a otro destino, se descartan su fecha de sincronización y sus colecciones seleccionadas. La fuente construye la URL desde una constante; ni siquiera las propiedades antiguas inyectadas pueden cambiarla. El diagnóstico solo consulta la raíz oficial y el recurso de biblioteca elegido.
- Las adopciones de carga, caché y sincronización se coordinan dentro de la misma generación: una continuación tardía no sustituye un snapshot ya adoptado. El borrado de caché espera los guardados solicitados antes de él.
- El último snapshot completo conserva su versión y fecha de éxito si fallan tanto el incremental como la recarga. La procedencia de anotaciones sobrevive al índice y a la caché. Las vías `itemType-filter`, `children`, `none` y `unknown` usan recarga completa cuando sube la versión; `unknown` identifica metadata ausente.
- Los listados de ítems, anotaciones y colecciones se piden por páginas desde la primera consulta. El límite de 15 segundos de inactividad se aplica a cada petición. El incremental exige una versión conocida que avance. Ante versión desconocida o retroceso del servidor se descarga todo. Se validan claves únicas y versiones de páginas; sin total se avanza por el tamaño real hasta una página vacía. Para inferir bajas por `format=keys`, ambos inventarios deben declarar un total válido y coincidente; un `/deleted` sin los arrays esperados no prueba ausencia de bajas.
- Las sugerencias se ordenan alfabéticamente por su etiqueta visible según el idioma de la interfaz. Tienen identificador y etiqueta independientes, sin deduplicar campos distintos por su traducción. Se conservan los alias y la escritura manual.
- Las opciones de salida actualizan sus controles y se guardan de forma independiente al dibujo. Las apariciones conservan su tarjeta cuando coinciden grupo, identidad y dependencias de plantilla. Para una anotación cuentan también la posición y el resaltado. Para un ítem cuenta la secuencia de anotaciones filtradas.
- Las páginas contienen hasta 30 tarjetas. El Markdown se prepara en tandas cancelables. Si al filtrar u ordenar la tarjeta que se estaba leyendo pasa a una página lejana, el panel recupera esa zona y ofrece los resultados anteriores y posteriores. Un nuevo gesto de desplazamiento tiene prioridad sobre el ajuste final del ancla.
- Cada petición de resultados captura estado, índice y revisión antes de esperar al motor. Una petición nueva, la invalidación o el cierre impiden pintar resultados o errores antiguos. Los lotes, observadores y guardados en caché del panel se invalidan desde que se solicita una revisión nueva.
- El menú de seleccionados abierto usa el mismo estado derivado que su contador; actualiza títulos y bajas sin reemplazar el flotante ni su input. En modo O, el contador de etiqueta es el total propio, no el de la unión.

El [plan de estabilización](superpowers/plans/2026-12-09-estabilizacion.md) recoge los contratos comprobados. «Encontrar local» conserva la limitación de rutas relativas documentada en la guía.

## Verificación de esta copia

Los controles automatizados se pueden ejecutar con los comandos de [desarrollo](desarrollo.md). Dependencias y compilados quedan excluidos de Git y se regeneran desde el lockfile y `src/`. La [lista de publicación](lista-release.md#validación-de-0916) recoge la verificación de 0.9.16 en Windows y distingue los controles automatizados de las pruebas en Obsidian.

## Selección de plantillas y controles

Los ajustes generales contienen siete listas de plantillas: visualización de ítems/anotaciones y cinco clases de salida. Cada lista permite añadir y quitar archivos `.md`, `.njk` o `.txt`, incluidas subcarpetas, y muestra su ruta completa dentro de la bóveda. Las elecciones individuales antiguas se migran a listas; una lista explícita vacía se respeta. Las rutas conservan su identidad, incluidos espacios iniciales.

Los paneles ofrecen solo las plantillas habilitadas y existentes de la función correspondiente, con el nombre del archivo visible y la ruta como valor y ayuda. «Por defecto» siempre utiliza la plantilla incluida; nunca la primera personalizada. Los enlaces conservan sus cinco formatos incluidos. Retirar o borrar una plantilla activa devuelve la elección actual y guardada a «Por defecto», sin modificar filtros de otra vista. Las altas, cambios, renombrados y bajas de archivos actualizan los controles. Las rutas físicas prevalecen sobre los alias de Nunjucks y la salida valida la ruta exacta habilitada.

«Formato de fila» aparece exclusivamente en Ítems y ofrece los seis formatos incluidos; los formatos personalizados de fila se retiran. El menú de colecciones permite plegar/desplegar todas sus ramas sin cambiar la selección. El selector de visualización de Resultados ocupa el final de la barra de orden y agrupación, alineado a la derecha.

El selector de ítems del Explorador permanece dentro del modal para aceptar foco y clics en su buscador. Su ancho no supera el contenido del modal y los títulos largos usan puntos suspensivos. Toda la biblioteca puede recorrerse y filtrarse mediante una lista virtual de filas fijas, sin corte de 200 entradas.
