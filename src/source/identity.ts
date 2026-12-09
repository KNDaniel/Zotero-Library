import type { ZoteroLibrarySettings } from "../settings";
import { validateLibraryPath, validateZoteroBaseUrl } from "./endpoint";

/** Identidad validada; no se equiparan hosts por DNS ni se omite el puerto efectivo. */
export function sourceIdentity(settings: Pick<ZoteroLibrarySettings, "baseUrl" | "libraryPath" | "allowRemoteHost">): string {
  return `${validateZoteroBaseUrl(settings.baseUrl, settings.allowRemoteHost)}/api/${validateLibraryPath(settings.libraryPath)}`;
}
