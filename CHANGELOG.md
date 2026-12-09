# Cambios de 0.9.13

Candidato local de estabilización del 9 de diciembre de 2026, derivado de 0.9.12 local con cambios de desarrollo incorporados. No publicado; esa base no se considera idéntica al artefacto histórico con el mismo número.

- La caché queda vinculada al origen y a la biblioteca. Las copias antiguas sin identidad se descartan; se necesita Zotero para la primera recarga.
- Cambiar de conexión invalida índices, vistas, diálogos y operaciones pendientes. Una escritura ya enviada puede terminar; se informa de posibles efectos parciales.
- Las descargas truncadas no reemplazan una biblioteca completa ni avanzan su versión. Las vías alternativas de anotaciones usan recarga completa al cambiar la versión.
- Las sugerencias traducidas conservan el identificador de campo y distinguen etiquetas iguales.
- La vista se recupera tras fallar la primera carga y descarta renders antiguos al cambiar selección, modo o cerrar.
- El menú de seleccionados refleja cambios y bajas sin perder búsqueda ni foco. La ayuda del modo O describe el total de cada etiqueta.
- Se añaden regresiones y smoke con el bundle real, CI de tres sistemas y guías de contribución y publicación.

Limitaciones: los adjuntos enlazados con rutas relativas a una carpeta base de Zotero no se resuelven automáticamente. La matriz de validación y las puertas pendientes de publicación están en [la lista de release](docs/lista-release.md).
