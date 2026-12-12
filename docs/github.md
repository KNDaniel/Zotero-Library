# Continuar el desarrollo en GitHub

## Repositorio y versión vigente

El repositorio público [KNDaniel/Zotero-Library](https://github.com/KNDaniel/Zotero-Library) mantiene el código y los releases. La versión actual de esta fuente es `0.9.16`. El [PR #7](https://github.com/KNDaniel/Zotero-Library/pull/7) integró `0.9.13` en el historial original. La distribución de Obsidian Community Plugins corresponde a ese repositorio y conserva el identificador `zotero-library`. [Ficha pública](https://community.obsidian.md/plugins/zotero-library).

## Flujo de trabajo

1. Actualiza `main` y crea una rama para el cambio. Revisa que `origin` apunte a `KNDaniel/Zotero-Library`.
2. Verifica el cambio con [las instrucciones de contribución](../CONTRIBUTING.md). Usa una bóveda sintética para las pruebas de interfaz.
3. Sube la rama y abre un PR hacia `main`. Integra el cambio cuando la revisión y los controles de CI estén completos.
4. Para preparar un release, sigue [la lista de publicación](lista-release.md).

## GitHub Actions

Los controles `compatibility (windows-latest)` y `verify` ejecutan tipos, suite, build y pruebas de humo, comparan dos compilaciones y conservan el paquete de CI durante 14 días. El trabajo `attest` genera atestaciones para los artefactos del tag. La publicación de los tres adjuntos se realiza desde GitHub Releases.

## Próximas tareas

El [plan de mantenimiento](superpowers/plans/2026-12-10-mantenimiento.md) recoge la mejora de las invalidaciones por dependencias de plantilla y los criterios para volver a medir la paginación de Resultados. La [matriz de publicación](lista-release.md#validación-de-0913) registra la revisión de Obsidian y las advertencias pendientes de mantenimiento.
