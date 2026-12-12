# Cambios de 0.9.16

## English

- Marking or unmarking an annotation updates every displayed copy when results are grouped by tag.
- Closing a view saves its latest pending changes instead of dropping edits made just before closing.
- Collapsing an item group keeps selected items in their dedicated menu without restoring the old Selected section.
- Selecting an item preserves keyboard focus on its checkbox when list rows update.
- Virtual lists redraw when their container changes size and release their observers when closed.
- Escape closes a floating menu and returns focus. The Data explorer supports arrow keys, Home/End and Enter, and selected items have an accessible individual remove button.
- Search within selected items ignores accents and case, matching the main search.
- Advanced search rearranges its fields in narrow panels, and the top bar wraps to keep the sync button visible.

Requires Obsidian Desktop 1.15.0 or later. Existing settings, custom templates, notes and Zotero data are preserved.

## Español

- Marcar o desmarcar una anotación actualiza todas sus copias visibles al agrupar los resultados por etiqueta.
- Cerrar una vista guarda sus últimos cambios pendientes, incluidos los realizados justo antes del cierre.
- Plegar un grupo de ítems conserva los seleccionados en su menú y no recupera la antigua sección «Seleccionados».
- Seleccionar un ítem conserva el foco del teclado en su casilla al actualizar las filas.
- Las listas virtuales se redibujan cuando cambia el tamaño del contenedor y liberan sus observadores al cerrarse.
- Escape cierra los menús flotantes y devuelve el foco. El Explorador admite flechas, Inicio/Fin y Enter, y los seleccionados disponen de un botón individual accesible para quitarlos.
- La búsqueda entre seleccionados ignora tildes y mayúsculas, igual que la búsqueda principal.
- La búsqueda avanzada reorganiza sus campos en paneles estrechos y la barra superior admite varias líneas para mantener visible la sincronización.

Requiere Obsidian de escritorio 1.15.0 o posterior. Se conservan ajustes, plantillas personalizadas, notas y datos de Zotero.

# Cambios de 0.9.15

## English

- Zotero Library requests items, annotations, and collections in pages of up to 100 records from the first request. The 15-second inactivity timeout applies to each request. A complete sync can take longer.
- The documentation explains how to browse the last synced library with Zotero closed when a valid local cache is available. Open Zotero for the first sync or to refresh the cache.

## Español

- Zotero Library solicita los ítems, las anotaciones y las colecciones en páginas de hasta 100 registros desde la primera petición. El límite de 15 segundos de inactividad se aplica a cada petición. Una sincronización completa puede tardar más.
- La documentación aclara cómo consultar la última biblioteca sincronizada con Zotero cerrado si hay una copia local válida. Abre Zotero para la primera sincronización o para actualizar la copia.

# Cambios de 0.9.14

## English

- Zotero Library now follows Obsidian's language. It uses Spanish when Obsidian is set to Spanish and uses English for other languages. Reload the plugin after changing the language.
- English covers the Zotero Library panels, commands, settings, dialogs, diagnostics, and built-in templates. Advanced search recognizes both English and Spanish field names.
- Existing settings, Zotero data, and custom templates are preserved. Requires Obsidian Desktop 1.15.0 or later.

## Español

- Zotero Library sigue el idioma de Obsidian. Usa español si Obsidian está configurado en español e inglés en los demás idiomas. Recarga el complemento después de cambiar el idioma.
- La traducción abarca paneles, comandos, ajustes, diálogos, diagnósticos y plantillas incluidas. La búsqueda avanzada reconoce los nombres de los campos en inglés y español.
- Se conservan los ajustes existentes, los datos de Zotero y las plantillas personalizadas. Requiere Obsidian de escritorio 1.15.0 o posterior.

# Cambios de 0.9.13

Versión de escritorio para explorar una biblioteca local de Zotero y generar notas con plantillas Nunjucks. Requiere Obsidian 1.15.0 o posterior. La instalación y las funciones principales se comprobaron en Windows con Obsidian 1.15.0 y 1.15.1. La versión está disponible en [Obsidian Community Plugins](https://community.obsidian.md/plugins/zotero-library).

- La conexión usa exclusivamente la API oficial `http://localhost:23119/api/`. El transporte nativo no sigue redirecciones. Se retiran la URL editable y el permiso remoto, se ignoran sus valores antiguos y se conserva la selección de biblioteca personal/grupo.
- La copia de imágenes de anotaciones admite carpetas de datos de Zotero con nombres abreviados de Windows. Se comprueba la ubicación física del PNG en la caché antes de leerlo.
- La caché queda vinculada al origen y a la biblioteca. Las copias antiguas sin identidad se descartan; se necesita Zotero para la primera recarga.
- Cambiar de biblioteca invalida índices, vistas, diálogos y operaciones pendientes. Una escritura ya enviada puede terminar; se informa de posibles efectos parciales.
- Los inventarios incompletos no infieren bajas falsas; se rechazan páginas duplicadas o con versiones inconsistentes. Versiones desconocidas o restauradas fuerzan recarga completa.
- El borrado espera los guardados anteriores; cargas simultáneas no hacen retroceder el índice. Descargar el plugin detiene su inicialización pendiente.
- Las descargas truncadas no reemplazan una biblioteca completa ni avanzan su versión. Las vías alternativas de anotaciones usan recarga completa al cambiar la versión.
- Las sugerencias de búsqueda avanzada se ordenan alfabéticamente por su etiqueta española, conservan el identificador de campo y distinguen etiquetas iguales al elegir y al reconstruir condiciones.
- Los comandos de búsqueda previa, comparación, Explorador e informe avisan si la biblioteca es inválida y descartan operaciones pendientes al cambiar de origen.
- La vista se recupera tras fallar la primera carga y descarta renders y lotes antiguos al cambiar selección, modo o cerrar, evitando guardar tarjetas vacías.
- El menú de seleccionados mantiene visibles el buscador y «Limpiar» al desplazar listas largas; refleja cambios y bajas sin perder búsqueda ni foco. La ayuda del modo O describe el total de cada etiqueta.
- Las listas vacías indican «Sin plantillas personalizadas» y conservan los formatos incluidos.
- Las plantillas se configuran en siete listas por función, con rutas completas en ajustes y nombres de archivo en paneles. Los ajustes individuales antiguos se migran y «Por defecto» usa siempre la incluida. Las elecciones retiradas no reaparecen al abrir otra vista.
- «Formato de fila» queda exclusivamente en Ítems con los seis formatos incluidos. Colecciones incorpora plegar/desplegar todas sus ramas y el selector de visualización de Resultados pasa a la barra de orden/agrupación.
- El Explorador permite recorrer toda la biblioteca, limita el ancho de su lista y conserva el foco y los clics del buscador dentro del modal.
- Las rutas exactas de plantilla prevalecen sobre alias y conservan espacios iniciales. Borrar o retirar una plantilla impide usar otra por coincidencia de nombre; los eventos de archivos actualizan los controles sin sobrescribir filtros guardados.
- Resultados reutiliza las tarjetas que siguen vigentes, muestra progresivamente su contenido y conserva la lectura al filtrar u ordenar. Los ajustes de salida se aplican sin reconstruir las tarjetas.
- Se añaden regresiones y smoke con el bundle real, CI para Windows y guías de contribución y publicación.

Limitaciones: los adjuntos enlazados con rutas relativas a una carpeta base de Zotero no se resuelven automáticamente. Los resultados de validación y de la revisión comunitaria están en [la lista de publicación](docs/lista-release.md).
