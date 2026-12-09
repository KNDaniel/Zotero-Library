# Zotero Library para Obsidian

Plugin de escritorio para explorar una biblioteca de Zotero desde Obsidian, filtrar ítems y anotaciones, y generar notas o texto mediante plantillas Nunjucks. Candidato local de estabilización: **0.9.13**, derivado de la base 0.9.12 local. Aún no publicado. Esta carpeta contiene una sola fuente de continuación; no presupone que sea idéntica al release publicado.

## Funciones

- Tres paneles coordinados: ítems, etiquetas de anotaciones y resultados.
- Búsqueda simple y filtros por colecciones, campos y etiquetas.
- Plantillas compatibles con Zotero Integration para tarjetas y salidas.
- Copiar, insertar en la nota activa o crear una nota nueva; bibliografía formateada por Zotero.
- Copia opcional de imágenes de anotaciones al vault y caché local comprimida de la biblioteca.
- Explorador de variables de plantilla e informe de diagnóstico.

El plugin hace solicitudes de lectura a la **API local de Zotero**, cuyo acceso permite leer la biblioteca local mientras Zotero esté abierto. La URL predeterminada apunta a loopback. Para usar otro host, activa **Permitir servidor remoto**; los servidores remotos deben usar HTTPS y recibirán las solicitudes y parámetros consultados (por ejemplo, la ruta de biblioteca y claves seleccionadas). El plugin no envía la biblioteca local ni usa un servicio del proyecto. Configura únicamente un host de confianza. También lee, fuera del vault, archivos de la carpeta de datos de Zotero para localizar adjuntos e imágenes, y puede copiar PNG referenciados al vault si la opción está activada. La caché opcional contiene datos de la biblioteca y se guarda en la carpeta del plugin dentro de `.obsidian`. El plugin no lee el portapapeles: solo escribe en él cuando eliges «Copiar». Revisa el registro antes de compartirlo: puede contener claves de anotación y mensajes de error.

## Instalación manual

1. En Zotero, activa **Ajustes → Avanzado → Permitir que otras aplicaciones de este equipo se comuniquen con Zotero**.
2. Descarga los tres archivos de la [última versión](https://github.com/KNDaniel/zotero-library/releases/latest) y cópialos en `<vault>/.obsidian/plugins/zotero-library/`.
3. Activa **Zotero Library** en **Ajustes → Complementos de la comunidad**.
4. Abre la vista desde el icono de la cinta o la paleta de comandos y, si hace falta, usa **Probar conexión con Zotero**.

Los artefactos se generan con `pnpm run build`; `main.js` no se mantiene a mano. Para instalar una compilación local, copia de nuevo los tres archivos anteriores después de compilar.

## Primeros pasos

La URL predeterminada es `http://127.0.0.1:23119`, la biblioteca `users/0` y la carpeta de datos de Zotero se inicializa desde la carpeta de usuario. En **Ajustes → Zotero Library** puedes cambiar esos valores y configurar plantillas, carpeta de salida, nombres e imágenes. Las bibliotecas de grupo usan `groups/<id>`.

Al abrir la vista, carga los datos de Zotero o, si está habilitada, muestra primero la última copia en disco y sincroniza los cambios. La caché se puede borrar o desactivar desde los ajustes. No sincronices `.obsidian` si no quieres que la copia de la biblioteca viaje con el vault.

## Documentación

- [Guía de usuario](docs/guia-usuario.md): configuración, filtros, plantillas, salidas y diagnóstico.
- [Guía de desarrollo](docs/desarrollo.md): pnpm, arquitectura, verificaciones y pruebas sintéticas.
- [Especificaciones de desarrollo](docs/especificaciones.md): comportamiento vigente, contratos, pendientes y verificación.
- [Estado de cambios](CHANGELOG.md): nota actual requerida por el verificador de publicación.
- [Avisos de licencias de terceros](THIRD-PARTY-NOTICES.md): licencias de las dependencias incluidas en el bundle.
- [Lista de preparación](docs/lista-release.md): pasos reproducibles y puertas para cada versión.
- [Contribuir](CONTRIBUTING.md): ramas, cambios revisables y pruebas de regresión.
- [Plan de estabilización](docs/superpowers/plans/2026-12-09-estabilizacion.md): correcciones propuestas y criterios de aceptación.
- [Continuar en GitHub](docs/github.md): incorporación de esta fuente y configuración del repositorio.
- [Seguridad](SECURITY.md): límites de confianza y comunicación de posibles vulnerabilidades.

## Captura

![Vista de ítems, etiquetas y resultados de Zotero Library](screenshots/plugin-items-etiquetas.png)

La captura muestra un ejemplo de ítem y sus etiquetas. El titular autorizó estos datos no sensibles para ilustrar la interfaz; no representa necesariamente todos los detalles visuales actuales.

## Desarrollo

Requiere Node.js `26.13.1` y pnpm `12.18.0`, fijados en `.nvmrc` y `package.json`. Desde la raíz del proyecto:

```powershell
pnpm install --frozen-lockfile
pnpm run check
pnpm run build
pnpm run smoke
```

Consulta [la guía de desarrollo](docs/desarrollo.md) para los smoke sintéticos y la preparación de una bóveda de pruebas independiente. Los smoke requieren recompilar antes porque ejercitan `main.js`. Las dependencias y los compilados no se incluyen en esta entrega limpia.

## Compatibilidad y límites

El manifiesto requiere Obsidian **1.15.0** como mínimo y declara uso exclusivo de escritorio. La integración visual actual debe verificarse en Obsidian; las pruebas con mocks en Windows no certifican la integración en macOS/Linux ni en versiones anteriores. Las plantillas son código Nunjucks con autoescape desactivado para conservar HTML; usa solo plantillas de confianza.

## Soporte

Para solicitar ayuda o reportar un problema, usa [GitHub Issues](https://github.com/KNDaniel/zotero-library/issues). Indica las versiones de Obsidian, Zotero y sistema operativo, los pasos para reproducirlo y el mensaje relevante; redacta rutas, claves y datos bibliográficos. No adjuntes bóvedas, cachés ni registros completos.

## Licencia

El código fuente se distribuye bajo MIT. Conserva el aviso de copyright y el texto de la licencia al copiar o redistribuirlo. Las dependencias incluidas en el bundle conservan sus propias condiciones, indicadas en [avisos de terceros](THIRD-PARTY-NOTICES.md).
