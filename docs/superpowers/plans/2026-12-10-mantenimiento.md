# Mantenimiento de Zotero Library 0.9.13

**Estado al 11 de diciembre de 2026.** Mantenimiento funcional y validación en Windows completados. La versión 0.9.13 está publicada en GitHub y en Obsidian Community Plugins.

## Correcciones y comprobaciones

- [x] **Búsqueda avanzada.** Las condiciones conservan «Número (issue)» y «Número (number)» al añadir o quitar filas. La prueba comprueba también el identificador guardado.
- [x] **Comandos de biblioteca.** Búsqueda previa, comparación, Explorador e informe muestran un aviso ante una ruta inválida o un fallo de carga. Un cambio de biblioteca durante la espera descarta la operación. La regresión del informe verifica cero consultas a la biblioteca nueva con el índice anterior.
- [x] **API sintética.** El diagnóstico y los recursos de ítems y colecciones respondieron en `http://localhost:23119/api/` y `users/0`. La regresión automatizada usa un puerto efímero. El plugin conserva la ruta fija de producción.
- [x] **Limpieza.** Se retiraron el parámetro sin uso de `syncRowFormat`, dos imports, el auxiliar `headerOf` y la inserción duplicada del resumen. El comentario de `TagEntry.count` describe el total propio de cada etiqueta en modo O. Se conservaron las migraciones de ajustes y las pruebas que las cubren.
- [x] **Verificación automatizada.** Las regresiones funcionales fallaron antes de las correcciones. En Windows pasaron las 614 pruebas de 38 archivos, la comprobación de TypeScript con símbolos sin uso y los cinco smoke. El smoke de vista espera a que el renderizado progresivo habilite «Mostrar más».
- [x] **Paquete.** Dos compilaciones produjeron el mismo `main.js`. Pasaron `release:prepare` y `release:verify`, y la nota dorada coincidió byte por byte. Los tres archivos instalados se cotejaron con el paquete. SHA-256 de `main.js` en la prueba nativa: `B82792FB01EF780CB4C9E69FA571B2E38B5A455E5BFE12B1186DA6F221EEF354`.

## Validación nativa en Windows

Se ejecutó el mismo candidato en Obsidian **1.15.0** (mínimo declarado) y **1.15.1**, con un perfil y una bóveda sintéticos por versión. La sincronización usó el transporte HTTP del plugin contra el servidor de escala en la ruta fija de Zotero.

| Recorrido | Resultado en ambas versiones |
| --- | --- |
| Actualización y reinstalación | La actualización desde la compilación local anterior de 0.9.13 conservó una plantilla migrada. Al reinstalar solo los tres archivos, el plugin arrancó con ajustes iniciales, volvió a cargar el índice y conservó las dos notas de la bóveda. |
| Apertura y sincronización | Vista lista con 620 ítems, 10 500 anotaciones en el fixture y sincronización posterior sin cambios. |
| Plantillas | Siete listas con ruta completa en ajustes y nombre corto en el selector de tarjetas. Se eligió, renombró y retiró una plantilla activa y se comprobó el retorno a la incluida. |
| Paneles y Explorador | Cinco condiciones largas, búsqueda por clave, selección y paneles en ancho reducido con temas claro y oscuro. El selector del Explorador respetó el ancho del modal. Se recorrió la lista de 620, se escribió la búsqueda del ítem 619, se seleccionó y se cerró el modal con Escape. |
| Salida | Dos acciones «Nueva nota» con el mismo nombre produjeron notas distintas. Se releyó y comparó el contenido de la primera. |
| Registro | Cero entradas de error en los cuatro registros del plugin revisados tras actualización y reinstalación. |

La [matriz de publicación](../../lista-release.md) conserva el alcance de las demás comprobaciones. La validación de este mantenimiento se limitó a Windows. El candidato de distribución incorpora además las licencias y la corrección de rutas abreviadas de Windows detectada en CI. La matriz recoge el hash del paquete y la verificación automatizada posterior.

## Rendimiento y próximos pasos

- [x] **Medir invalidaciones.** En Obsidian 1.15.1, editar la plantilla activa o una plantilla ajena provocó dos lecturas y el redibujado de las 30 tarjetas visibles. Las medianas de presentación fueron 117,8 y 116,8 ms, respectivamente, con tres ediciones por archivo.
- [x] **Medir desplazamiento.** Entre 30 y 1000 tarjetas, el DOM de resultados creció de 362 a 12 000 elementos y el heap JavaScript tras recolección pasó de 25,82 a 26,74 MB. Los índices del 1 al 1000 se conservaron. [Método y resultados](../../desarrollo.md#medición-de-las-tarjetas-de-resultados).
- [ ] **Siguiente mejora propuesta.** Evitar el redibujado por ediciones ajenas con una firma que contemple la plantilla activa y sus dependencias, incluidas las dinámicas. Repetir el ensayo y comprobar que los cambios relevantes y la posición `index` siguen actualizando el contenido.
- [ ] **Virtualización aplazada.** Mantener la paginación. Medir diseño y pintado durante el desplazamiento manual con tarjetas de alturas variables antes de decidir si se justifica otro cambio.
- [x] **Integración remota.** El [PR #7](https://github.com/KNDaniel/Zotero-Library/pull/7) integró el código en el repositorio original. El CI de Windows y la atestación del tag pasaron.
- [x] **Publicación.** Se verificaron los tres adjuntos públicos. El directorio completó el análisis y ofrece `0.9.13`. [Ficha y análisis](https://community.obsidian.md/plugins/zotero-library#scorecard).
