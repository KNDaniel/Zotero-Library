# Preparar y verificar una versión

La versión **0.9.16** incorpora ocho correcciones de interfaz: marcas, guardado al cerrar, grupos, foco, tamaño de listas, teclado, búsqueda sin tildes y paneles estrechos. Los releases y el código fuente se mantienen en [KNDaniel/Zotero-Library](https://github.com/KNDaniel/Zotero-Library). [Ficha en Obsidian Community Plugins](https://community.obsidian.md/plugins/zotero-library).

## Preparar el candidato

1. Revisa los pendientes que afecten a la versión en [las especificaciones](especificaciones.md). Actualiza la documentación, el changelog y los metadatos. La versión estable `x.y.z` debe coincidir en `package.json` y `manifest.json`. Actualiza `versions.json` con el mínimo de Obsidian verificado.
2. Usa las versiones de Node.js y pnpm fijadas por el proyecto. Realiza la instalación congelada y ejecuta `pnpm run check`, el build y los cinco smoke. Prepara y verifica el paquete siguiendo [la guía de desarrollo](desarrollo.md).
3. Comprueba en Windows la instalación, la actualización y los recorridos afectados en una bóveda sintética. Confirma que los adjuntos coinciden con el candidato y conserva la licencia MIT y los avisos de terceros.
4. Integra el PR en `main` tras pasar las comprobaciones. GitHub Actions valida el paquete de CI y ejecuta la atestación cuando corresponde.

## Publicar una actualización

1. Crea el release de GitHub con el tag exacto de la versión, sin prefijo `v`, y con las notas de [CHANGELOG.md](../CHANGELOG.md). Adjunta `main.js`, `manifest.json` y `styles.css` como archivos independientes.
2. Descarga los tres adjuntos sin iniciar sesión y comprueba sus SHA-256 contra el candidato. Revisa el CI y la atestación del tag. El release solo incluye los tres adjuntos instalables.
3. Verifica en el panel del directorio que se detectó la versión y que terminó su análisis. Si la actualización aún no aparece, usa **Check for new releases** en la ficha. Confirma que la ficha pública muestra la versión actual. [Gestión de la ficha](https://docs.obsidian.md/community-directory/manage-entry).

## Validación de 0.9.16

Validación del 11 de diciembre de 2026 en Windows con Node.js 26.13.1 y pnpm 12.18.0. Pasaron la instalación con lockfile congelado, tipos y 631 pruebas en 39 archivos, dos builds deterministas, los cinco smoke y la preparación/verificación del candidato. La nota dorada coincidió byte por byte. No se cambiaron dependencias.

- En Obsidian 1.15.1, `vault-pruebas` actualizó la copia anterior a 0.9.16, conservó sus ajustes y archivos y abrió una vista sana. Los tres archivos instalados coincidieron por SHA-256 con el candidato.
- El mismo JavaScript y CSS de este candidato pasaron 15 comprobaciones en esa instancia: marcas repetidas, cierre inmediato, grupos, foco con Espacio, crecimiento de la lista, búsqueda sin tildes, Escape, elección en el Explorador y retirada individual con teclado, diseño estrecho y restauración del estado. Se probaron Minimal claro/oscuro y el tema predeterminado, con viewport de 280 a 1280 px. La versión cambia en el manifiesto; el código ejecutable y los estilos son los ya comprobados.
- No se registraron errores de JavaScript en la validación nativa. Los smoke y las pruebas automatizadas usan fixtures propios; no se copiaron datos ni cachés reales.

| Adjunto | Bytes | SHA-256 |
| --- | ---: | --- |
| `main.js` | 338506 | `bc7036240489183aa391ef3ff0e036114363da4696f21a27caf94e762677a6f9` |
| `manifest.json` | 327 | `9f086775f41afcf1c58bce3bc8e5dd66af88bc4a72d45a463aa58beeed5d5a8d` |
| `styles.css` | 22776 | `572d8b30471a08af03f19cf18dac3232cb106b31cd8d879110e0913d31955225` |

El candidato se genera en `dist/zotero-library-0.9.16/`. La publicación usa el [release 0.9.16](https://github.com/KNDaniel/Zotero-Library/releases/tag/0.9.16). El CI y la atestación se ejecutan sobre el tag exacto; los adjuntos públicos se descargan sin autenticación y se comparan con esta tabla. El [análisis del directorio](https://community.obsidian.md/account/plugins/zotero-library) terminó para el commit `8637ecb` y la ficha pública señala 0.9.16 como versión actual. El scorecard informa compilación reproducible byte por byte para `main.js`, atestaciones válidas para `main.js` y `styles.css`, y ninguna dependencia vulnerable detectada. También mantiene una advertencia por uso de `fs` para acceso fuera de la API de bóveda y recomendaciones por acceso al portapapeles y ejecución dinámica de plantillas Nunjucks; corresponden a capacidades presentes en el producto y no fueron parte de las ocho correcciones de UI de esta versión. El análisis declara aprobadas la lectura y escritura de archivos de bóveda.

## Validación de 0.9.15

Validación del 11 de diciembre de 2026 en Windows con Node.js 26.13.1 y pnpm 12.18.0. Pasaron la instalación con lockfile congelado, 620 pruebas en 39 archivos y los cinco recorridos de humo. Dos builds produjeron el mismo `main.js`. La nota de referencia coincidió byte por byte.

- En Obsidian 1.15.0, el ensayo aislado actualizó 0.9.14 a 0.9.15 con los tres adjuntos del candidato. Conservó los ajustes, una plantilla personalizada y una nota. Cargó 250 ítems, una anotación y 101 colecciones por páginas y guardó la caché con datos sintéticos. El ensayo final bloqueó las peticiones HTTP reales.
- El `main.js` del candidato coincide por SHA-256 con el probado en `vault-pruebas` sobre Obsidian 1.15.1. La primera carga de la biblioteca real tardó 55,6 segundos en 123 peticiones y guardó una nueva caché comprimida.

| Adjunto | Bytes | SHA-256 |
| --- | ---: | --- |
| `main.js` | 334344 | `dc58541edc8b2cac7630bb4a3242d22a963b115054918b93a970ae453fb58e2e` |
| `manifest.json` | 327 | `4318e6811351ed509109258743120ba4d2386e8fc2896e766200390c5e9c9daf` |
| `styles.css` | 21936 | `c1099df7b9ccc9e65149cb3e0fc0f440d7b3b2848cdb50a409c107309174c450` |

El [release público 0.9.15](https://github.com/KNDaniel/Zotero-Library/releases/tag/0.9.15) contiene los tres adjuntos con los tamaños y SHA-256 de la tabla. La copia instalable local se genera en `dist/zotero-library-0.9.15/` con los comandos de la guía de desarrollo. La versión está disponible en Obsidian Community Plugins; su [ficha pública](https://community.obsidian.md/plugins/zotero-library#scorecard) recoge el análisis del directorio. Para cada actualización se vuelven a comprobar el CI del tag, los adjuntos y el análisis.

## Validación de 0.9.14

Validación del 11 de diciembre de 2026 en Windows con Node.js 26.13.1 y pnpm 12.18.0. Instalación con lockfile congelado, 620 pruebas en 39 archivos, dos compilaciones idénticas y cinco pruebas de humo correctas. La nota de referencia en español coincidió byte por byte.

- **Obsidian 1.15.0:** actualización desde 0.9.13 en español. Se conservaron una nota preexistente, la plantilla personalizada y su selección en los ajustes.
- **Obsidian 1.15.1:** instalación limpia en inglés. En ambos perfiles se comprobaron la paleta de comandos, los tres paneles, la búsqueda por título, las tarjetas, la exportación a una nota y el Explorador de datos con la API local sintética. Las copias instaladas tuvieron los mismos hashes que el candidato.

| Adjunto | Bytes | SHA-256 |
| --- | ---: | --- |
| `main.js` | 334754 | `98c280dcf4a3e03f65a7a67240beef9be637900afa0097ec3e883223879db979` |
| `manifest.json` | 327 | `a44e28c05c8a40f5ff889b64292d39c66041781d08ce0c766f786fccb1206a85` |
| `styles.css` | 21936 | `c1099df7b9ccc9e65149cb3e0fc0f440d7b3b2848cdb50a409c107309174c450` |

El [CI de Windows del tag](https://github.com/KNDaniel/Zotero-Library/actions/runs/48915895907) pasó y los tres [adjuntos públicos](https://github.com/KNDaniel/Zotero-Library/releases/tag/0.9.14) coincidieron con los hashes locales. Obsidian publicó 0.9.14 con siete controles aprobados, una advertencia por acceso directo a archivos y dos recomendaciones sobre el portapapeles y Nunjucks. [Resultado en el directorio](https://community.obsidian.md/plugins/zotero-library#scorecard).

## Validación de 0.9.13

Validación local del 11 de diciembre de 2026 en Windows con Node.js 26.13.1 y pnpm 12.18.0. Las pruebas que cargaron bibliotecas usaron fixtures sintéticos.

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
| CI de Windows en GitHub | `compatibility (windows-latest)`, `verify` y `attest` pasaron en el tag `0.9.13`. [Ejecución del tag](https://github.com/KNDaniel/Zotero-Library/actions/runs/48870040789). |
| Distribución y revisión comunitaria | [Release público](https://github.com/KNDaniel/Zotero-Library/releases/tag/0.9.13) y [ficha pública de Obsidian](https://community.obsidian.md/plugins/zotero-library). Los tres adjuntos coincidieron con los hashes verificados. Obsidian reprodujo `main.js` byte por byte y verificó las atestaciones de `main.js` y `styles.css`. |

El análisis de Obsidian registró seis comprobaciones aprobadas, dos advertencias y dos recomendaciones. Las advertencias se refieren al acceso directo a archivos y a una aserción de tipo redundante en `src/filter/fields.ts`. Las recomendaciones se refieren a la escritura en el portapapeles y a la compilación dinámica de plantillas Nunjucks. [Ficha y análisis](https://community.obsidian.md/plugins/zotero-library#scorecard).
