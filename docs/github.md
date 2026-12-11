# Continuar el desarrollo en GitHub

## Estado comprobado y recomendación

Comprobación del 10 de diciembre de 2026. El destino es [KNDaniel/Zotero-Library](https://github.com/KNDaniel/Zotero-Library), que sigue siendo privado. La consulta remota confirma una sola rama, `main`, en `9eb5c2d6ca9ae4a1e8f016371a58e5b90a2d0246`; su raíz contiene únicamente `README.md`. [Actions](https://github.com/KNDaniel/Zotero-Library/actions) no tiene ejecuciones y [Releases](https://github.com/KNDaniel/Zotero-Library/releases) no tiene versiones. El código desarrollado todavía está en la rama local `fix/stabilization`, que incorpora la preparación de GitHub como ancestro.

El candidato local 0.9.13 incluye las mejoras de plantillas y paneles. El mensaje de las listas vacías es «Sin plantillas personalizadas»; los cinco formatos incluidos de enlaces continúan disponibles. La suite tiene 599 pruebas en 37 archivos. El smoke de notas duplicadas fija explícitamente el nombre que se intenta repetir, para probar la no sobrescritura también cuando cambia el minuto entre acciones. La evidencia y las limitaciones de validación se mantienen en [la matriz de publicación](lista-release.md), que diferencia pruebas automatizadas, Chromium aislado y Obsidian nativo.

La preparación incluye fuente, fixtures sintéticos, documentación, licencia MIT, avisos de terceros, normas de contribución y CI. `node_modules/`, `.pnpm-store/`, `main.js`, `dist/`, cachés, registros y configuración de bóvedas quedan fuera de Git. La captura incluida conserva la autorización documentada en el README.

## Prioridades para continuar

La revisión de código y las tareas concretas están en el [plan de mantenimiento](superpowers/plans/2026-12-10-mantenimiento.md).

| Prioridad | Trabajo recomendado | Criterio de cierre |
| --- | --- | --- |
| P0 | Completar la validación nativa del candidato en una bóveda sintética. Verificar instalación, actualización y reinstalación; siete listas de plantillas; elección/retirada/renombrado; reapertura; Explorer con más de 200 ítems; ratón, teclado, temas y ancho reducido; salidas sin sobrescritura. | Recorridos completos sin errores capturados y matriz actualizada con lo realmente probado. La CLI debe apuntar a esa bóveda antes de ejecutar acciones. |
| P0 | Probar la versión mínima declarada, Obsidian `1.15.0`, además de la versión de escritorio usada para validar. | `minAppVersion` respaldado por pruebas nativas; si falla, corregir el uso de API o proponer elevar el mínimo. [Requisito oficial](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins). |
| P1 | Subir `fix/stabilization` y abrir un PR en borrador hacia `main`, cuando se autorice la subida. | Fuente y documentación en GitHub; `compatibility` en Windows/macOS/Linux y `verify` aprobados sobre el mismo commit. El push a esta rama por sí solo no activa el workflow actual; el PR sí. |
| P1 | Cerrar los cuatro detalles menores identificados. | Etiquetas `issue`/`number` desambiguadas al reconstruir condiciones; aviso visible de biblioteca inválida en comandos; comentario del contador O coherente; raíz `/api/` del mock coherente con el diagnóstico. Reproducir los defectos funcionales antes de corregirlos. |
| P2 | Preparar la primera distribución comunitaria después de validar e integrar. | Fuente accesible, manifiesto correcto en la rama predeterminada, revisión del directorio atendida y release con tag igual a la versión y los tres adjuntos verificados. [Proceso oficial](https://docs.obsidian.md/Plugins/Releasing/Submit%20your%20plugin). |
| P2 | Reevaluar la virtualización con desplazamientos prolongados. | Usar la [medición reproducible de Resultados](desarrollo.md#medición-de-las-tarjetas-de-resultados) y ampliar el recorrido si crece el número de tarjetas montadas durante el uso habitual. |

Para las pruebas nativas, utiliza exclusivamente datos de prueba y la API fija `http://localhost:23119/api/`. Si se utiliza el servidor de fixtures, Zotero debe estar cerrado para que no haya conflicto de puerto. No trasladar cachés ni metadatos privados a la bóveda sintética. El mock de diagnóstico debe alinearse antes de utilizar su raíz como prueba de conexión.

La siguiente entrega recomendable es **validación nativa y PR con CI aprobado**. La publicación queda después de esa entrega. Las capacidades de protección de ramas y atestaciones se comprueban en el repositorio y plan contratados antes de configurarlas.

## Subir la rama preparada

Revisa primero `git status`, `git diff --stat origin/main...HEAD` y el destino de `git remote -v`. Una vez autorizada la subida de la rama de desarrollo:

```powershell
git push -u origin fix/stabilization
```

Abre un PR en borrador hacia `main` y espera los resultados remotos. Esta rama incluye la preparación de `chore/github-readiness`; un único PR puede revisar el conjunto. Una separación en dos PR solo es necesaria si facilita la revisión acordada. No uses `push --force` ni reemplaces el commit inicial. La subida incorpora código para desarrollo; no crea un tag ni un release.

## Configurar el repositorio

Después de la primera ejecución remota:

- Mantén los permisos predeterminados de Actions en lectura. El job de atestación solicita sus permisos adicionales por separado.
- Exige PR y las comprobaciones `compatibility (ubuntu-latest)`, `compatibility (windows-latest)`, `compatibility (macos-latest)` y `verify` para integrar a `main`, cuando el plan del repositorio permita esa protección. Evita pushes forzados y borrado de `main`.
- `.github/CODEOWNERS` identifica al mantenedor. Si trabaja solo, la ausencia de otro revisor no debe resolverse con una aprobación propia ficticia; usa revisión independiente del cambio y deja claro el proceso que puede exigirse en GitHub.
- Comprueba qué funciones están disponibles en el repositorio privado antes de exigir revisiones, protección de ramas o atestaciones. Conserva las comprobaciones locales y la revisión aunque una restricción no pueda automatizarse.
- Habilita avisos de dependencias y un canal privado de vulnerabilidades si están disponibles. Las actualizaciones se revisan y no se integran automáticamente.

Los cambios de administración remota se realizan después de revisar sus efectos; no se configuran al preparar los archivos locales.

## Flujo de cada corrección

Tras integrar la preparación, crea una rama desde `main`, sigue una tarea de los planes de [estabilización](superpowers/plans/2026-12-09-estabilizacion.md) o de [plantillas y paneles](superpowers/plans/2026-12-09-plantillas-y-paneles.md), añade su regresión y abre un PR. [CONTRIBUTING.md](../CONTRIBUTING.md) describe los comandos y el contenido esperado de la revisión. Actualiza las especificaciones y el plan al cerrar la tarea; no acumules informes de cada sesión.

CI ejecuta tipos, suite, build y los cinco smoke en tres sistemas. El job `verify` comprueba determinismo, valida el paquete y conserva un candidato durante 14 días. Su aceptación no certifica la integración visual de Obsidian. El job `attest` solo actúa sobre tags cuando esté disponible y habilitado; no publica adjuntos de releases.

## Distribuir una versión

Completa [la lista de publicación](lista-release.md) después de las correcciones y las pruebas manuales. El repositorio y los adjuntos deben ser accesibles para distribuir a la comunidad. Mantener el desarrollo privado y hacerlo público son decisiones distintas; esta preparación conserva su visibilidad.

El tag coincide con `package.json` y `manifest.json`, sin prefijo `v`. Adjunta al release los tres archivos verificados. No uses la creación de un tag como sustituto de la revisión del candidato.
