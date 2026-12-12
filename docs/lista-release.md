# Preparar y verificar una versión

La versión publicada es **0.9.13**. El candidato **0.9.14** añade la interfaz en inglés. Los releases y el código fuente se mantienen en [KNDaniel/Zotero-Library](https://github.com/KNDaniel/Zotero-Library). [Ficha en Obsidian Community Plugins](https://community.obsidian.md/plugins/zotero-library).

## Preparar el candidato

1. Revisa los pendientes que afecten a la versión en [las especificaciones](especificaciones.md). Actualiza la documentación, el changelog y los metadatos. La versión estable `x.y.z` debe coincidir en `package.json` y `manifest.json`. Actualiza `versions.json` con el mínimo de Obsidian verificado.
2. Usa las versiones de Node.js y pnpm fijadas por el proyecto. Realiza la instalación congelada y ejecuta `pnpm run check`, el build y los cinco smoke. Prepara y verifica el paquete siguiendo [la guía de desarrollo](desarrollo.md).
3. Comprueba en Windows la instalación, la actualización y los recorridos afectados en una bóveda sintética. Confirma que los adjuntos coinciden con el candidato y conserva la licencia MIT y los avisos de terceros.
4. Integra el PR en `main` tras pasar las comprobaciones. GitHub Actions valida el paquete de CI y ejecuta la atestación cuando corresponde.

## Publicar una actualización

1. Crea el release de GitHub con el tag exacto de la versión, sin prefijo `v`, y con las notas de [CHANGELOG.md](../CHANGELOG.md). Adjunta `main.js`, `manifest.json` y `styles.css` como archivos independientes.
2. Descarga los tres adjuntos sin iniciar sesión y comprueba sus SHA-256 contra el candidato. Revisa el CI y la atestación del tag. El release solo incluye los tres adjuntos instalables.
3. Verifica en el panel del directorio que se detectó la versión y que terminó su análisis. Si la actualización aún no aparece, usa **Check for new releases** en la ficha. Confirma que la ficha pública muestra la versión actual. [Gestión de la ficha](https://docs.obsidian.md/community-directory/manage-entry).

## Candidato 0.9.14

Validación del 11 de diciembre de 2026 en Windows con Node.js 26.13.1 y pnpm 12.18.0. Instalación con lockfile congelado, 620 pruebas en 39 archivos, dos compilaciones idénticas y cinco pruebas de humo correctas. La nota de referencia en español coincidió byte por byte.

- **Obsidian 1.15.0:** actualización desde 0.9.13 en español. Se conservaron una nota preexistente, la plantilla personalizada y su selección en los ajustes.
- **Obsidian 1.15.1:** instalación limpia en inglés. En ambos perfiles se comprobaron la paleta de comandos, los tres paneles, la búsqueda por título, las tarjetas, la exportación a una nota y el Explorador de datos con la API local sintética. Las copias instaladas tuvieron los mismos hashes que el candidato.

| Adjunto | Bytes | SHA-256 |
| --- | ---: | --- |
| `main.js` | 334754 | `98c280dcf4a3e03f65a7a67240beef9be637900afa0097ec3e883223879db979` |
| `manifest.json` | 327 | `a44e28c05c8a40f5ff889b64292d39c66041781d08ce0c766f786fccb1206a85` |
| `styles.css` | 21936 | `c1099df7b9ccc9e65149cb3e0fc0f440d7b3b2848cdb50a409c107309174c450` |

El candidato local está en `dist/zotero-library-0.9.14/`. La ejecución del CI del tag, los adjuntos públicos y el análisis de Obsidian se comprueban al publicar.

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
