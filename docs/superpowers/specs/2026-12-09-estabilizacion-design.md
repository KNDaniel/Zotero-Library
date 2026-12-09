# Diseño de estabilización y preparación para GitHub

## Objetivo y alcance

Corregir los defectos reproducidos en la base local 0.9.12 y disponer de un proyecto revisable y reproducible en GitHub. El usuario ha solicitado el plan de las correcciones y la preparación del repositorio; la implementación de producto se ejecutará después de revisar el plan. La preparación de archivos de desarrollo y CI sí forma parte del trabajo actual.

[Las especificaciones](../../especificaciones.md) describen el producto vigente. Este diseño define los cambios propuestos; no afirma que estén implementados. El [plan](../plans/2026-12-09-estabilizacion.md) contiene las tareas y pruebas de aceptación.

## Enfoque

La propuesta del agente es una estabilización incremental con una regresión por fallo y commits separados por resultado verificable. Conserva TypeScript, esbuild, Vitest, pnpm y los límites actuales de Obsidian.

Las alternativas consideradas fueron agrupar todas las correcciones en un único cambio o reestructurar la vista y el servicio de datos. La primera dificulta aislar regresiones; la segunda excede los hallazgos y las restricciones sobre optimizaciones sin medición. La corrección incremental permite revisar y revertir cada contrato de forma independiente.

## Contratos propuestos

### Identidad y vigencia de los datos

El único punto de conexión es `http://localhost:23119/api/`. La identidad combina ese prefijo fijo con la biblioteca validada. `baseUrl` y `allowRemoteHost` ya no son ajustes del producto; los valores heredados se descartan sin enviar peticiones a ellos. La selección de biblioteca personal o grupo permanece dentro de la API local.

La caché debe llevar esa identidad y un esquema nuevo. Las cachés anteriores se descartan para volver a descargarlas; no se atribuyen a un servidor por conjetura. Un cambio efectivo de biblioteca invalida índice, fecha de sincronización y estado de las vistas. La interfaz pide sincronizar con la nueva biblioteca; no inicia descargas por cada pulsación al editar los ajustes. La selección de la biblioteca anterior no se traslada a la nueva.

Cada operación asíncrona captura la identidad y una generación. Una respuesta, lectura de caché o escritura antigua no puede adoptar datos ni marcar como sincronizado otro origen. Las promesas compartidas de carga y sincronización pertenecen a una generación. El guardado de caché conserva la identidad del snapshot que serializa y las escrituras se ordenan para evitar que una antigua reemplace una reciente.

La propuesta del agente extiende esa protección a las salidas y los diálogos que retienen un índice. La bibliografía usa la fuente capturada al empezar la salida. Tras invalidar la generación se cierran los diálogos ligados al índice anterior y no se inician nuevos efectos de esa operación en portapapeles, imágenes o notas. Una escritura ya enviada al sistema puede terminar; se informa de efectos parciales sin intentar borrar archivos ajenos ni prometer cancelación retroactiva.

### Integridad de las descargas

Una página incompleta de ítems, colecciones o anotaciones no puede promover la versión guardada. Las vías alternativas de anotaciones siguen permitiendo endpoints no soportados; una vez agotadas, errores que dejan anotaciones sin descargar impiden declarar completa la carga.

Los errores de integridad se propagan desde la fuente. La sincronización puede usar su recarga completa existente como alternativa si esta sí termina completa. Si tampoco puede completarla, mantiene el último índice correcto, su versión y fecha de sincronización, informa del fallo y permite reintentar. Sin índice previo, muestra un error recuperable. No hay reintentos ilimitados ni descarte silencioso de entidades ausentes.

Si la carga previa obtuvo anotaciones por `itemType-filter`, `children`, `none` o no conserva la procedencia, la siguiente sincronización que detecte una versión distinta utiliza una carga completa: el incremental actual no demuestra que contenga los cambios de esas anotaciones. La misma versión se considera sin cambios según el contrato de versionado de la API. Esta decisión conservadora prioriza integridad; habilitar una estrategia incremental para esas vías exige probar altas, cambios y bajas por separado.

