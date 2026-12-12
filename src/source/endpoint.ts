import { t } from "../i18n";
/** Único punto de conexión del producto: API local oficial de Zotero. */
export const ZOTERO_LOCAL_API_URL = "http://localhost:23119/api/";

export function validateLibraryPath(value: string): string {
  const path = value.trim().replace(/^\/+|\/+$/g, "");
  if (!/^users\/(?:0|[1-9]\d*)$/.test(path) && !/^groups\/[1-9]\d*$/.test(path)) {
    throw new Error(t("La biblioteca debe tener el formato users/0 o groups/<id numérico>.", "The library path must be in the format users/0 or groups/<numeric ID>."));
  }
  return path;
}
