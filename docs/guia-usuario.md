# Guía de usuario

Esta guía describe Zotero Library 0.9.16 para Obsidian de escritorio 1.15.0 o posterior. El plugin consulta la biblioteca mediante la API local de Zotero.

A partir de 0.9.14, el complemento usa español si ese es el idioma de Obsidian e inglés en los demás idiomas. Tras cambiarlo en **Ajustes → General**, recarga el complemento. La interfaz, los diagnósticos y las plantillas incluidas siguen el idioma elegido. La búsqueda avanzada admite los nombres de los campos en ambos idiomas.

## Requisitos y conexión

1. En Obsidian, entra en **Ajustes → Complementos de la comunidad → Explorar**, busca **Zotero Library**, instálalo y actívalo. Si ya está instalado, usa **Buscar actualizaciones** en la misma sección. [Ficha de Zotero Library](https://community.obsidian.md/plugins/zotero-library).
2. Para la primera sincronización, abre Zotero y activa **Ajustes → Avanzado → Permitir que otras aplicaciones de este equipo se comuniquen con Zotero**.
3. En **Ajustes → Zotero Library**, revisa:
   - **API local de Zotero**: punto de conexión fijo `http://localhost:23119/api/`. Se muestra como información; no hay que escribir ni cambiar la URL.
   - **Biblioteca**: `users/0` para la personal o `groups/<id>` para un grupo.
   - **Carpeta de datos de Zotero**: la que contiene `storage/` y `cache/`; el plugin consulta la existencia de algunos adjuntos e imágenes, y solo lee PNG de `cache/library/` al copiarlos al vault durante una salida.
4. Abre **Zotero Library** desde la cinta o la paleta para iniciar la primera carga. Si quieres comprobar la conexión, pulsa **Probar conexión** o ejecuta **Probar conexión con Zotero** desde la paleta.

Al cambiar la biblioteca se retiran los datos anteriores y se cancelan las operaciones pendientes y se limpia el filtro de colecciones de la conexión anterior. Pulsa **Sincronizar con Zotero** para cargar la biblioteca elegida. Si una escritura ya había comenzado, puede terminar y un aviso visible informa de posibles efectos parciales aunque la vista se haya vaciado.

La primera carga descarga la biblioteca en páginas y puede tardar más de 15 segundos. La vista muestra el progreso y la fecha de la última sincronización. Con **Copia local comprimida** activada y una copia válida de esa biblioteca, puedes cerrar Zotero y seguir buscando, filtrando y consultando los datos guardados. Para actualizar la copia, vuelve a abrir Zotero y pulsa **Sincronizar con Zotero**. Al abrir la vista con una copia válida, el complemento también intenta sincronizar en segundo plano y conserva la copia si Zotero está cerrado.

## La vista

Abre **Zotero Library** con el icono de la cinta o la paleta de comandos.

En vistas estrechas (hasta 900 px), aparecen las pestañas **Ítems**, **Etiquetas** y **Resultados**. Resultados se abre inicialmente; cambia de pestaña para consultar los otros paneles. En vistas anchas los tres paneles siguen visibles a la vez.

### Ítems

El panel permite filtrar por colección, incluir subcolecciones y buscar con texto o condiciones por campos. El botón discreto «+»/«−» del menú de colecciones despliega o pliega todas las ramas sin cambiar las colecciones elegidas. Las filas muestran el formato elegido; se puede seleccionar más de un ítem. Los ítems ocultos por una búsqueda pueden permanecer seleccionados. **Todos** añade los ítems que pasan el filtro y excluye adjuntos sin contenedor; **Ninguno** vacía toda la selección. El menú contextual permite abrir o localizar el ítem/adjunto en Zotero o en el sistema de archivos.

La búsqueda simple acepta texto y condiciones como `@autor: Marx` o `@año: XIX`. El botón «?» muestra ejemplos de sintaxis, incluidos los operadores como `|`, sin ejemplos pulsables. Los campos estándar muestran etiquetas en español con mayúscula inicial; también se puede buscar por su identificador original. Los campos personalizados mantienen su nombre. Las sugerencias se ordenan alfabéticamente por su etiqueta visible en español y guardan el identificador original; etiquetas repetidas como «Número» distinguen `issue` y `number`.

### Etiquetas

Muestra dentro del panel las etiquetas de anotaciones de los ítems seleccionados. El buscador filtra la lista y el selector **Y/O** define si las anotaciones deben contener todas las etiquetas marcadas o cualquiera. Al cambiar la selección de ítems, las etiquetas que ya no estén disponibles se desmarcan.

En modo **O**, el número junto a cada etiqueta es su total propio de anotaciones: dos etiquetas disjuntas con dos y tres anotaciones dan cinco resultados, aunque el segundo contador siga siendo tres. En modo **Y**, muestra cuántas quedarían al añadirla.

«Etiquetas elegidas» abre un menú flotante con las etiquetas seleccionadas. Los chips tienen fondo transparente, borde de color y texto del tema; no muestran una X. Haz clic en un chip para quitarlo. La lista conserva el orden alfabético y el menú se ajusta al ancho de su botón.

### Resultados

El modo **Ítems** renderiza la metadata de los ítems seleccionados. El modo **Anotaciones** renderiza las anotaciones que sobreviven a los filtros de etiqueta. Se puede cambiar orden, dirección y agrupación. El selector de plantilla de visualización está al final de esa misma fila, a la derecha. La lista de anotaciones carga por lotes; **Mostrar más** incorpora más tarjetas. Al filtrar u ordenar, el panel conserva la tarjeta que estabas leyendo si sigue en los resultados. Cuando queda lejos del principio, **Mostrar anteriores** permite recorrer las páginas previas.

![Modo Anotaciones en Resultados, con tarjetas de texto e imagen y los filtros de etiquetas a la izquierda](../screenshots/plugin-resultados-anotaciones.png)

## Plantillas

En **Ajustes → Zotero Library → Plantillas**, define una carpeta del vault; admite `.md`, `.njk` y `.txt`. Se incluyen los archivos de sus subcarpetas. En cada función, añade las plantillas que quieras tener disponibles. Las listas generales muestran la ruta completa dentro de la bóveda; los paneles muestran solo el nombre del archivo y conservan la ruta al elegirlo. «Por defecto» usa siempre la plantilla incluida. Quitar o borrar una plantilla activa restablece esa elección a «Por defecto». Al cambiar la carpeta se actualizan las listas y los paneles abiertos. Puedes compartirla con Zotero Integration. Las plantillas pueden incluir o importar archivos de esa carpeta mediante `{% include "fragmento" %}` o `{% import "macros" as m %}`.

El contexto de ítem ofrece campos de Zotero en el nivel superior y variables como `title`, `authors`, `year`, `creators`, `annotations`, `allAnnotations`, `attachments`, `relations`, `item` y `raw`. El contexto de anotación añade `annotation` e `index`. En una plantilla de ítem, cada anotación está en `annotations`. [Consulta el contexto en el Explorador de datos](#explorador-de-datos).

Hay siete listas independientes: tarjetas de ítems, tarjetas de anotaciones, metadata + anotaciones, solo metadata, solo anotaciones, bibliografía y enlaces Markdown. El formato de fila se elige únicamente en Ítems y ofrece los seis formatos incluidos. El desplegable **Por defecto** usa la plantilla incluida. El botón **Editar una plantilla por defecto** crea una nota editable en la raíz del vault; después muévela a la carpeta configurada y selecciónala.

**Confianza:** Nunjucks no aísla las plantillas y el plugin desactiva el autoescape para conservar HTML. Trata las plantillas como código de confianza y no uses plantillas de procedencia desconocida. Obsidian neutraliza ciertos elementos y atributos activos al renderizar, pero el plugin no garantiza la neutralización de todo contenido HTML posible.

### Explorador de datos

Pulsa **Datos** en una tarjeta o ejecuta **Explorar los datos de un ítem (variables para plantillas)** desde la paleta. El selector superior permite buscar y cambiar de ítem en toda la biblioteca. Dentro del árbol, usa **Buscar variables o valores** para localizar un campo. El triángulo despliega objetos y listas.

Haz clic en el nombre para copiar una expresión como `{{ title }}`. Haz clic en el valor para copiar solo su contenido. Si abres el Explorador desde una anotación, muestra el contexto del ítem al que pertenece.

En el selector de ítems puedes filtrar por texto, recorrer las opciones con las flechas o Inicio/Fin y elegir con Enter. Escape cierra el selector y devuelve el foco al botón que lo abrió.

![Explorador de datos con el selector de ítem, el buscador y el árbol de variables de plantilla](../screenshots/plugin-explorador-datos.png)

## Salidas

La barra **Salida** del panel de resultados ofrece:

- **Metadata + anotaciones**, **Solo metadata**, **Solo anotaciones**, **Bibliografía** y **Enlace Markdown**.
- **Copiar al portapapeles**, **Insertar en la nota activa** o **Nueva nota** en la carpeta configurada.
- Plantillas y estilo CSL configurables. La salida **Bibliografía** solicita a Zotero la bibliografía formateada y requiere que esté abierto.

El plugin no lee el contenido previo del portapapeles. Solo escribe el resultado cuando eliges explícitamente **Copiar**.

La salida sigue el orden, la agrupación y el filtro de etiquetas visibles. Al reunir varios ítems, se puede quitar el frontmatter de cada fragmento; con un solo ítem la plantilla se conserva íntegra. Si una nota nueva ya existe, el plugin agrega la clave de Zotero y, si es necesario, un sufijo numérico para no sobrescribirla.

Al generar una salida con anotaciones de imagen, el plugin puede copiar el PNG desde la caché local de Zotero a **Carpeta de imágenes**. Desactiva **Copiar las imágenes al vault** para no realizar esa copia. Los PNG que Zotero todavía no haya generado se informan como faltantes.

## Caché, datos y privacidad

**Copia local comprimida** guarda una copia de la biblioteca en `.obsidian/plugins/zotero-library/library-cache.json.gz`. Contiene datos de la biblioteca. Puedes desactivarla, borrarla o solicitar una recarga completa desde los ajustes. La copia solo se reutiliza para la misma URL de origen y ruta de biblioteca. Las cachés antiguas sin identidad se descartan y requieren una nueva carga. Una descarga incompleta no sustituye el último snapshot completo ni avanza su versión. Si la versión del servidor es desconocida o retrocede al restaurar Zotero, se recarga la biblioteca completa. Borrar la copia espera a que terminen los guardados solicitados anteriormente. La caché se conserva dentro del vault; considera esto antes de sincronizar `.obsidian` o compartir el vault.

El plugin solo envía peticiones de lectura a `http://localhost:23119/api/`, la API local oficial de Zotero. No admite otros servidores ni puertos y no realiza escrituras a Zotero. Habilitar **Permitir que otras aplicaciones de este equipo se comuniquen con Zotero** permite esa lectura local. El plugin no envía datos a un servicio del proyecto. Consulta la [documentación oficial](https://www.zotero.org/support/dev/web_api/v3/local_api).

Las URL y permisos remotos guardados por versiones de desarrollo anteriores se descartan al cargar los ajustes. Se conservan biblioteca, carpetas y plantillas; si la URL antigua no identificaba el Zotero local, se limpia la fecha y el filtro de colecciones de esa conexión. Una caché cuyo identificador no coincida con la biblioteca local no se reutiliza.

La carpeta de datos de Zotero se encuentra fuera del vault. El plugin consulta rutas de `storage/` y `cache/` para localizar adjuntos e imágenes; al generar una salida, puede leer de esa caché y copiar los PNG referenciados al vault si está activada la opción. Los enlaces a archivos locales se abren solo cuando eliges abrirlos.

## Diagnóstico

- **Probar conexión con Zotero**: comprobación rápida.
- **Diagnosticar la conexión con Zotero**: prueba host y transporte para identificar errores locales.
- **Informe de verificación**: revisa capacidades de la API local y datos de la biblioteca cargada.
- **Mostrar el registro de diagnóstico de Zotero Library**: abre las últimas líneas del archivo `zotero-library.log`, ubicado en la carpeta de datos del plugin.
- **Reiniciar la vista de Zotero Library (si se queda en negro)**: vuelve a crear la pestaña.
- **Comparar plantilla con una nota existente**: compara el resultado de una plantilla con una nota del vault.

Para informar un problema, adjunta la versión de Obsidian/Zotero, la acción realizada y el fragmento pertinente del registro. El registro evita escribir rutas locales, query strings y pilas de error, pero puede incluir mensajes de error y claves de anotación al faltar imágenes; revísalo antes de compartirlo.


## Selección y visualización de resultados

«Todos» selecciona los ítems que pasan la búsqueda y conserva la selección previa. Los adjuntos sin contenedor se seleccionan manualmente o desde su propio grupo. «Ninguno» quita también los seleccionados fuera de la búsqueda.

El desplegable «Seleccionados» permite buscar entre los ítems elegidos sin distinguir mayúsculas ni tildes. El buscador queda siempre visible arriba y «Limpiar» abajo; el desplazamiento afecta solo a la lista. Haz doble clic en una fila o pulsa su botón «Quitar» para retirarla. El botón también funciona con teclado y conserva el foco en la siguiente fila o en el buscador. Escape cierra el menú y devuelve el foco al disparador. La fila se resalta suavemente al pasar el puntero. El menú usa la plantilla de fila elegida y limita su ancho al panel; los nombres largos terminan en puntos suspensivos. La lista principal conserva su posición. Al sincronizar, el menú abierto actualiza títulos, bajas y contador; conserva su búsqueda, foco y desplazamiento cuando la altura restante lo permite.

El selector de visualización de Resultados cambia la plantilla de las tarjetas. Ítems y Anotaciones recuerdan su elección por separado; «por defecto» usa la plantilla incluida del plugin. Esta elección es independiente de la plantilla de salida para copiar, insertar o crear notas.

Los adjuntos sin contenedor muestran «Sin archivo» junto a «Adjunto» cuando se confirma que el archivo local falta.

«Encontrar local» comprueba que el archivo existe antes de mostrarlo y admite enlaces `file://`. Las rutas relativas de adjuntos enlazados requieren su carpeta base de Zotero y no se resuelven automáticamente; comprueba la ruta en Zotero si la acción no está disponible. Los casos pendientes de reproducción están en [las especificaciones](especificaciones.md).
