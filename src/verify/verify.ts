import { isAbsolute } from "node:path";
import { t } from "../i18n";
import { hasControlCharacters } from "../vaultPaths";
import type { LibraryIndex } from "../index/LibraryIndex";
import { IMAGE_NAME_STRATEGIES, imageBaseName, imageParts } from "../model/imageName";
import { relatedItemKeys } from "../model/normalize";
import type { ZoteroAnnotation, ZoteroItem } from "../model/types";
import type { LocalApiSource } from "../source/LocalApiSource";
import { IMAGE_NAME_EXPECTATIONS } from "./expectations";

export type CheckStatus = "ok" | "warn" | "fail" | "info";

export interface Check {
  id: string;
  title: string;
  status: CheckStatus;
  details: string[];
  /** Omitida porque Zotero no está abierto (la conexión fue rechazada): no es un fallo de los datos */
  offline?: boolean;
}

export interface FsLike {
  exists(path: string): Promise<boolean>;
  readdir(path: string): Promise<string[]>;
}

/** Cómo se cargó la biblioteca en esta sesión de Obsidian (no confundir con la última descarga completa). */
export interface SessionInfo {
  /** "cache": abierta desde la copia en disco; "download": descarga completa */
  origin?: "cache" | "download";
  ms?: number;
  cacheSavedAt?: number;
  lastSync?: { status: string; ms: number; at: number };
}

export interface VerifyOptions {
  source: LocalApiSource;
  index: LibraryIndex;
  fs: FsLike;
  dataDir: string;
  session?: SessionInfo;
  /** Estilos bibliográficos a probar (identificadores CSL) */
  styles?: string[];
}

export const DEFAULT_STYLES = ["apa", "chicago-author-date", "iso690-author-date-es", "iso690-numeric-es"];
const IMAGE_CHECK_CONCURRENCY = 8;

