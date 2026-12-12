# Zotero Library para Obsidian

Explora tu biblioteca de Zotero, filtra ítems y anotaciones y crea notas de lectura en Obsidian con plantillas Nunjucks. Requiere Obsidian de escritorio 1.15.0 o posterior. Abre Zotero con su API local habilitada para la primera sincronización y para actualizar la biblioteca. Con una copia local válida, puedes consultar la última sincronización con Zotero cerrado.

## Funciones

La versión 0.9.16 mejora la coherencia de selección y marcas, el guardado al cerrar, la navegación con teclado y los paneles estrechos. [Consulta las ocho correcciones](CHANGELOG.md#cambios-de-0916).

- Tres paneles coordinados: ítems, etiquetas de anotaciones y resultados.
- Búsqueda simple y filtros por colecciones, campos y etiquetas.
- Plantillas compatibles con Zotero Integration para tarjetas y salidas.
- Copiar, insertar en la nota activa o crear una nota nueva; bibliografía formateada por Zotero.
- Copia opcional de imágenes de anotaciones al vault y caché local comprimida de la biblioteca.
- Explorador de variables de plantilla e informe de diagnóstico.

El plugin hace solicitudes de lectura a la **API local de Zotero**, cuyo acceso permite leer la biblioteca local mientras Zotero esté abierto. El único punto de conexión es `http://localhost:23119/api/`, según la [documentación de Zotero](https://www.zotero.org/support/dev/web_api/v3/local_api). No hay configuración de servidor, puerto ni permiso remoto. El plugin no envía la biblioteca local ni usa un servicio del proyecto. También lee, fuera del vault, archivos de la carpeta de datos de Zotero para localizar adjuntos e imágenes, y puede copiar PNG referenciados al vault si la opción está activada. La caché opcional contiene datos de la biblioteca y se guarda en la carpeta del plugin dentro de `.obsidian`. El plugin no lee el portapapeles: solo escribe en él cuando eliges «Copiar». Revisa el registro antes de compartirlo: puede contener claves de anotación y mensajes de error.

## Instalación

1. En Obsidian de escritorio, abre **Ajustes → Complementos de la comunidad → Explorar**.
2. Busca **Zotero Library**, elige **Instalar** y después **Activar**. [Ficha en Obsidian Community Plugins](https://community.obsidian.md/plugins/zotero-library).
3. Para la primera sincronización, abre Zotero y activa **Ajustes → Avanzado → Permitir que otras aplicaciones de este equipo se comuniquen con Zotero**.
4. Abre **Zotero Library** desde la cinta o la paleta de comandos. Si necesitas comprobar la conexión, usa **Probar conexión con Zotero**.

Para una instalación manual, copia `main.js`, `manifest.json` y `styles.css` desde los adjuntos de un [release de GitHub](https://github.com/KNDaniel/Zotero-Library/releases) o desde una compilación local a `<vault>/.obsidian/plugins/zotero-library/`. Activa el complemento desde los ajustes de Obsidian.

## Primeros pasos

La conexión usa siempre `http://localhost:23119/api/`. No hace falta introducir una URL. En **Ajustes → Zotero Library** se muestra ese punto de conexión y puedes elegir la biblioteca (`users/0` personal o `groups/<id>`), la carpeta de datos, las plantillas y las salidas. Los ajustes antiguos de servidor se ignoran.

Con **Copia local comprimida** activada, puedes buscar y filtrar los ítems y anotaciones de la última sincronización con Zotero cerrado. Para traer cambios, abre Zotero y pulsa **Sincronizar con Zotero**. Si Zotero ya está abierto al abrir la vista, el complemento también intenta actualizar la copia. Si la copia está desactivada, se ha borrado o corresponde a otra biblioteca, abre Zotero para volver a cargar los datos.

Puedes borrar o desactivar la copia desde los ajustes. No sincronices `.obsidian` si no quieres que la copia de la biblioteca viaje con el vault.

## Vista del plugin

![Paneles de Ítems y Etiquetas a la izquierda y tarjetas bibliográficas en Resultados a la derecha](screenshots/plugin-items-etiquetas.png)

En **Resultados → Ítems**, cada tarjeta muestra los datos bibliográficos y ofrece acciones para copiar, insertar o abrir el Explorador con **Datos**. Cambia a **Anotaciones** para consultar las anotaciones filtradas y sus imágenes disponibles.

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

## Desarrollo

Requiere Node.js `26.13.1` y pnpm `12.18.0`, fijados en `.nvmrc` y `package.json`. Desde la raíz del proyecto:

```powershell
pnpm install --frozen-lockfile
pnpm run check
pnpm run build
pnpm run smoke
```

Consulta [la guía de desarrollo](docs/desarrollo.md) para los smoke sintéticos y la preparación de una bóveda de pruebas independiente. Los smoke requieren recompilar antes porque ejercitan `main.js`. Las dependencias y los compilados no se incluyen en esta entrega limpia.

## Idioma de la interfaz

Zotero Library usa español cuando Obsidian está configurado en español e inglés en los demás idiomas. Para cambiarlo, elige el idioma en **Ajustes → General** y vuelve a cargar el complemento. La interfaz, los diagnósticos y las plantillas incluidas siguen ese idioma. Las plantillas personalizadas, la biblioteca y las rutas guardadas conservan su contenido.

## Compatibilidad y límites

El manifiesto requiere Obsidian **1.15.0** como mínimo y declara uso exclusivo de escritorio. Se probaron la instalación, las plantillas, la búsqueda y la creación de notas en Obsidian 1.15.0 y 1.15.1 para Windows. Las plantillas son código Nunjucks con autoescape desactivado para conservar HTML; usa solo plantillas de confianza.

## Soporte

Para solicitar ayuda o reportar un problema, usa [GitHub Issues](https://github.com/KNDaniel/zotero-library/issues). Indica las versiones de Obsidian, Zotero y sistema operativo, los pasos para reproducirlo y el mensaje relevante; redacta rutas, claves y datos bibliográficos. No adjuntes bóvedas, cachés ni registros completos.

## Licencia

El código fuente se distribuye bajo MIT. Conserva el aviso de copyright y el texto de la licencia al copiar o redistribuirlo. Las dependencias incluidas en el bundle conservan sus propias condiciones, indicadas en [avisos de terceros](THIRD-PARTY-NOTICES.md).
