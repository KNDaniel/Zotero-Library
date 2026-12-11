# Restricciones de calidad

Estos contratos se aplican al código actual. Los resultados concretos de la última verificación están en [docs/especificaciones.md](docs/especificaciones.md).

## Controles

- Mantener `strict` en TypeScript y ejecutar `pnpm run check` (tipos y toda la suite Vitest).
- Conservar la salida de `tests/fixtures/golden-note.md` byte por byte.
- Compilar antes de ejecutar los cinco smoke que cargan `main.js`.
- No silenciar fallos mediante `@ts-ignore`, `@ts-nocheck`, pruebas omitidas o `catch` vacíos sin justificación revisada.
- No afirmar compatibilidad visual o integración real basándose solo en mocks.
- No añadir un linter ni actualizar dependencias sin una necesidad identificada y autorización correspondiente.
- No hay un umbral de cobertura ni una auditoría de dependencias incluidos en `check`; pasar ese comando no demuestra ausencia de vulnerabilidades.

## Entorno y entrega

- Node.js `26.13.1` en `.nvmrc` y pnpm `12.18.0` en `package.json`.
- Instalar con `pnpm install --frozen-lockfile`; conservar `pnpm-workspace.yaml`, que autoriza el paso de compilación de esbuild.
- No mantener un `package-lock.json`. No editar dependencias ni lockfile durante una limpieza de archivos.
- `main.js`, `dist/`, dependencias y almacenes de paquetes son regenerables.
- El producto solo conecta con `http://localhost:23119/api/` mediante Node HTTP sin seguir redirecciones; las pruebas inyectan transportes, sin opciones de URL en la fuente ni en los ajustes.
- Los smoke usan adaptadores simulados y no deben leer ni escribir la biblioteca real de Zotero.
- Mantener las versiones de paquete y manifiesto iguales. No publicar automáticamente al preparar una carpeta o candidato.
