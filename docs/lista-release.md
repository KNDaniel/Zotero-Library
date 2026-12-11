# Preparar y verificar una versión

Esta lista describe el proceso vigente. El candidato local es 0.9.13, derivado de 0.9.12 con cambios de desarrollo incorporados; no asumir que coincide con los artefactos publicados bajo ese número.

## Preparar el candidato

Usa Node.js y pnpm fijados en `.nvmrc` y `package.json`. Sigue [la guía de desarrollo](desarrollo.md): instalación congelada, `pnpm run check`, build, cinco smoke y preparación/verificación del paquete.

El candidato contiene solo `main.js`, `manifest.json` y `styles.css`. El código compilado se genera desde `src/`. [CHANGELOG.md](../CHANGELOG.md) se mantiene como nota breve actual porque lo exige el verificador.

El tag debe ser exactamente la versión estable `x.y.z` de `package.json` y `manifest.json`, sin prefijo `v`. Obsidian obtiene los tres adjuntos individuales del release que coincide con ese tag. Los archivos de Actions son candidatos de revisión; el workflow no crea releases automáticamente.

Las prioridades y criterios para continuar están en [la guía de continuidad](github.md#prioridades-para-continuar).

## Puertas antes de publicar

- [ ] Resolver los pendientes de [las especificaciones](especificaciones.md) que afecten a la versión.
- [ ] Cerrar las regresiones del [plan de estabilización](superpowers/plans/2026-12-09-estabilizacion.md), especialmente identidad del origen e integridad de las descargas.
- [x] Definir la siguiente versión SemVer y mantenerla igual en `package.json` y `manifest.json`.
- [x] Instalar con el lockfile congelado y pasar tipos, toda la suite, build y cinco smoke sobre la fuente exacta.
- [x] Confirmar un build determinista y que el paquete solo contiene los tres archivos instalables.
- [x] Instalar, actualizar y reinstalar el candidato en una bóveda sintética; comprobar conexión, consulta, selección, plantillas, salidas y disposición visual.
- [x] Mantener README, especificaciones, guías y metadatos acordes con el código. Describir los cambios que se van a publicar sin reintroducir informes antiguos.
- [ ] Ejecutar la revisión del directorio comunitario sobre el commit que se publicará y resolver o justificar sus resultados.
- [ ] Comprobar CI en Windows sobre el commit que se publicará. Cuando se habiliten atestaciones, verificar las de cada artefacto; los hashes de los adjuntos publicados deben coincidir con los del candidato verificado.
- [ ] Confirmar acceso al código y al release antes de la distribución comunitaria. La fuente se prepara en un repositorio privado; cambiar su visibilidad requiere una decisión expresa del titular.
- [x] Conservar MIT y los [avisos de terceros](../THIRD-PARTY-NOTICES.md); no incluir bóvedas, cachés, registros ni datos personales.

La preparación de esta carpeta no publica, no ejecuta CI remoto y no certifica el estado actual de la revisión comunitaria. La revisión de publicación debe repetirse para la siguiente versión.

Las atestaciones se ejecutan para tags de repositorios públicos. En un repositorio privado solo se habilitan con la variable de Actions `ENABLE_PRIVATE_ATTESTATIONS=true` después de confirmar un plan compatible. GitHub exige Enterprise Cloud para atestaciones privadas; omitir ese job no equivale a tener artefactos atestados. Consulta la [disponibilidad oficial](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations).

## Primera publicación del plugin

1. Subir la rama preparada a `KNDaniel/Zotero-Library`, revisar el PR y pasar CI en Windows. Integrar el commit aprobado en `main`. En la raíz deben estar el código fuente, el README, la licencia, el manifiesto y `versions.json`. Este último registra la compatibilidad comprobada de `0.9.13` con Obsidian `1.15.0`.
2. Antes de hacer pública la distribución, confirmar la visibilidad del repositorio con su titular. Crear el release de GitHub desde el commit aprobado, con tag **0.9.13**, título **Zotero Library 0.9.13** y las notas del [changelog](../CHANGELOG.md). Adjuntar individualmente `main.js`, `manifest.json` y `styles.css` del candidato verificado. Comprobar que los tres archivos publicados se descargan sin iniciar sesión y coinciden byte por byte con el candidato.
3. Iniciar sesión en el directorio de Obsidian, vincular la cuenta de GitHub propietaria y agregar el repositorio `https://github.com/KNDaniel/Zotero-Library`. El directorio lee el manifiesto de la rama predeterminada. El identificador es `zotero-library`, el nombre es **Zotero Library** y el autor es **Daniel**. Confirmar el resultado de la revisión automática antes de anunciar la disponibilidad. [Directorio](https://community.obsidian.md/) · [Guía oficial de envío](https://docs.obsidian.md/Plugins/Releasing/Submit%20your%20plugin).

La consulta preparatoria al catálogo público del 11 de diciembre de 2026 encontró cero coincidencias para el ID y el nombre. El directorio determina la disponibilidad definitiva al recibir la solicitud.

## Matriz vigente del candidato 0.9.13

Comprobación del 11 de diciembre de 2026 en Windows, Node.js 26.13.1 y pnpm 12.18.0. Los datos son exclusivamente sintéticos.

| Ámbito | Evidencia y estado |
| --- | --- |
| Instalación de dependencias | Lockfile congelado correcto; sin cambios de dependencias |
| Tipos y regresiones | `pnpm run check` correcto: 617 pruebas en 38 archivos; identidades, descargas parciales, salidas canceladas, campos traducidos, recuperación, renders, orden de campos, menú seleccionados y selección de plantillas |
| Bundle y candidato | Dos builds con igual SHA-256; cinco smoke correctos; prepare/verify correctos; solo tres archivos instalables. El SHA-256 de publicación de `main.js` es `6e85b7ac53f5d186074c3f3551c6f86162867334755720c33950db7cb51639f3`. Tras la validación nativa se incorporaron el comentario de licencias y la corrección de copia de PNG desde una ruta abreviada de Windows, cubierta por regresión y smoke de salida. |
| Contratos conservados | Nota dorada byte por byte; tipos estrictos; ciclo de vida de vistas y concurrencia PNG cubiertos por la suite |
| Menú contextual y rutas relativas | Reproducción sintética: `attachments:book.pdf` no se resuelve y «Encontrar local» queda desactivado. Soporte de carpeta base fuera del alcance; limitación en changelog y guía |
| Instalación y recarga en Obsidian | Windows, Obsidian 1.15.0 y 1.15.1. La actualización desde el candidato local anterior conservó los ajustes migrados. La reinstalación con los tres archivos recuperó los ajustes iniciales, abrió la vista y conservó las notas de prueba. |
| Geometría del menú Seleccionados | 24 casos correctos en Chromium aislado con el panel real, CSS y 200 ítems sintéticos: anchos 260/420, alturas máximas 180/360, inicio/mitad/final. Buscador y botón visibles; solo se desplaza la lista. Esta prueba no certifica temas ni integración en Obsidian |
| Controles de plantillas | En ambas versiones se verificaron siete listas, rutas completas en ajustes, nombre corto en el panel, elección, renombrado y retirada de la plantilla activa. La vista volvió a la plantilla incluida. La suite cubre también includes, alias y persistencia entre vistas. |
| Explorador y distribución | Cuatro casos correctos en Chromium aislado con CSS de Obsidian: modal de ancho 280/760 y temas claro/oscuro. Biblioteca de 1000 ítems, selección del último por scroll, ancho y puntos suspensivos, foco/clic/escritura en buscador y selector de visualización al extremo derecho de la barra. No equivale a integración real en Obsidian |
| Interfaz nativa de Obsidian | Ambas versiones pasaron cinco condiciones largas, selección, ancho reducido y temas claro/oscuro. En el Explorador se recorrió la lista de 620 ítems, se escribió la búsqueda del ítem 619, se seleccionó y se cerró con Escape. El flotante quedó dentro del ancho disponible. |
| Tarjetas de Resultados | En Obsidian 1.15.1 se midieron las ediciones de la plantilla activa y de una ajena, el crecimiento del DOM y el heap JavaScript tras recolección hasta 1000 tarjetas. [Protocolo y mediciones](desarrollo.md#medición-de-las-tarjetas-de-resultados). |
| Conexión real con Zotero | «Probar conexión» y sondeo desde la fuente de producción correctos; el transporte definitivo Node HTTP fue comprobado con Zotero real y no sigue redirecciones contra `http://localhost:23119/api/`, API v3. Sin cargar índice, abrir vista de biblioteca ni crear caché real en la bóveda sintética |
| Datos y salidas | En ambas versiones, el fixture de 11 740 entidades cargó 620 ítems y la sincronización posterior devolvió «sin cambios». Dos notas con el mismo nombre conservaron el contenido de la primera. Los cinco smoke amplían las comprobaciones del bundle. |
| CI de Windows en GitHub | Consultar las comprobaciones del último commit en el [PR #1](https://github.com/KNDaniel/Zotero-Library/pull/1/checks). |
| Publicación y comunidad | Pendiente: revisión comunitaria, acceso al código, adjuntos y atestaciones disponibles. Rama subida para revisión; publicación pendiente |

Los cuatro registros del plugin revisados tras la actualización y la reinstalación quedaron sin entradas de error. El [plan de mantenimiento](superpowers/plans/2026-12-10-mantenimiento.md) identifica el bundle por SHA-256 y recoge los pendientes de rendimiento e integración.
