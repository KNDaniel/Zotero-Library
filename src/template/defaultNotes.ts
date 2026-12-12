import { t } from "../i18n";
import { DEFAULT_ANNOTATION_RENDER, DEFAULT_ITEM_RENDER, DEFAULT_PRINT_ANNOTATIONS, DEFAULT_PRINT_FULL, DEFAULT_PRINT_META, localizedTemplate } from "./defaults";
import { ROW_FORMATS } from "./rowFormats";

/**
 * Plantillas por defecto que se pueden volcar a una nota para editarlas: ítem, anotación,
 * las tres de impresión con plantilla (la bibliografía la formatea Zotero) y los formatos de fila incluidos.
 */
export interface DefaultTemplateEntry {
  id: string;
  group: string;
  label: string;
  /** Nombre de la nota que se crea, en la raíz de la bóveda */
  fileName: string;
  /** Contenido tal cual: la plantilla Nunjucks sin añadidos */
  source: string;
}

/** Quita lo que Obsidian no admite en el nombre de una nota. */
export const safeFileName = (s: string): string => s.replace(/[\\/:*?"<>|#^[\]]/g, "-").replace(/\s+/g, " ").trim();

export function defaultTemplateEntries(): DefaultTemplateEntry[] {
  return [
    { id: "item", group: t("Renderizado", "Display"), label: t("Ítems (tarjetas)", "Items (cards)"), fileName: t("Plantilla ítem (por defecto).md", "Item template (built-in).md"), source: localizedTemplate(DEFAULT_ITEM_RENDER) },
    { id: "annotation", group: t("Renderizado", "Display"), label: t("Anotaciones (tarjetas)", "Annotations (cards)"), fileName: t("Plantilla anotación (por defecto).md", "Annotation template (built-in).md"), source: localizedTemplate(DEFAULT_ANNOTATION_RENDER) },
    { id: "printFull", group: t("Impresión", "Output"), label: t("Metadata + anotaciones", "Metadata and annotations"), fileName: t("Plantilla impresión completa (por defecto).md", "Full output template (built-in).md"), source: localizedTemplate(DEFAULT_PRINT_FULL) },
    { id: "printMeta", group: t("Impresión", "Output"), label: t("Solo metadata", "Metadata only"), fileName: t("Plantilla impresión metadata (por defecto).md", "Metadata output template (built-in).md"), source: localizedTemplate(DEFAULT_PRINT_META) },
    { id: "printAnnotations", group: t("Impresión", "Output"), label: t("Solo anotaciones", "Annotations only"), fileName: t("Plantilla impresión anotaciones (por defecto).md", "Annotation output template (built-in).md"), source: localizedTemplate(DEFAULT_PRINT_ANNOTATIONS) },
    ...ROW_FORMATS.map((f) => ({
      id: `row:${f.id}`,
      group: t("Formato de fila", "Row format"),
      label: f.label,
      fileName: `${safeFileName(t(`Plantilla formato de fila - ${f.label}`, `Row format template - ${f.label}`))} ${t("(por defecto)", "(built-in)")}.md`,
      source: f.source,
    })),
  ];
}