### Filtros y presentación

Cada sugerencia de campo conserva un identificador canónico y una etiqueta visible. El filtro recibe el identificador; los campos con etiquetas iguales siguen siendo opciones distintas y se distinguen por el identificador. Se conservan alias e identificadores escritos manualmente.

Una sincronización satisfactoria después de un fallo inicial monta los paneles ausentes, elimina el mensaje de error y deja la vista `ready`. Una sincronización normal conserva los paneles ya montados, sus flotantes y scroll.

Cada petición de render recibe una revisión antes de esperar al motor y un snapshot coherente del estado y del índice. Solo la revisión vigente de una vista abierta puede pintar o mostrar errores. Cerrar o invalidar la vista invalida también los renders pendientes.

El flotante de seleccionados actualiza sus filas al actualizar el panel, conservando apertura, búsqueda y scroll cuando sea posible. Su contador y contenido corresponden al mismo índice. La ayuda de etiquetas en modo O debe describir el total propio de cada etiqueta, sin cambiar el significado de esos contadores.

## Preparación de desarrollo

- Un comando `pnpm run smoke` reúne los cinco smoke actuales en orden y se detiene en el primer fallo.
- CI ejecuta tipos, suite, build y smoke en Windows, macOS y Linux; verifica determinismo y prepara el candidato sin crear releases.
- Las acciones se fijan por SHA; los jobs de comprobación tienen permisos de lectura y los de atestación se separan.
- El tag de publicación es exactamente `x.y.z` y coincide con paquete y manifiesto. Las atestaciones se usan en repositorios públicos o se habilitan expresamente en privados con un plan compatible.
- Se incluyen reglas de contribución, plantillas de incidencias y PR, propietario de revisión, política de seguridad y formatos de texto. La nota dorada queda excluida de la conversión de finales de línea.
- Se conserva MIT y los avisos de terceros. Dependencias, bundles, candidatos, secretos y datos del vault quedan fuera del índice Git.

## Continuidad en GitHub

El destino indicado en los metadatos es `KNDaniel/Zotero-Library`, privado. Su `main` contiene un commit inicial con README. La incorporación local debe conservar ese padre; nunca requiere `push --force`, reemplazar el historial ni cambiar la visibilidad. Preparar esta carpeta no autoriza publicar un release.

Tras subir las fuentes se debe ejecutar CI remoto y configurar revisión de PR y comprobaciones requeridas de `main` cuando el plan de GitHub lo permita. Si no se puede exigir una protección por las condiciones del repositorio privado, debe documentarse esa limitación y mantener el proceso de revisión. La publicación comunitaria requerirá acceso al código y adjuntos del release.

## Límites

Se mantienen Node.js 26.13.1, pnpm 12.18.0, Obsidian mínimo 1.15.0, escritorio y candidato local 0.9.13, todavía no publicado. No se añaden dependencias ni un linter de código en esta preparación.

No se modifica la nota dorada, el sandbox inexistente de Nunjucks ni el límite de ocho comprobaciones PNG. No se refactorizan alturas de VirtualList, componentes Markdown por tarjeta ni cachés de plantillas sin reproducción o medición. La carrera se corrige en el orden de adopción del render.

La validación visual en Obsidian sigue siendo una puerta de publicación. El soporte de rutas relativas a la carpeta base de adjuntos enlazados requiere una reproducción adicional y una decisión específica; no se presenta como resuelto por este plan.

## Referencias de estándares

- [Guía de plugins de Obsidian](https://docs.obsidian.md/plugins/releasing/guidelines).
- [Manifiesto de Obsidian](https://docs.obsidian.md/Reference/Manifest).
- [Publicación de plugins](https://docs.obsidian.md/Plugins/Releasing/Submit%20your%20plugin).
- [Disponibilidad de atestaciones en GitHub](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations).
