# Continuar el desarrollo en GitHub

## Estado de la incorporación

El destino de los metadatos es [KNDaniel/Zotero-Library](https://github.com/KNDaniel/Zotero-Library), un repositorio privado. Su `main` contiene el README inicial; Git local conserva ese historial como padre de la rama `chore/github-readiness`. La rama `fix/stabilization` continúa desde esa preparación y contiene el candidato local 0.9.13, derivado de 0.9.12 local; no se ha subido ni publicado.

La preparación incluye fuente, fixtures sintéticos, documentación, licencias, normas de contribución y workflow. `node_modules/`, `.pnpm-store/`, `main.js`, `dist/`, cachés, registros y configuración de bóvedas quedan fuera de Git. La captura incluida conserva la autorización documentada en el README.

## Subir la rama preparada

Revisa primero `git status`, `git diff --stat origin/main...HEAD` y el destino de `git remote -v`. Una vez autorizada la subida:

```powershell
git push -u origin chore/github-readiness
```

Para subir también las correcciones, revisa y sube `fix/stabilization` con autorización. Incluye la preparación de GitHub como ancestro; puede revisarse en un único PR hacia `main` o después de integrar primero la preparación.

Abre un PR hacia `main` y espera los resultados remotos. No uses `push --force` ni reemplaces el commit inicial. Este push incorpora código para desarrollo; no crea un tag ni un release.

## Configurar el repositorio

Después de la primera ejecución remota:

- Mantén los permisos predeterminados de Actions en lectura. El job de atestación solicita sus permisos adicionales por separado.
- Exige PR y las comprobaciones `compatibility (ubuntu-latest)`, `compatibility (windows-latest)`, `compatibility (macos-latest)` y `verify` para integrar a `main`, cuando el plan del repositorio permita esa protección. Evita pushes forzados y borrado de `main`.
- `.github/CODEOWNERS` identifica al mantenedor. Si trabaja solo, la ausencia de otro revisor no debe resolverse con una aprobación propia ficticia; usa revisión independiente del cambio y deja claro el proceso que puede exigirse en GitHub.
- Comprueba qué funciones están disponibles en el repositorio privado antes de exigir revisiones, protección de ramas o atestaciones. Conserva las comprobaciones locales y la revisión aunque una restricción no pueda automatizarse.
- Habilita avisos de dependencias y un canal privado de vulnerabilidades si están disponibles. Las actualizaciones se revisan y no se integran automáticamente.

Los cambios de administración remota se realizan después de revisar sus efectos; no se configuran al preparar los archivos locales.

## Flujo de cada corrección

Tras integrar la preparación, crea una rama desde `main`, sigue una tarea del [plan activo](superpowers/plans/2026-12-09-estabilizacion.md), añade su regresión y abre un PR. [CONTRIBUTING.md](../CONTRIBUTING.md) describe los comandos y el contenido esperado de la revisión. Actualiza las especificaciones y el plan al cerrar la tarea; no acumules informes de cada sesión.

CI ejecuta tipos, suite, build y los cinco smoke en tres sistemas. El job `verify` comprueba determinismo, valida el paquete y conserva un candidato durante 14 días. Su aceptación no certifica la integración visual de Obsidian. El job `attest` solo actúa sobre tags cuando esté disponible y habilitado; no publica adjuntos de releases.

## Distribuir una versión

Completa [la lista de publicación](lista-release.md) después de las correcciones y las pruebas manuales. El repositorio y los adjuntos deben ser accesibles para distribuir a la comunidad. Mantener el desarrollo privado y hacerlo público son decisiones distintas; esta preparación conserva su visibilidad.

El tag coincide con `package.json` y `manifest.json`, sin prefijo `v`. Adjunta al release los tres archivos verificados. No uses la creación de un tag como sustituto de la revisión del candidato.