const code = (s: string) => `\`${s}\``;
const when = (t: number) => new Date(t).toLocaleString();
function syncLabel(status: string): string {
  switch (status) {
    case "unchanged": return t("sin cambios", "no changes");
    case "incremental": return t("incremental (solo lo modificado)", "incremental (changes only)");
    case "full": return t("recarga completa", "full reload");
    case "offline": return t("sin conexión con Zotero", "offline from Zotero");
    case "failed": return t("falló", "failed");
    default: return status;
  }
}
const clip = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n)}…` : s).replace(/\s+/g, " ");
const joinPath = (...parts: string[]) => parts.join("/").replace(/\\/g, "/").replace(/\/{2,}/g, "/");
const HTML_TAG = /<\/?(i|b|em|strong|sup|sub|u|br|span|p|a)\b[^>]*>/i;

/** Conexión rechazada: Zotero no está abierto (no confundir con la API desactivada, que sí es un fallo). */
const ZOTERO_CLOSED = /ERR_CONNECTION_REFUSED|ECONNREFUSED/i;

async function guard(
  id: string,
  title: string,
  fn: () => Promise<Omit<Check, "id" | "title">>,
  /** Qué contar de esta comprobación cuando Zotero está cerrado (por defecto, que se omite) */
  whenClosed?: () => string[],
): Promise<Check> {
  try {
    return { id, title, ...(await fn()) };
  } catch (e) {
    const err = e as Error & { hint?: string };
    if (ZOTERO_CLOSED.test(err.message)) {
      return { id, title, status: "info", offline: true, details: whenClosed?.() ?? [t("Omitida: necesita Zotero abierto.", "Skipped: requires Zotero to be open.")] };
    }
    return { id, title, status: "fail", details: [`Error: ${err.message}`, ...(err.hint ? [err.hint] : [])] };
  }
}

/** Métricas de esta sesión de Obsidian. */
function sessionLines(session: SessionInfo | undefined): string[] {
  const lines: string[] = [];
  if (session?.origin === "cache") {
    const savedAt = session.cacheSavedAt ? t(` (guardada el ${when(session.cacheSavedAt)})`, ` (saved on ${when(session.cacheSavedAt)})`) : "";
    lines.push(t(
      `Esta sesión: biblioteca abierta desde la copia en disco${savedAt} en ${session.ms ?? "?"} ms.`,
      `This session: library opened from the on-disk copy${savedAt} in ${session.ms ?? "?"} ms.`,
    ));
  } else if (session?.origin === "download") {
    lines.push(t(`Esta sesión: descarga completa desde Zotero en ${session.ms ?? "?"} ms.`, `This session: full download from Zotero in ${session.ms ?? "?"} ms.`));
  } else {
    lines.push(t("Esta sesión: no hay registro de cómo se cargó la biblioteca.", "This session: no record of how the library was loaded."));
  }
  if (session?.lastSync) {
    const s = session.lastSync;
    lines.push(t(`Última sincronización de esta sesión (${when(s.at)}): ${syncLabel(s.status)}, ${s.ms} ms.`, `Last sync this session (${when(s.at)}): ${syncLabel(s.status)}, ${s.ms} ms.`));
  } else {
    lines.push(t("Esta sesión: todavía no se ha sincronizado.", "This session: no sync has run yet."));
  }
  return lines;
}

/** Métricas de la última descarga completa (se guardan en la copia en disco). */
function lastDownloadLines(index: LibraryIndex): string[] {
  const fetchMode = index.fetchMode === "unpaged" ? t("en una sola respuesta", "in a single response") : t("por páginas", "in pages");
  const mode = index.fetchMode ? t(`${fetchMode}, ${index.requests} peticiones`, `${fetchMode}, ${index.requests} requests`) : "";
  if (index.fetchedAt !== undefined) {
    return [t(`Última descarga completa (${when(index.fetchedAt)}): ${index.fetchMs ?? "?"} ms${mode ? `; ${mode}` : ""}.`, `Last full download (${when(index.fetchedAt)}): ${index.fetchMs ?? "?"} ms${mode ? `; ${mode}` : ""}.`)];
  }
  return [t(`Última descarga completa: fecha y duración no registradas (la copia es anterior a la 0.6.1; se registrarán en la próxima descarga completa)${mode ? `; ${mode}` : ""}.`, `Last full download: date and duration are unavailable (the copy predates 0.6.1; the next full download will record them)${mode ? `; ${mode}` : ""}.`)];
}

function loadedStats(s: ReturnType<LibraryIndex["stats"]>): string {
  return t(
    `Cargado: ${s.items} ítems, ${s.attachments} adjuntos, ${s.notes} notas, ${s.annotations} anotaciones, ${s.collections} colecciones, ${s.annotationTags} etiquetas de anotaciones distintas.`,
    `Loaded: ${s.items} items, ${s.attachments} attachments, ${s.notes} notes, ${s.annotations} annotations, ${s.collections} collections, ${s.annotationTags} distinct annotation tags.`,
  );
}

export async function runVerification(opts: VerifyOptions): Promise<Check[]> {
  const { source, index, fs, dataDir } = opts;
  const styles = opts.styles ?? DEFAULT_STYLES;
  const checks: Check[] = [];
  const annotations = [...index.annotations.values()];
  const itemsWithDate = [...index.items.values()].filter((i) => i.fields.date);

  checks.push(
    await guard("connection", t("Conexión con la API local", "Local API connection"), async () => {
      const ping = await source.ping();
      const s = index.stats();
      return {
        status: "ok",
        details: [
          t(`Versión de la API: ${ping.apiVersion ?? "no informada"}; versión de la biblioteca: ${ping.libraryVersion}.`, `API version: ${ping.apiVersion ?? "not reported"}. Library version: ${ping.libraryVersion}.`),
          loadedStats(s),
          ...sessionLines(opts.session),
          ...lastDownloadLines(index),
        ],
      };
    }, () => {
      const s = index.stats();
      return [
        t("Zotero no responde: no está abierto. El plugin trabaja con la copia de datos en disco.", "Zotero is closed and did not respond. The plugin is using its on-disk copy of the data."),
        loadedStats(s),
        ...sessionLines(opts.session),
        ...lastDownloadLines(index),
      ];
    }),
  );

  checks.push(
    await guard("bulk-annotations", t("Cómo llegan las anotaciones desde la API local", "How the local API provides annotations"), async () => {
      const labels: Record<string, string> = {
        items: t("vienen en la lista general de ítems (/items)", "are included in the general item list (/items)"),
        "itemType-filter": t("no vienen en /items; se obtuvieron filtrando por itemType=annotation", "were retrieved using itemType=annotation because /items did not include them"),
        children: t("no vienen en /items ni con el filtro; se obtuvieron pidiendo los hijos de cada adjunto", "were retrieved from each attachment’s children because neither /items nor the filter returned them"),
        none: t("no se obtuvieron por ninguna de las tres vías", "could not be retrieved by any of the three methods"),
        unknown: t("se cargaron sin información sobre la vía utilizada", "were loaded without a record of how they were retrieved"),
      };
      const details = [t(`Las anotaciones ${labels[index.annotationSource]}.`, `Annotations ${labels[index.annotationSource]}.`)];
      if (index.annotationErrors) details.push(t(`Adjuntos cuyas anotaciones no se pudieron leer: ${index.annotationErrors}.`, `Attachments whose annotations could not be read: ${index.annotationErrors}.`));
      const hasAnnotatable = [...index.attachments.values()].some((a) => /^(application\/pdf|application\/epub\+zip|text\/html)/i.test(a.contentType));
      if (index.annotationSource === "none" && hasAnnotatable) {
        return { status: "fail", details: [...details, t("Hay PDF u otros adjuntos, pero ninguna anotación: hay que revisar cómo las entrega tu versión de Zotero.", "No annotations were found for the PDFs or other attachments. Check how your version of Zotero provides them.")] };
      }
      const res = await source.getOk("/items", { itemType: "annotation", limit: 1 });
      const total = Number(res.headers["total-results"]);
      if (Number.isFinite(total)) {
        details.push(t(`Con el filtro itemType=annotation la API anuncia ${total}; el índice tiene ${index.annotations.size}.`, `With itemType=annotation, the API reports ${total} annotations and the index contains ${index.annotations.size}.`));
        return { status: total === index.annotations.size ? "ok" : "warn", details };
      }
      return { status: index.annotationSource === "items" ? "ok" : "warn", details };
    }),
  );

  checks.push(
    await guard("colors", t("Colores de anotación", "Annotation colors"), async () => {
      const byHex = new Map<string, { n: number; cat: string; exact: boolean }>();
      for (const a of annotations) {
        const e = byHex.get(a.color) ?? { n: 0, cat: a.colorCategory, exact: a.colorExact };
        e.n++;
        byHex.set(a.color, e);
      }
      const rows = [...byHex.entries()].sort((x, y) => y[1].n - x[1].n);
      const odd = rows.filter(([, v]) => !v.exact);
      return {
        status: odd.length ? "warn" : "ok",
        details: [
          ...rows.map(([hex, v]) => `${code(hex || t("(vacío)", "(empty)"))} → ${v.cat || "?"}: ${v.n}${v.exact ? "" : t(" (no estándar, se asignó el más cercano)", " (nonstandard, assigned the closest match)")}`),
          ...(odd.length ? [t("Hay colores no estándar: conviene decidir cómo categorizarlos.", "Some annotations use nonstandard colors. Review how to categorize them.")] : []),
        ],
      };
    }),
  );

  checks.push(
    await guard("colors-origin", t("Origen de los colores no estándar", "Origin of nonstandard colors"), async () => colorOrigin(index, annotations)),
  );

  checks.push(
    await guard("image-names", t("Posición de anotaciones y nombres de imagen", "Annotation positions and image names"), async () => {
      const unparsable = index.diagnostics.unparsablePositions;
      const nonPdf = index.diagnostics.nonPdfPositions;
      const images = annotations.filter((a) => a.type === "image");
      const details = [
        t(`Anotaciones de tipo imagen: ${images.length}.`, `Image annotations: ${images.length}.`),
        t(`Anotaciones sin página (capturas web, EPUB…; llevan un selector en vez de rectángulos): ${nonPdf.length} de ${annotations.length}.`, `Annotations without a page (web snapshots, EPUB, etc., with selectors instead of rectangles): ${nonPdf.length} of ${annotations.length}.`),
        t(`Anotaciones con posición ilegible: ${unparsable.length}.`, `Annotations with unreadable positions: ${unparsable.length}.`),
      ];
      if (nonPdf.length) {
        const kinds = new Map<string, number>();
        for (const k of nonPdf) {
          const a = index.annotations.get(k)!;
          let kind = t("(desconocido)", "(unknown)");
          try {
            kind = String((JSON.parse(a.fields.annotationPosition ?? "") as { type?: string }).type ?? kind);
          } catch {
            /* se queda como desconocido */
          }
          kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
        }
        const types = [...kinds.entries()].map(([k, n]) => `${code(k)}: ${n}`).join(", ");
        details.push(t(`Tipos de selector: ${types}.`, `Selector types: ${types}.`));
      }
      for (const k of unparsable.slice(0, 3)) {
        const position = index.annotations.get(k)!.fields.annotationPosition ?? t("(sin campo)", "(field missing)");
        const example = code(clip(position, 120));
        details.push(t(`Posición ilegible ${k}: ${example}`, `Unreadable position ${k}: ${example}`));
      }
      const found = IMAGE_NAME_EXPECTATIONS.map((ex) => ({ ex, a: index.annotations.get(ex.annotationKey) })).filter(
        (x) => x.a,
      );
      let status: CheckStatus = "info";
      if (!found.length) {
        details.push(t("No encontré las anotaciones de referencia de la muestra sintética (ANN00001, ANN00002); no puedo confirmar la regla de nombres.", "Could not confirm the naming rule because the synthetic reference annotations (ANN00001, ANN00002) were not found."));
      } else {
        const matching = IMAGE_NAME_STRATEGIES.filter((s) =>
          found.every(({ ex, a }) => {
            const p = imageParts(a!, s);
            return !!p && imageBaseName(a!.parentKey, p) === ex.expected;
          }),
        );
        if (matching.length) {
          status = "ok";
          const strategies = matching.map((s) => code(s.id)).join(", ");
          details.push(t(
            `Reglas que reproducen los nombres de la muestra (${found.length} casos): ${strategies}.`,
            `Rules that reproduce the sample names (${found.length} cases): ${strategies}.`,
          ));
        } else {
          status = "fail";
          details.push(t("Ninguna regla probada reproduce los nombres de la muestra. Datos para ajustarla:", "None of the tested rules reproduced the sample names. The following details can help refine the rule:"));
        }
        for (const { ex, a } of found) {
          const firstRect = JSON.stringify(a!.position?.rects[0]);
          details.push(t(
            `${ex.annotationKey} (${ex.note}): esperado ${code(ex.expected)}; pageIndex=${a!.position?.pageIndex}, primer rectángulo=${firstRect}.`,
            `${ex.annotationKey} (${ex.note}): expected ${code(ex.expected)}. pageIndex=${a!.position?.pageIndex}, first rectangle=${firstRect}.`,
          ));
        }
      }
      for (const a of images.slice(0, 5)) {
        const p = imageParts(a);
        const name = p ? code(imageBaseName(a.parentKey, p)) : t("(sin posición)", "(no position)");
        details.push(t(
          `Imagen ${a.key}: página ${a.pageLabel || "?"}, nombre propuesto ${name}.`,
          `Image ${a.key}: page ${a.pageLabel || "?"}, proposed name ${name}.`,
        ));
      }
      return { status, details };
    }),
  );

  checks.push(
    await guard("html", t("HTML dentro de texto y comentarios", "HTML in text and comments"), async () => {
      const withText = annotations.filter((a) => HTML_TAG.test(a.text));
      const withComment = annotations.filter((a) => HTML_TAG.test(a.comment));
      const sample = [...withText.slice(0, 2).map((a) => t(`texto ${a.key}: ${code(clip(a.text, 100))}`, `text ${a.key}: ${code(clip(a.text, 100))}`)), ...withComment.slice(0, 2).map((a) => t(`comentario ${a.key}: ${code(clip(a.comment, 100))}`, `comment ${a.key}: ${code(clip(a.comment, 100))}`))];
      return {
        status: "info",
        details: [
          t(`Anotaciones con etiquetas HTML en el texto subrayado: ${withText.length}; en el comentario: ${withComment.length}.`, `Annotations with HTML tags in highlighted text: ${withText.length}. In comments: ${withComment.length}.`),
          ...(sample.length ? sample : [t("No encontré etiquetas HTML en los datos que entrega la API.", "No HTML tags were found in the API data.")]),
          t("Si tu nota tiene <i> o <sup> y aquí no aparecen, las añade Zotero Integration y hay que reproducirlo.", "If your note has <i> or <sup> tags that are absent here, Zotero Integration adds them and that behavior needs to be reproduced."),
        ],
      };
    }),
  );

  checks.push(
    await guard("dates", t("Fechas", "Dates"), async () => {
      const noParsed = itemsWithDate.filter((i) => !i.parsedDate);
      const partial = itemsWithDate.filter((i) => i.parsedDate && i.parsedDate.length < 10);
      const sample = (list: ZoteroItem[]) => list.slice(0, 3).map((i) => `${code(i.fields.date)} → parsedDate ${code(i.parsedDate ?? "—")} → ${code(i.isoDate ?? "—")}`);
      return {
        status: noParsed.length ? "warn" : "ok",
        details: [
          t(`Ítems con fecha: ${itemsWithDate.length}; sin parsedDate: ${noParsed.length}; con fecha parcial: ${partial.length}.`, `Items with a date: ${itemsWithDate.length}. Missing parsedDate: ${noParsed.length}. Partial dates: ${partial.length}.`),
          ...sample(partial),
          ...sample(noParsed),
        ],
      };
    }),
  );

  checks.push(
    await guard("relations", t("Ítems relacionados", "Related items"), async () => {
      let withRel = 0;
      let resolved = 0;
      let missing = 0;
      for (const i of index.items.values()) {
        const keys = relatedItemKeys(i.relations);
        if (!keys.length) continue;
        withRel++;
        for (const k of keys) index.items.has(k) ? resolved++ : missing++;
      }
      return {
        status: missing ? "warn" : "info",
        details: [t(`Ítems con relaciones: ${withRel}; relaciones resueltas: ${resolved}; sin resolver: ${missing}.`, `Items with relations: ${withRel}. Resolved relations: ${resolved}. Unresolved relations: ${missing}.`)],
      };
    }),
  );

  checks.push(
    await guard("files", t("Archivos locales (carpeta de datos de Zotero)", "Local files (Zotero data folder)"), async () => {
      const details: string[] = [t(`Carpeta de datos: ${code(dataDir)}.`, `Data folder: ${code(dataDir)}.`)];
      if (!isAbsolute(dataDir)) {
        return { status: "warn", details: [...details, t("La ruta debe ser absoluta; corrígela en los ajustes. No se consultó el sistema de archivos.", "The path must be absolute. Correct it in settings. The file system was not checked.")] };
      }
      if (!(await fs.exists(dataDir))) {
        return { status: "fail", details: [...details, t("La carpeta no existe: corrígela en los ajustes.", "The folder does not exist. Correct it in settings.")] };
      }
      const storage = joinPath(dataDir, "storage");
      const hasStorage = await fs.exists(storage);
      details.push(t(`storage: ${hasStorage ? "existe" : "no existe"}.`, `storage: ${hasStorage ? "exists" : "does not exist"}.`));

      const files = [...index.attachments.values()].filter((a) => a.linkMode === "imported_file" && a.filename).slice(0, 5);
      let present = 0;
      let unsafe = 0;
      for (const a of files) {
        // Zotero API metadata is external input. Restrict both path components
        // before asking the filesystem whether an attachment exists.
        if (!/^[A-Z0-9]{8}$/.test(a.key) || !a.filename || a.filename.includes("/") || a.filename.includes("\\") || hasControlCharacters(a.filename) || a.filename === "." || a.filename === "..") {
          unsafe++;
          continue;
        }
        if (await fs.exists(joinPath(storage, a.key, a.filename))) present++;
      }
      if (files.length) details.push(t(`Archivos de adjuntos importados encontrados: ${present} de ${files.length} comprobados.`, `Imported attachment files found: ${present} of ${files.length} checked.`));
      if (unsafe) details.push(t(`Se omitieron ${unsafe} rutas de adjuntos con componentes no válidos.`, `Skipped ${unsafe} attachment paths with invalid components.`));

      const images = annotations.filter((a) => a.type === "image");
      const img = images[0];
      if (img) {
        const candidates = [joinPath(dataDir, "cache", "library", `${img.key}.png`), joinPath(dataDir, "cache", "groups", `${img.key}.png`)];
        const hits: string[] = [];
        for (const c of candidates) if (await fs.exists(c)) hits.push(c);
        details.push(
          hits.length
            ? t(`Caché de imagen de la anotación ${img.key}: encontrada en ${code(hits[0])}.`, `Cached image for annotation ${img.key}: found at ${code(hits[0])}.`)
            : t(`No encontré la imagen de la anotación ${img.key} en las rutas probadas.`, `The image for annotation ${img.key} was not found at any of the checked paths.`),
        );
        const cacheDir = joinPath(dataDir, "cache");
        if (!hits.length && (await fs.exists(cacheDir))) {
          const cacheContents = (await fs.readdir(cacheDir)).slice(0, 10).map(code).join(", ") || t("(vacío)", "(empty)");
          details.push(t(`Contenido de cache/: ${cacheContents}.`, `Contents of cache/: ${cacheContents}.`));
        }
        // Cuántas de todas las anotaciones de imagen tienen su PNG en la caché (Zotero lo genera al abrirlas en su lector)
        const pngFound = new Array<boolean>(images.length);
        let nextImage = 0;
        let imageCheckFailed = false;
        let imageCheckError: unknown;
        const checkImage = async (): Promise<void> => {
          while (!imageCheckFailed) {
            const i = nextImage++;
            if (i >= images.length) return;
            const a = images[i];
            try {
              pngFound[i] =
                (await fs.exists(joinPath(dataDir, "cache", "library", `${a.key}.png`))) ||
                (await fs.exists(joinPath(dataDir, "cache", "groups", `${a.key}.png`)));
            } catch (e) {
              imageCheckError = e;
              imageCheckFailed = true;
              return;
            }
          }
        };
        await Promise.all(Array.from({ length: Math.min(IMAGE_CHECK_CONCURRENCY, images.length) }, () => checkImage()));
        if (imageCheckFailed) throw imageCheckError;
        const withPng = images.filter((_, i) => pngFound[i]).map((a) => a.key);
        const withoutPng = images.filter((_, i) => !pngFound[i]).map((a) => a.key);
        details.push(t(`Imágenes de anotaciones con PNG en la caché de Zotero: ${withPng.length} de ${images.length}.`, `Image annotations with a PNG in the Zotero cache: ${withPng.length} of ${images.length}.`));
        if (withoutPng.length) {
          const examples = withoutPng.slice(0, 10).map(code).join(", ");
          const more = withoutPng.length - 10;
          const remainder = more > 0 ? t(` y ${more} más`, ` and ${more} more`) : "";
          details.push(t(
            `Sin PNG (Zotero lo crea al abrir la anotación en su lector): ${examples}${remainder}.`,
            `Missing PNG (Zotero creates it when you open the annotation in its reader): ${examples}${remainder}.`,
          ));
        }
      } else {
        details.push(t("No hay anotaciones de imagen para comprobar la caché de imágenes.", "There are no image annotations to check against the cache."));
      }
      return { status: hasStorage && (files.length === 0 || present === files.length) ? "ok" : "warn", details };
    }),
  );

  checks.push(
    await guard("bibliography", t("Bibliografía formateada por Zotero", "Bibliography formatted by Zotero"), async () => {
      const sample = itemsWithDate[0] ?? [...index.items.values()][0];
      if (!sample) return { status: "info", details: [t("No hay ítems para probar.", "There are no items to test.")] };
      const details: string[] = [t(`Ítem de prueba: ${sample.key}.`, `Test item: ${sample.key}.`)];
      let okCount = 0;
      for (const style of styles) {
        const res = await source.get(`/items/${sample.key}`, { format: "bib", style });
        const ok = res.status >= 200 && res.status < 300 && res.text.trim().length > 0;
        if (ok) okCount++;
        details.push(`${code(style)}: ${ok ? clip(res.text.replace(/<[^>]+>/g, " "), 160) : t(`no disponible (estado ${res.status})`, `unavailable (status ${res.status})`)}`);
      }
      const pair = [...index.items.values()].slice(0, 2).map((i) => i.key);
      if (pair.length === 2) {
        try {
          const r = await source.fetchBibliography(pair, styles[0]);
          const result = r.mode === "batch"
            ? t("funciona, en una sola petición; el orden lo decide el estilo", "works in a single request, with entries ordered by the style")
            : t(
              "no la admite tu Zotero; se pedirá ítem a ítem (más lento con muchos ítems)",
              "your Zotero version does not support it, so entries will be requested one at a time (slower for many items)",
            );
          details.push(t(
            `Bibliografía de varios ítems a la vez (itemKey): ${result}.`,
            `Bibliography for multiple items at once (itemKey): ${result}.`,
          ));
        } catch (e) {
          details.push(t(`Bibliografía de varios ítems: error (${(e as Error).message}).`, `Bibliography for multiple items: error (${(e as Error).message}).`));
        }
      }
      const inc = await source.get(`/items/${sample.key}`, { include: "bib", style: styles[0] });
      const json = inc.json as { bib?: unknown } | null;
      const included = json && typeof json.bib === "string"
        ? t("funciona", "works")
        : t(`no devuelve bib (estado ${inc.status})`, `did not return bib (status ${inc.status})`);
      details.push(t(`include=bib con ${code(styles[0])}: ${included}.`, `include=bib with ${code(styles[0])}: ${included}.`));
      return { status: okCount ? "ok" : "fail", details };
    }),
  );

  checks.push(
    await guard("fields", t("Campos disponibles (para el filtro «cualquier campo»)", "Available fields (for the “any field” filter)"), async () => {
      const details: string[] = [];
      const schema = await source.get("/itemFields", {}, "api");
      details.push(
        Array.isArray(schema.json)
          ? t(`/itemFields responde con ${schema.json.length} campos.`, `/itemFields returned ${schema.json.length} fields.`)
          : t(`/itemFields no está disponible en la API local (estado ${schema.status}); se usarán los campos observados.`, `/itemFields is unavailable in the local API (status ${schema.status}). The plugin will use the observed fields.`),
      );
      const byType = new Map<string, Set<string>>();
      const all = new Set<string>();
      for (const i of index.items.values()) {
        const set = byType.get(i.itemType) ?? new Set<string>();
        for (const k of Object.keys(i.fields)) {
          set.add(k);
          all.add(k);
        }
        byType.set(i.itemType, set);
      }
      details.push(t(`Campos distintos observados en ítems: ${all.size}, en ${byType.size} tipos de ítem.`, `Distinct fields found in items: ${all.size} across ${byType.size} item types.`));
      const fieldsLabel = t("Lista de campos observados", "Observed fields");
      details.push(`<details><summary>${fieldsLabel}</summary>${[...all].sort().map(code).join(", ")}</details>`);
      const annFields = new Set<string>();
      for (const a of annotations) Object.keys(a.fields).forEach((k) => annFields.add(k));
      const annotationFieldsLabel = t(`Campos observados en anotaciones (${annFields.size})`, `Observed annotation fields (${annFields.size})`);
      details.push(`<details><summary>${annotationFieldsLabel}</summary>${[...annFields].sort().map(code).join(", ")}</details>`);
      return { status: "info", details };
    }),
  );

  checks.push(
    await guard("sync", t("Sincronización incremental (since y /deleted)", "Incremental sync (since and /deleted)"), async () => {
      const v = index.libraryVersion;
      const st = index.stats();
      const total = st.items + st.attachments + st.notes + st.annotations;
      const count = async (since: number) => {
        const r = await source.getOk("/items", { since, limit: 1, includeTrashed: 1 });
        const n = Number(r.headers["total-results"]);
        return Number.isFinite(n) ? n : null;
      };
      const none = await count(v);
      const past = Math.max(0, v - 300);
      const some = await count(past);
      const del = await source.get("/deleted", { since: past });
      const delOk = del.status >= 200 && del.status < 300 && !!del.json && typeof del.json === "object";
      const deletedCounts = delOk
        ? Object.entries(del.json as Record<string, unknown[]>)
          .filter(([, a]) => Array.isArray(a) && a.length)
          .map(([k, a]) => `${k}: ${a.length}`).join(", ")
        : "";
      const deletedSummary = deletedCounts || t("sin borrados", "no deletions");
      const deletedResult = delOk
        ? t(`funciona (${deletedSummary})`, `works (${deletedSummary})`)
        : t(`no disponible (estado ${del.status})`, `unavailable (status ${del.status})`);
      const details = [
        t(`Versión de la biblioteca: ${v}.`, `Library version: ${v}.`),
        t(`Con since=${v} (nada nuevo) la API devuelve ${none ?? "?"} elementos.`, `With since=${v} (nothing new), the API returns ${none ?? "?"} records.`),
        t(`Con since=${past} devuelve ${some ?? "?"} de ${total}.`, `With since=${past}, the API returns ${some ?? "?"} of ${total}.`),
        `/deleted?since=${past}: ${deletedResult}.`,
      ];
      if (!delOk) {
        const keys = await source.fetchKeys("/items");
        if (keys && keys.size >= total * 0.9) {
          details.push(t(`format=keys devuelve ${keys.size} claves de ${total}.`, `format=keys returns ${keys.size} of ${total} keys.`));
          if (none !== null && none < total * 0.9) return { status: "ok", details: [...details, t("Sin /deleted, los borrados se detectan comparando la lista de claves: la sincronización traerá solo los cambios.", "Without /deleted, sync detects deletions by comparing key lists and fetches only changes.")] };
        } else {
          details.push(`format=keys ${keys ? t(`devuelve solo ${keys.size} claves de ${total}`, `returns only ${keys.size} of ${total} keys`) : t("no está disponible", "is unavailable")}.`);
        }
        return { status: "warn", details: [...details, t("Sin /deleted ni lista de claves no se pueden detectar borrados: al sincronizar se recargará toda la biblioteca.", "Without /deleted or a key list, sync cannot detect deletions and will reload the entire library.")] };
      }
      if (none === null || some === null) return { status: "warn", details: [...details, t("La API no informa del total: no se puede comprobar `since`.", "The API does not report the total, so `since` cannot be verified.")] };
      if (none >= total * 0.9) return { status: "warn", details: [...details, t("La API parece ignorar `since` y devolver todo: la sincronización funciona, pero no será más rápida.", "The API appears to ignore `since` and return everything. Sync will work at the same speed as a full reload.")] };
      return { status: "ok", details: [...details, t("`since` se respeta: la sincronización traerá solo los cambios.", "The API respects `since`, so sync will fetch only changes.")] };
    }),
  );

  checks.push(
    await guard("integrity", t("Integridad de los datos", "Data integrity"), async () => {
      const d = index.diagnostics;
      const orphanAttachmentAnnotations = d.orphanAttachments.reduce((n, k) => n + (index.attachments.get(k)?.annotationKeys.length ?? 0), 0);
      const details = [
        t(`Adjuntos sin ítem padre (PDF sueltos): ${d.standaloneAttachments.length}, con ${d.annotationsOfStandalone.length} anotaciones.`, `Attachments without a parent item (standalone PDFs): ${d.standaloneAttachments.length}, with ${d.annotationsOfStandalone.length} annotations.`),
        t(
          `Adjuntos huérfanos (padre ausente): ${d.orphanAttachments.length}, con ${orphanAttachmentAnnotations} anotaciones.`,
          `Orphaned attachments (missing parent): ${d.orphanAttachments.length}, with ${orphanAttachmentAnnotations} annotations.`,
        ),
        t(`Anotaciones huérfanas (adjunto ausente): ${d.orphanAnnotations.length}.`, `Orphaned annotations (missing attachment): ${d.orphanAnnotations.length}.`),
        t(`Entidades que no se pudieron normalizar: ${d.failed.length}.`, `Records that could not be normalized: ${d.failed.length}.`),
        ...d.failed.slice(0, 5).map((f) => `${f.key}: ${f.error}`),
      ];
      const seen = new Map<string, number>();
      for (const a of annotations) {
        const k = `${a.parentKey}|${a.sortIndex}`;
        seen.set(k, (seen.get(k) ?? 0) + 1);
      }
      const ties = [...seen.values()].filter((n) => n > 1).length;
      details.push(t(`Grupos de anotaciones con el mismo sortIndex en un adjunto: ${ties} (se desempatan por fecha de alta y clave).`, `Groups of annotations with the same sortIndex in an attachment: ${ties} (ties are broken by date added and key).`));
      if (d.orphanAttachments.length) {
        const parents = new Set(d.orphanAttachments.map((k) => index.attachments.get(k)?.parentKey ?? ""));
        const trash = await source.get("/items/trash", { format: "keys" });
        if (trash.status >= 200 && trash.status < 300) {
          const keys = new Set(trash.text.match(/\b[A-Z0-9]{8}\b/g) ?? []);
          const inTrash = [...parents].filter((k) => keys.has(k)).length;
          details.push(t(`Padres ausentes: ${parents.size}; de ellos están en la papelera: ${inTrash}.`, `Missing parents: ${parents.size}, including ${inTrash} in the trash.`));
        } else {
          details.push(t(`Padres ausentes: ${parents.size}; no pude consultar la papelera (estado ${trash.status}).`, `Missing parents: ${parents.size}. Could not check the trash (status ${trash.status}).`));
        }
        const examples = [...parents].slice(0, 5).map(code).join(", ");
        details.push(t(`Ejemplos de padres ausentes: ${examples}.`, `Examples of missing parents: ${examples}.`));
      }
      const bad = d.failed.length > 0;
      const warn = d.orphanAttachments.length + d.orphanAnnotations.length > 0 || d.annotationsOfStandalone.length > 0;
      return { status: bad ? "fail" : warn ? "warn" : "ok", details };
    }),
  );

  // Un único aviso en vez de varios errores iguales cuando Zotero está cerrado.
  const skipped = checks.filter((c) => c.offline);
  if (skipped.length) {
    const skippedTitles = skipped.map((c) => c.title).join("; ");
    checks.unshift({
      id: "offline",
      title: t("Zotero no está abierto", "Zotero is closed"),
      status: "info",
      details: [
        t(
          `Se omiten las comprobaciones que necesitan la API local (${skipped.length}): ${skippedTitles}.`,
          `Skipped ${skipped.length} checks that require the local API: ${skippedTitles}.`,
        ),
        t("El resto sale de la copia de datos en disco, que es lo que usa el plugin sin conexión. La bibliografía formateada solo se puede obtener con Zotero abierto.", "The remaining checks use the on-disk copy that the plugin uses while offline. Formatted bibliographies are only available when Zotero is open."),
        t("Para ejecutarlas, abre Zotero (con «Permitir que otras aplicaciones de este equipo se comuniquen con Zotero» activada) y vuelve a generar el informe.", "To run these checks, open Zotero with “Allow other applications on this computer to communicate with Zotero” enabled and generate the report again."),
      ],
    });
  }
  return checks;
}

function tally<T>(list: T[], key: (x: T) => string): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const x of list) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

const day = (s: string) => s.slice(0, 10);

/**
 * Datos para averiguar de dónde salen los colores que no son de los ocho estándar:
 * ítem o PDF suelto, autor de la anotación, fechas de alta y adjuntos implicados.
 * No concluye nada: solo muestra la evidencia.
 */
function colorOrigin(index: LibraryIndex, annotations: ZoteroAnnotation[]): Omit<Check, "id" | "title"> {
  const odd = annotations.filter((a) => !a.colorExact);
  if (!odd.length) return { status: "ok", details: [t("Todas las anotaciones usan los ocho colores estándar de Zotero.", "All annotations use Zotero’s eight standard colors.")] };
  const standard = annotations.filter((a) => a.colorExact);
  const standalone = new Set(index.diagnostics.standaloneAttachments);
  const withAuthor = (l: ZoteroAnnotation[]) => l.filter((a) => a.authorName).length;
  const range = (l: ZoteroAnnotation[]) => {
    const d = l.map((a) => a.dateAdded).filter(Boolean).sort();
    return d.length ? `${day(d[0])} → ${day(d[d.length - 1])}` : t("sin fechas", "no dates");
  };
  const oddWithAuthor = withAuthor(odd);
  const standardWithAuthor = withAuthor(standard);
  const oddDates = range(odd);
  const standardDates = range(standard);
  const details = [
    t(`Anotaciones con color no estándar: ${odd.length} de ${annotations.length}.`, `Annotations with a nonstandard color: ${odd.length} of ${annotations.length}.`),
    t(`Con annotationAuthorName relleno: ${oddWithAuthor} de ${odd.length} no estándar y ${standardWithAuthor} de ${standard.length} estándar. Si el campo solo viene relleno en las no estándar, apunta a anotaciones importadas de un PDF anotado con otro programa (hipótesis: esta lista sirve para confirmarlo o descartarlo).`, `With an annotationAuthorName value: ${oddWithAuthor} of ${odd.length} nonstandard and ${standardWithAuthor} of ${standard.length} standard annotations. If only nonstandard annotations have this field, they may have been imported from a PDF annotated in another program. Use this list to test that hypothesis.`),
    t(`Fechas de alta: no estándar ${oddDates}; estándar ${standardDates}.`, `Dates added: nonstandard ${oddDates}, standard ${standardDates}.`),
  ];
  const mixedCache = new Map<string, boolean>();
  const hasStandard = (parentKey: string): boolean => {
    if (!mixedCache.has(parentKey)) {
      const att = index.attachments.get(parentKey);
      mixedCache.set(parentKey, !!att && att.annotationKeys.some((k) => index.annotations.get(k)?.colorExact));
    }
    return mixedCache.get(parentKey)!;
  };
  const byHex = new Map<string, ZoteroAnnotation[]>();
  for (const a of odd) byHex.set(a.color, [...(byHex.get(a.color) ?? []), a]);
  for (const [hex, list] of [...byHex.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const inStandalone = list.filter((a) => standalone.has(a.parentKey)).length;
    const authors = tally(list, (a) => a.authorName || t("(vacío)", "(empty)")).slice(0, 4).map(([k, n]) => `${code(k)}: ${n}`).join(", ");
    const types = tally(list, (a) => a.type || "?").map(([k, n]) => `${k}: ${n}`).join(", ");
    const parents = tally(list, (a) => a.parentKey);
    const mixed = parents.filter(([k]) => hasStandard(k)).length;
    const dates = range(list);
    details.push(t(
      `${code(hex)} (${list.length}, más cercano: ${list[0].colorCategory}): tipos ${types}; en PDF de un ítem: ${list.length - inStandalone}, en PDF suelto: ${inStandalone}; fechas ${dates}; autores ${authors}; adjuntos implicados: ${parents.length}, de ellos con anotaciones de color estándar también: ${mixed}.`,
      `${code(hex)} (${list.length}, closest match: ${list[0].colorCategory}): types ${types}. PDFs with a parent item: ${list.length - inStandalone}. Standalone PDFs: ${inStandalone}. Dates: ${dates}. Authors: ${authors}. Affected attachments: ${parents.length}, including ${mixed} that also have standard colors.`,
    ));
    for (const [pk, n] of parents.slice(0, 3)) {
      const att = index.attachments.get(pk);
      const itemKey = att?.parentKey ?? null;
      const title = itemKey ? index.items.get(itemKey)?.title || t("(sin título)", "(untitled)") : t("(PDF suelto)", "(standalone PDF)");
      const file = code(att?.filename || att?.title || pk);
      details.push(t(
        `  ${code(hex)} en ${file} — ${clip(title, 80)}: ${n}.`,
        `  ${code(hex)} in ${file} — ${clip(title, 80)}: ${n}.`,
      ));
    }
  }
  return { status: "warn", details };
}

const ICON: Record<CheckStatus, string> = { ok: "✅", warn: "⚠️", fail: "❌", info: "ℹ️" };

export function renderReport(checks: Check[], meta: { date: string; pluginVersion: string }): string {
  const lines = [
    t("# Zotero Library — informe de verificación", "# Zotero Library — verification report"),
    "",
    t(`Generado: ${meta.date} · plugin ${meta.pluginVersion}`, `Generated: ${meta.date} · plugin ${meta.pluginVersion}`),
    "",
    t("Resumen: ", "Summary: ") + (["ok", "warn", "fail", "info"] as CheckStatus[]).map((s) => `${ICON[s]} ${checks.filter((c) => c.status === s).length}`).join(" · "),
    "",
  ];
  for (const c of checks) {
    lines.push(`## ${ICON[c.status]} ${c.title}`, "");
    for (const d of c.details) lines.push(d.startsWith("<details>") ? d : d.startsWith("  ") ? `  - ${d.trim()}` : `- ${d}`);
    lines.push("");
  }
  return lines.join("\n");
}
