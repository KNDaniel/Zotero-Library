import { normalizeVaultFolder } from "../vaultPaths";
import { isTemplatePath } from "./manager";
import { linkTemplateById } from "./linkTemplates";
import type { ViewState } from "../ui/state";

export const TEMPLATE_KINDS = ["item", "annotation", "full", "meta", "annotations", "bibliography", "link"] as const;
export type TemplateKind = typeof TEMPLATE_KINDS[number];
export type TemplateLists = Record<TemplateKind, string[]>;
const legacyKeys: Record<TemplateKind, string> = { item: "defaultItemRender", annotation: "defaultAnnotationRender", full: "defaultPrintFull", meta: "defaultPrintMeta", annotations: "defaultPrintAnnotations", bibliography: "defaultPrintBibliography", link: "defaultPrintLink" };

export function normalizeTemplateList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const paths = value.flatMap(entry => {
    if (typeof entry !== "string") return [];
    const path = normalizeVaultFolder(entry);
    return path && isTemplatePath(path) ? [path] : [];
  });
  return [...new Set(paths)];
}
export function parseTemplateLists(value: unknown, legacy: Record<string, unknown> = {}): TemplateLists {
  const input = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  return Object.fromEntries(TEMPLATE_KINDS.map(kind => [kind, normalizeTemplateList(kind in input ? input[kind] : [legacy[legacyKeys[kind]]])])) as TemplateLists;
}
export function availableTemplatePaths(kind: TemplateKind, lists: TemplateLists, paths: readonly string[]): string[] {
  const available = new Set(paths);
  return [...new Set(lists[kind])].filter(path => available.has(path));
}
export const templateFileName = (path: string): string => path.split("/").pop() ?? path;
export const templateVaultPath = (folder: string, path: string): string => folder ? `${folder}/${path}` : path;

/** Una elección explícita siempre identifica un archivo físico habilitado, nunca un alias. */
export function selectedTemplatePath(kind: TemplateKind, choice: string, lists: TemplateLists, paths: readonly string[]): string {
  if (kind === "link" && linkTemplateById(choice)) return choice;
  return availableTemplatePaths(kind, lists, paths).includes(choice) ? choice : "";
}

/** Retirar una opción activa vuelve a la incluida sin alterar otros campos del estado. */
export function reconcileTemplateSelections(state: Partial<ViewState>, lists: TemplateLists, paths: readonly string[]): boolean {
  let changed = false;
  for (const [kind, key] of [["item", "renderItemTemplate"], ["annotation", "renderAnnotationTemplate"]] as const) {
    if (state[key] && !selectedTemplatePath(kind, state[key], lists, paths)) { state[key] = ""; changed = true; }
  }
  if (state.outputTemplates) for (const kind of ["full", "meta", "annotations", "bibliography", "link"] as const) {
    if (state.outputTemplates[kind] && !selectedTemplatePath(kind, state.outputTemplates[kind], lists, paths)) { state.outputTemplates[kind] = ""; changed = true; }
  }
  return changed;
}
