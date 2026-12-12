import { t } from "../i18n";
import type { ZoteroLibrarySettings } from "../settings";
import { validateLibraryPath, ZOTERO_LOCAL_API_URL } from "./endpoint";

/** Identidad de la biblioteca bajo la API local fija; no depende de ajustes heredados. */
export function sourceIdentity(settings: Pick<ZoteroLibrarySettings, "libraryPath">): string {
  return `${ZOTERO_LOCAL_API_URL}${validateLibraryPath(settings.libraryPath)}`;
}

export interface LibraryOperationToken { sourceId: string; generation: number; }

export class LibraryOperationInvalidatedError extends Error {
  constructor() { super(t("La conexión cambió. Vuelve a generar la operación con la biblioteca actual.", "The connection changed. Run the operation again with the current library.")); this.name = "LibraryOperationInvalidatedError"; }
}
