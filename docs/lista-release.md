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
- [ ] Instalar, actualizar y reinstalar el candidato en una bóveda sintética; comprobar conexión, consulta, selección, plantillas, salidas y disposición visual.
- [x] Mantener README, especificaciones, guías y metadatos acordes con el código. Describir los cambios que se van a publicar sin reintroducir informes antiguos.
- [ ] Ejecutar la revisión del directorio comunitario sobre el commit que se publicará y resolver o justificar sus resultados.
- [ ] Comprobar CI en Windows, macOS y Linux sobre el commit que se publicará. Cuando se habiliten atestaciones, verificar las de cada artefacto; los hashes de los adjuntos publicados deben coincidir con los del candidato verificado.
- [ ] Confirmar acceso al código y al release antes de la distribución comunitaria. La fuente se prepara en un repositorio privado; cambiar su visibilidad requiere una decisión expresa del titular.
- [ ] Conservar MIT y los [avisos de terceros](../THIRD-PARTY-NOTICES.md); no incluir bóvedas, cachés, registros ni datos personales.

La preparación de esta carpeta no publica, no ejecuta CI remoto y no certifica el estado actual de la revisión comunitaria. La revisión de publicación debe repetirse para la siguiente versión.

Las atestaciones se ejecutan para tags de repositorios públicos. En un repositorio privado solo se habilitan con la variable de Actions `ENABLE_PRIVATE_ATTESTATIONS=true` después de confirmar un plan compatible. GitHub exige Enterprise Cloud para atestaciones privadas; omitir ese job no equivale a tener artefactos atestados. Consulta la [disponibilidad oficial](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations).

Consulta [la publicación oficial de Obsidian](https://docs.obsidian.md/Plugins/Releasing/Submit%20your%20plugin) y el [esquema del manifiesto](https://docs.obsidian.md/Reference/Manifest) antes de cada release. Si se mantiene `versions.json`, añadir únicamente correspondencias verificadas entre versiones del plugin y de Obsidian; no inventar un historial a partir de esta base local.

## Matriz vigente del candidato 0.9.13

Comprobación del 10 de diciembre de 2026 en Windows, Node.js 26.13.1 y pnpm 12.18.0. Los datos son exclusivamente sintéticos.

| Ámbito | Evidencia y estado |
| --- | --- |
| Instalación de dependencias | Lockfile congelado correcto; sin cambios de dependencias |
| Tipos y regresiones | `pnpm run check` correcto: 599 pruebas en 37 archivos; identidades, descargas parciales, salidas canceladas, campos traducidos, recuperación, renders, orden de campos, menú seleccionados y selección de plantillas |
| Bundle y candidato | Dos builds con igual SHA-256; cinco smoke correctos; prepare/verify correctos; solo tres archivos instalables |
| Contratos conservados | Nota dorada byte por byte; tipos estrictos; ciclo de vida de vistas y concurrencia PNG cubiertos por la suite |
| Menú contextual y rutas relativas | Reproducción sintética: `attachments:book.pdf` no se resuelve y «Encontrar local» queda desactivado. Soporte de carpeta base fuera del alcance; limitación en changelog y guía |
| Instalación y recarga en Obsidian | Pendiente repetir con el bundle actual. Perfil y bóveda sintéticos preparados; no se utilizaron bóvedas personales para validar los controles nuevos |
| Geometría del menú Seleccionados | 24 casos correctos en Chromium aislado con el panel real, CSS y 200 ítems sintéticos: anchos 260/420, alturas máximas 180/360, inicio/mitad/final. Buscador y botón visibles; solo se desplaza la lista. Esta prueba no certifica temas ni integración en Obsidian |
| Controles de plantillas | Regresiones jsdom: siete listas por función, carpeta anidada, foco/cursor, selectores de vista abierta, includes entre carpetas, retirada persistida, identidad exacta de rutas, alias, eventos de archivos y estado guardado con dos vistas. Pendiente repetir la interacción con el bundle actual en Obsidian; la CLI disponible apunta a otra instancia y no se usó su bóveda |
| Explorador y distribución | Cuatro casos correctos en Chromium aislado con CSS de Obsidian: modal de ancho 280/760 y temas claro/oscuro. Biblioteca de 1000 ítems, selección del último por scroll, ancho y puntos suspensivos, foco/clic/escritura en buscador y selector de visualización al extremo derecho de la barra. No equivale a integración real en Obsidian |
| Interfaz nativa de Obsidian | Pendiente comprobar los controles nuevos y los recorridos completos de biblioteca, ancho reducido, condiciones largas, teclado y temas con fixtures. La geometría aislada con CSS de Obsidian no sustituye esta comprobación |
| Tarjetas de Resultados | Medición en Obsidian 1.15.1 para Windows, con biblioteca y plantillas en memoria, Markdown nativo y perfil exclusivo. Cubre filtros, cambio de orden, carga progresiva y paginación hacia ambos lados. [Método y resultados](desarrollo.md#medición-de-las-tarjetas-de-resultados). |
| Conexión real con Zotero | «Probar conexión» y sondeo desde la fuente de producción correctos; el transporte definitivo Node HTTP fue comprobado con Zotero real y no sigue redirecciones contra `http://localhost:23119/api/`, API v3. Sin cargar índice, abrir vista de biblioteca ni crear caché real en la bóveda sintética |
| Datos y salidas | Cinco smoke del bundle y regresiones con fixtures correctos: separación por biblioteca, recuperación, búsquedas, salidas, no sobrescritura y flotantes. No equivalen a repetir esos recorridos completos en la instalación real de este candidato |
| Windows, macOS y Linux en GitHub | Pendiente de subir la rama y comprobar CI remoto; Node en Windows y jsdom no certifican los demás sistemas |
| Publicación y comunidad | Pendiente: revisión comunitaria, acceso al código, adjuntos y atestaciones disponibles. Sin push, tag ni release |

Para ampliar o repetir la validación real, abre únicamente una bóveda sintética y sigue el ciclo de recarga, errores, DOM y captura de [la guía de desarrollo](desarrollo.md). Las revisiones independientes se cerraron tras corregir los hallazgos importantes con regresiones que fallaron antes de corregirse y pasan ahora. Quedan aplazados cuatro detalles menores: etiqueta homónima al reconstruir una condición, aviso de errores en algunos comandos con biblioteca inválida, comentario interno del contador O y respuesta 404 del mock funcional en su raíz `/api/` (el recurso de biblioteca funciona; no afecta a Zotero real). No reutilices una bóveda o caché personal.
