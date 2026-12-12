import { t } from "../i18n";
import type { AnnotationGroupKey, AnnotationSortKey, ItemGroupKey, ItemSortKey } from "../filter/sortGroup";

export const ITEM_SORTS: Array<{ value: ItemSortKey; label: string }> = [
  { value: "author", get label() { return t("Autor", "Author"); } },
  { value: "date", get label() { return t("Fecha de publicación", "Publication date"); } },
  { value: "title", get label() { return t("Título", "Title"); } },
  { value: "itemType", get label() { return t("Tipo", "Type"); } },
  { value: "dateAdded", get label() { return t("Añadido a Zotero", "Added to Zotero"); } },
];
export const ANNOTATION_SORTS: Array<{ value: AnnotationSortKey; label: string }> = [
  { value: "page", get label() { return t("Orden de lectura", "Reading order"); } },
  { value: "dateAdded", get label() { return t("Creada en Zotero", "Created in Zotero"); } },
  { value: "color", label: "Color" },
  { value: "item", get label() { return t("Ítem", "Item"); } },
];
export const ITEM_GROUPS: Array<{ value: ItemGroupKey; label: string }> = [
  { value: "none", get label() { return t("Sin agrupar", "No grouping"); } },
  { value: "collection", get label() { return t("Por colección", "By collection"); } },
  { value: "itemType", get label() { return t("Por tipo", "By type"); } },
  { value: "author", get label() { return t("Por autor", "By author"); } },
  { value: "year", get label() { return t("Por año", "By year"); } },
];
export const ANNOTATION_GROUPS: Array<{ value: AnnotationGroupKey; label: string }> = [
  { value: "none", get label() { return t("Sin agrupar", "No grouping"); } },
  { value: "item", get label() { return t("Por ítem", "By item"); } },
  { value: "color", get label() { return t("Por color", "By color"); } },
  { value: "tag", get label() { return t("Por etiqueta", "By tag"); } },
];
