# Preparar y verificar una versión

Esta lista describe el proceso vigente. El candidato local es 0.9.13, derivado de 0.9.12 con cambios de desarrollo incorporados; no asumir que coincide con los artefactos publicados bajo ese número.

## Preparar el candidato

Usa Node.js y pnpm fijados en `.nvmrc` y `package.json`. Sigue [la guía de desarrollo](desarrollo.md): instalación congelada, `pnpm run check`, build, cinco smoke y preparación/verificación del paquete.

El candidato contiene solo `main.js`, `manifest.json` y `styles.css`. El código compilado se genera desde `src/`. [CHANGELOG.md](../CHANGELOG.md) se mantiene como nota breve actual porque lo exige el verificador.

El tag debe ser exactamente la versión estable `x.y.z` de `package.json` y `manifest.json`, sin prefijo `v`. Obsidian obtiene los tres adjuntos individuales del release que coincide con ese tag. Los archivos de Actions son candidatos de revisión; el workflow no crea releases automáticamente.

## Puertas antes de publicar

- [ ] Resolver los pendientes de [las especificaciones](especificaciones.md) que afecten a la versión.
- [ ] Cerrar las regresiones del [plan de estabilización](superpowers/plans/2026-12-09-estabilizacion.md), especialmente identidad del origen e integridad de las descargas.
- [x] Definir la siguiente versión SemVer y mantenerla igual en `package.json` y `manifest.json`.
- [x] Instalar con el lockfile congelado y pasar tipos, toda la suite, build y cinco smoke sobre la fuente exacta.
- [x] Confirmar un build determinista y que el paquete solo contiene los tres archivos instalables.
- [x] Instalar, actualizar y reinstalar el candidato en una bóveda sintética; comprobar conexión, consulta, selección, plantillas, salidas y disposición visual.
- [x] Mantener README, especificaciones, guías y metadatos acordes con el código. Describir los cambios que se van a publicar sin reintroducir informes antiguos.
- [ ] Ejecutar la revisión del directorio comunitario sobre el commit que se publicará y resolver o justificar sus resultados.
- [ ] Comprobar CI en Windows, macOS y Linux sobre el commit que se publicará. Cuando se habiliten atestaciones, verificar las de cada artefacto; los hashes de los adjuntos publicados deben coincidir con los del candidato verificado.
- [ ] Confirmar acceso al código y al release antes de la distribución comunitaria. La fuente se prepara en un repositorio privado; cambiar su visibilidad requiere una decisión expresa del titular.
- [ ] Conservar MIT y los [avisos de terceros](../THIRD-PARTY-NOTICES.md); no incluir bóvedas, cachés, registros ni datos personales.

La preparación de esta carpeta no publica, no ejecuta CI remoto y no certifica el estado actual de la revisión comunitaria. La revisión de publicación debe repetirse para la siguiente versión.

Las atestaciones se ejecutan para tags de repositorios públicos. En un repositorio privado solo se habilitan con la variable de Actions `ENABLE_PRIVATE_ATTESTATIONS=true` después de confirmar un plan compatible. GitHub exige Enterprise Cloud para atestaciones privadas; omitir ese job no equivale a tener artefactos atestados. Consulta la [disponibilidad oficial](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations).

Consulta [la publicación oficial de Obsidian](https://docs.obsidian.md/Plugins/Releasing/Submit%20your%20plugin) y el [esquema del manifiesto](https://docs.obsidian.md/Reference/Manifest) antes de cada release. Si se mantiene `versions.json`, añadir únicamente correspondencias verificadas entre versiones del plugin y de Obsidian; no inventar un historial a partir de esta base local.

## Matriz vigente del candidato 0.9.13

Comprobación del 9 de diciembre de 2026 en Windows, Node.js 26.13.1 y pnpm 12.18.0. Los datos son exclusivamente sintéticos.

| Ámbito | Evidencia y estado |
| --- | --- |
| Instalación de dependencias | Lockfile congelado correcto; sin cambios de dependencias |
| Tipos y regresiones | `pnpm run check` correcto: 552 pruebas en 34 archivos; identidades, descargas parciales, salidas canceladas, campos traducidos, recuperación, renders y menú seleccionados |
| Bundle y candidato | Dos builds con igual SHA-256; cinco smoke correctos; prepare/verify correctos; solo tres archivos instalables |
| Contratos conservados | Nota dorada byte por byte; tipos estrictos; ciclo de vida de vistas y concurrencia PNG cubiertos por la suite |
| Menú contextual y rutas relativas | Reproducción sintética: `attachments:book.pdf` no se resuelve y «Encontrar local» queda desactivado. Soporte de carpeta base fuera del alcance; limitación en changelog y guía |
| Instalación/actualización/reinstalación en Obsidian | Correctas en Obsidian 1.15.1 para Windows, perfil y bóveda aislados: base 0.9.12 local → 0.9.13; reinstalación de los tres archivos y recarga, conservando dos notas sintéticas; una vista y tres paneles, sin errores capturados |
| Interfaz real | Capturas y DOM en Windows: temas claro/oscuro, viewport 1600 y 950 px (vista de 1256 y 606 px), cuatro condiciones largas, título de 855 caracteres con elipsis, navegación Tab hasta el botón de quitar condición. No es una auditoría completa de teclado o accesibilidad |
| Datos y salidas en Obsidian | Fallo y recuperación en la misma vista; cambio a otro origen con claves propias; búsqueda por sugerencia canónica; dos notas sin sobrescritura; renombrado y eliminación del seleccionado con menú abierto, búsqueda y foco conservados; carrera «Mostrar más» con 60 tarjetas y cero cuerpos vacíos. Caché y copia de imágenes desactivadas |
| Windows, macOS y Linux en GitHub | Pendiente de subir la rama y comprobar CI remoto; Node en Windows y jsdom no certifican los demás sistemas |
| Publicación y comunidad | Pendiente: revisión comunitaria, acceso al código, adjuntos y atestaciones disponibles. Sin push, tag ni release |

Para ampliar o repetir la validación real, abre únicamente una bóveda sintética y sigue el ciclo de recarga, errores, DOM y captura de [la guía de desarrollo](desarrollo.md). La revisión independiente de toda la rama se completó; sus diez hallazgos importantes tienen regresiones que fallaron antes de corregirse y pasan ahora. Quedan aplazados tres detalles menores: etiqueta homónima al reconstruir una condición, aviso de errores en algunos comandos con conexión inválida y comentario interno del contador O. No reutilices una bóveda o caché personal.
