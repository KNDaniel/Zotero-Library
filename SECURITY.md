# Seguridad

## Alcance de confianza

Zotero Library es un plugin de escritorio con acceso a APIs de Node y Electron. Consulta la API local de Zotero en `http://localhost:23119/api/` y comprueba las rutas de los adjuntos. Si activas la copia de imágenes, lee los PNG referenciados directamente desde `cache/library` tras comprobar su ruta física y los guarda en el vault. La caché bibliográfica es opcional. Nunjucks ejecuta plantillas de confianza sin sandbox. Los detalles están en el [README](README.md) y las [especificaciones](docs/especificaciones.md).

## Comunicar un problema

Si el repositorio ofrece **Security → Report a vulnerability**, usa ese canal privado. Si no está disponible, acuerda primero un canal privado con el mantenedor; no publiques detalles de explotación ni datos de tu biblioteca en una incidencia pública. No hay una dirección de correo de seguridad publicada por este proyecto.

Incluye versiones afectadas, pasos mínimos con datos sintéticos, impacto y una propuesta de mitigación si la tienes. No envíes credenciales, bóvedas, cachés ni registros completos. El proyecto no establece todavía un plazo garantizado de respuesta ni una política de soporte para versiones antiguas.

## Antes de distribuir

Revisa dependencias y avisos de terceros cuando cambien. `pnpm run check` no incluye una auditoría de vulnerabilidades. La revisión de seguridad y las atestaciones complementan las pruebas funcionales; no sustituyen la revisión del código ni la validación en Obsidian.
