# Cambios de 0.9.13

Candidato local de estabilización del 9 de diciembre de 2026, derivado de 0.9.12 local con cambios de desarrollo incorporados. No publicado; esa base no se considera idéntica al artefacto histórico con el mismo número.

- La conexión usa exclusivamente la API oficial `http://localhost:23119/api/`. El transporte nativo no sigue redirecciones. Se retiran la URL editable y el permiso remoto, se ignoran sus valores antiguos y se conserva la selección de biblioteca personal/grupo.
- La caché queda vinculada al origen y a la biblioteca. Las copias antiguas sin identidad se descartan; se necesita Zotero para la primera recarga.
- Cambiar de biblioteca invalida índices, vistas, diálogos y operaciones pendientes. Una escritura ya enviada puede terminar; se informa de posibles efectos parciales.
- Los inventarios incompletos no infieren bajas falsas; se rechazan páginas duplicadas o con versiones inconsistentes. Versiones desconocidas o restauradas fuerzan recarga completa.
- El borrado espera los guardados anteriores; cargas simultáneas no hacen retroceder el índice. Descargar el plugin detiene su inicialización pendiente.
- Las descargas truncadas no reemplazan una biblioteca completa ni avanzan su versión. Las vías alternativas de anotaciones usan recarga completa al cambiar la versión.
- Las sugerencias de búsqueda avanzada se ordenan alfabéticamente por su etiqueta española, conservan el identificador de campo y distinguen etiquetas iguales.
- La vista se recupera tras fallar la primera carga y descarta renders y lotes antiguos al cambiar selección, modo o cerrar, evitando guardar tarjetas vacías.
- El menú de seleccionados mantiene visibles el buscador y «Quitar toda la selección» al desplazar listas largas; refleja cambios y bajas sin perder búsqueda ni foco. La ayuda del modo O describe el total de cada etiqueta.
- Cambiar la carpeta de plantillas actualiza los selectores generales y de vistas abiertas. Conserva el foco al escribir la ruta, adopta los includes nuevos y respeta el último estado de vista guardado.
- Se añaden regresiones y smoke con el bundle real, CI de tres sistemas y guías de contribución y publicación.

Limitaciones: los adjuntos enlazados con rutas relativas a una carpeta base de Zotero no se resuelven automáticamente. La matriz de validación y las puertas pendientes de publicación están en [la lista de release](docs/lista-release.md).
