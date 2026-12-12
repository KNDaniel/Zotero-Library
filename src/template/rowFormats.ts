import { isEnglish, t } from "../i18n";

/**
 * Formatos de fila de la lista de ítems. Son plantillas Nunjucks de UNA línea,
 * independientes de las plantillas de ítem, anotación e impresión. Reciben el
 * mismo contexto que una plantilla de ítem (`title`, `year`, `authors`,
 * `itemType`, cualquier campo de Zotero…) más `firstAuthorSurname` y `authorSurnames`.
 */
export interface RowFormat {
  id: string;
  label: string;
  source: string;
}

const T = `{{ title or "(sin título)" }}`;
const A = `{{ firstAuthorSurname or "s. a." }}`;
const Y = `{{ year or "s. f." }}`;

function rowSource(source: string): string {
  if (!isEnglish()) return source;
  return source
    .replace("(sin título)", "(untitled)")
    .replace('"s. a."', '"n.a."')
    .replace('"s. f."', '"n.d."')
    .replace("{{ itemTypeLabel }}", "{{ localizedItemType }}");
}

export const ROW_FORMATS: RowFormat[] = [
  { id: "author-year-title", get label() { return t("Autor (Año) — Título", "Author (Year) — Title"); }, get source() { return rowSource(`${A} (${Y}) — ${T}`); } },
  { id: "authors-year-title", get label() { return t("Todos los Autores (Año) — Título", "All Authors (Year) — Title"); }, get source() { return rowSource(`{{ authorSurnames or "s. a." }} (${Y}) — ${T}`); } },
  { id: "author-title", get label() { return t("Autor — Título", "Author — Title"); }, get source() { return rowSource(`${A} — ${T}`); } },
  { id: "title-year", get label() { return t("Título (Año)", "Title (Year)"); }, get source() { return rowSource(`${T} (${Y})`); } },
  { id: "title", get label() { return t("Solo Título", "Title only"); }, get source() { return rowSource(T); } },
  { id: "type-author-title", get label() { return t("Tipo · Autor · Título", "Type · Author · Title"); }, get source() { return rowSource(`{{ itemTypeLabel }} · ${A} · ${T}`); } },
];

export const DEFAULT_ROW_FORMAT_ID = "builtin:author-year-title";
export const BUILTIN_PREFIX = "builtin:";

export interface ResolvedRowFormat {
  /** Identificador estable para detectar cambios y cachear */
  name: string;
  source: string;
  /** Plantilla pedida que no existe: se usó la incluida por defecto */
  missing?: string;
}

export function isBuiltinRowFormat(value: unknown): value is string {
  return typeof value === "string" && ROW_FORMATS.some(format => BUILTIN_PREFIX + format.id === value);
}

/** Solo los formatos incluidos están disponibles en el panel de Ítems. */
export function resolveRowFormat(choice: string): ResolvedRowFormat {
  const wanted = choice || DEFAULT_ROW_FORMAT_ID;
  const format = ROW_FORMATS.find(format => BUILTIN_PREFIX + format.id === wanted);
  if (format) return { name: wanted, source: format.source };
  return { name: DEFAULT_ROW_FORMAT_ID, source: ROW_FORMATS[0].source, missing: wanted };
}

/** El resultado de una fila siempre es una sola línea de texto plano. */
export function oneLine(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}
