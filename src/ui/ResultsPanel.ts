import { t } from "../i18n";
import { groupDisplayLabel } from "../filter/sortGroup";
import { templateFileName, type TemplateKind } from "../template/choices";
import { fileLinkToPath } from "../template/links";
import { helpButton, helpRow } from "./floating";
import { CONTENT_SCOPES, contentTerms, parseContentQuery, type ContentScope } from "../filter/content";
import type { AnnotationGroupKey, AnnotationSortKey, Group, ItemGroupKey, ItemSortKey } from "../filter/sortGroup";
import type { ZoteroAnnotation, ZoteroItem } from "../model/types";
import { OUTPUT_KINDS, type OutputKind, type OutputRequest, type OutputScope } from "../output/build";
import { LINK_TEMPLATES, LINK_TEMPLATE_PREFIX, linkTemplateById } from "../template/linkTemplates";
import type { OutputAction } from "../output/OutputService";
import { trace } from "../log";
import type { PanelHost } from "./ItemsPanel";
import { highlightTerms } from "./highlight";
import { ANNOTATION_GROUPS, ANNOTATION_SORTS, ITEM_GROUPS, ITEM_SORTS } from "./options";
import { toggleInList, type Derived, type ViewState } from "./state";
import { actionButton, segmented, selectControl, type Segmented, type SelectControl } from "./widgets";

/** Cómo se dibuja el contenido de una tarjeta (lo aporta la vista, que tiene las plantillas). */
export interface CardRenderer {
  /**
   * Huella de todo lo que afecta al aspecto de una tarjeta de anotación (datos, plantillas, ajustes).
   * Si se da, las tarjetas ya dibujadas con la misma huella se reutilizan en vez de dibujarse de nuevo.
   */
  signature?: string;
  itemSignature?(item: ZoteroItem): string;
  item(body: HTMLElement, item: ZoteroItem): Promise<void>;
  annotation(body: HTMLElement, annotation: ZoteroAnnotation, position: number): Promise<void>;
}

export interface ResultsHost extends PanelHost {
  toggleTag(tag: string): void;
  /** Plantillas habilitadas y existentes para esta función. */
  templateNames(kind: TemplateKind): string[];
  /** Saca el contenido (copiar, insertar, nota nueva) y devuelve el resumen para mostrar */
  runOutput(action: OutputAction, request: OutputRequest, scope: OutputScope): Promise<string>;
  /** Guarda las marcas de tarjetas en el estado sin redibujar nada (la tarjeta ya cambió de aspecto) */
  setMarks(marks: Partial<Pick<ViewState, "markedItems" | "markedAnnotations">>): void;
  /** Abre el explorador de datos con las variables de un ítem o de una anotación */
  explore(kind: "item" | "annotation", key: string): void;
  /** Abre un archivo local (los enlaces «Local» de las tarjetas, que Obsidian no abre por sí solo) */
  openLocal(path: string): void;
}

const COMMON_STYLES = ["apa", "chicago-author-date", "iso690-author-date-es", "modern-language-association", "harvard-cite-them-right"];

interface CardGroup { id: string; label: string; count: number }
type CardBlock = { id: string; group?: CardGroup } & (
  | { type: "item"; item: ZoteroItem }
  | { type: "annotation"; annotation: ZoteroAnnotation; position: number }
);

interface ScrollAnchor { id: string; offset: number }
interface MountedCard {
  el: HTMLElement;
  signature?: string;
}

const SLICE_CARDS = 4;
const SLICE_MS = 6;

/** Número de tarjetas por página de resultados. */
export const CHUNK = 30;
/** Tarjetas de anotación que se guardan ya dibujadas */
const CARD_CACHE_LIMIT = 800;

/** Panel de resultados: alterna entre metadata de ítems y anotaciones. */
export class ResultsPanel {
  readonly el: HTMLElement;
  private readonly modeSeg: Segmented<"item" | "annotation">;
  private readonly renderSel: HTMLSelectElement;
  private readonly summary: HTMLElement;
  private readonly itemSort: SelectControl<ItemSortKey>;
  private readonly annSort: SelectControl<AnnotationSortKey>;
  private readonly itemGroup: SelectControl<ItemGroupKey>;
  private readonly annGroup: SelectControl<AnnotationGroupKey>;
  private readonly dirBtn: HTMLElement;
  private readonly contentInput: HTMLInputElement;
  private readonly contentScope: SelectControl<ContentScope>;
  /** Palabras de la búsqueda de contenido (normalizadas) que se resaltan en las tarjetas */
  private terms: string[] = [];
  private readonly body: HTMLElement;
  private readonly kindSel: SelectControl<OutputKind>;
  private readonly tplSel: HTMLSelectElement;
  private readonly styleBox: HTMLElement;
  private readonly styleInput: HTMLInputElement;
  private readonly outputButtons: HTMLElement[] = [];
  private readonly outputStatus: HTMLElement;
  private token = 0;
  private blocks: CardBlock[] = [];
  private cursor = 0;
  private renderer: CardRenderer | null = null;
  private observer: IntersectionObserver | null = null;
  private pageStart = 0;
  private scrollIntent = 0;
  private readonly groups = new Map<string, HTMLElement>();
  private readonly mounted = new Map<string, MountedCard>();
  private readonly cardIds = new WeakMap<HTMLElement, string>();
  /** Tarjetas de anotación ya dibujadas (clave → contenido): reagrupar u ordenar no obliga a dibujarlas otra vez */
  private readonly cardCache = new Map<string, HTMLElement>();
  private cacheSignature: string | undefined;
  private cacheHits = 0;
  /** Medidas del último dibujado (solo para el registro de diagnóstico) */
  private blocksMs = 0;
  private chunkNo = 0;
  /** Claves de lo que se ve ahora en el modo actual: las marcas que no están aquí están ocultas por los filtros */
  private visible = new Set<string>();
  private readonly marksBar: HTMLElement;
  private readonly marksText: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly host: ResultsHost,
  ) {
    this.el = parent.createDiv({ cls: "zl-panel zl-results" });
    const head = this.el.createDiv({ cls: "zl-panel-head" });
    head.createEl("h3", { text: t("Resultados", "Results") });
    this.summary = head.createSpan({ cls: "zl-count zl-results-count" });
    this.modeSeg = segmented(head, [
      { value: "item", label: t("Ítems", "Items") },
      { value: "annotation", label: t("Anotaciones", "Annotations") },
    ], (v) => this.host.patch({ mode: v }));

    head.appendChild(this.summary);
    const bar = this.el.createDiv({ cls: "zl-toolbar" });
    this.itemSort = selectControl(bar, ITEM_SORTS, (v) => this.host.patch({ itemSort: { ...this.host.state().itemSort, key: v } }));
    this.annSort = selectControl(bar, ANNOTATION_SORTS, (v) => this.host.patch({ annotationSort: { ...this.host.state().annotationSort, key: v } }));
    this.dirBtn = actionButton(bar, "↑", () => {
      const s = this.host.state();
      if (s.mode === "item") this.host.patch({ itemSort: { ...s.itemSort, dir: s.itemSort.dir === "asc" ? "desc" : "asc" } });
      else this.host.patch({ annotationSort: { ...s.annotationSort, dir: s.annotationSort.dir === "asc" ? "desc" : "asc" } });
    }, t("Invertir el orden", "Reverse sort order"));
    this.itemGroup = selectControl(bar, ITEM_GROUPS, (v) => this.host.patch({ itemGroup: v }));
    this.annGroup = selectControl(bar, ANNOTATION_GROUPS, (v) => this.host.patch({ annotationGroup: v }));
    this.renderSel = bar.createEl("select", { cls: "dropdown zl-select zl-render-template", attr: { title: t("Plantilla para visualizar las tarjetas del modo actual; no cambia la plantilla de salida", "Template used to display cards in the current mode"), "aria-label": t("Plantilla de visualización", "Display template") } });
    this.renderSel.addEventListener("change", () => this.host.patch(this.host.state().mode === "item" ? { renderItemTemplate: this.renderSel.value } : { renderAnnotationTemplate: this.renderSel.value }));

    // --- Búsqueda de contenido de las anotaciones ---
    const find = this.el.createDiv({ cls: "zl-content-search" });
    const contentField = find.createDiv({ cls: "zl-field" });
    this.contentInput = contentField.createEl("input", { type: "search", cls: "zl-input", placeholder: t("Buscar anotaciones…", "Search annotations…"), attr: { "aria-label": t("Buscar en anotaciones", "Search annotations") } });
    this.contentInput.addEventListener("input", () => this.host.patch({ contentSearch: this.contentInput.value }));
    helpButton(contentField, (box) => {
      box.createDiv({ cls: "zl-help-title", text: t("Buscar en las anotaciones", "Search annotations") });
      helpRow(box, t("clase obrera", "working class"), t("palabras separadas: deben aparecer todas", "each word must appear"));
      helpRow(box, t("clase | proletariado", "class | proletariat"), t("| separa alternativas: basta con una", "| separates alternatives. Any of them can match"));
      helpRow(box, t("mayúsculas y tildes", "case and accents"), t("no cuentan: «Revolución» = «revolucion»", "ignored, so “Café” matches “cafe”"));
    }, t("Ayuda de la búsqueda", "Search help"));
    this.contentScope = selectControl(find, CONTENT_SCOPES, (v) => this.host.patch({ contentScope: v }));

    // --- Salida: copiar, insertar en la nota activa, nota nueva ---
    const out = this.el.createDiv({ cls: "zl-output" });
    out.createSpan({ cls: "zl-output-label", text: t("Salida", "Output") });
    this.kindSel = selectControl(out, OUTPUT_KINDS, (v) => this.host.patch({ outputKind: v }));
    this.tplSel = out.createEl("select", { cls: "dropdown zl-select zl-output-template", attr: { title: t("Plantilla de impresión", "Output template") } });
    this.tplSel.addEventListener("change", () => {
      const s = this.host.state();
      this.host.patch({ outputTemplates: { ...s.outputTemplates, [s.outputKind]: this.tplSel.value } });
    });
    this.styleBox = out.createDiv({ cls: "zl-output-style" });
    this.styleInput = this.styleBox.createEl("input", { type: "text", cls: "zl-input", placeholder: t("Estilo (los ajustes)", "Style (from settings)"), attr: { list: "zl-styles", title: t("Estilo bibliográfico (identificador CSL)", "Bibliography style (CSL identifier)") } });
    this.styleInput.addEventListener("input", () => this.host.patch({ outputStyle: this.styleInput.value.trim() }));
    const dl = this.styleBox.createEl("datalist", { attr: { id: "zl-styles" } });
    for (const st of COMMON_STYLES) dl.createEl("option", { value: st });
    this.outputButtons.push(
      actionButton(out, t("Copiar", "Copy"), () => void this.fire("copy", this.outputScope()), t("Copia el resultado al portapapeles", "Copy the result to the clipboard")),
      actionButton(out, t("Insertar en la nota", "Insert into note"), () => void this.fire("insert", this.outputScope()), t("Inserta el resultado en el cursor de la nota activa", "Insert the result at the cursor in the active note")),
      actionButton(out, t("Nueva nota", "New note"), () => void this.fire("note", this.outputScope()), t("Crea una nota con el resultado", "Create a note with the result")),
    );
    // Marcas: el contador y el botón para quitarlas (solo aparecen si hay alguna)
    this.marksBar = this.el.createDiv({ cls: "zl-marks is-hidden" });
    this.marksText = this.marksBar.createSpan({ cls: "zl-marks-text" });
    actionButton(this.marksBar, t("Quitar marcas", "Clear marks"), () => this.clearMarks(), t("Quita las marcas de este modo", "Clear marks for the current mode"));
    this.outputStatus = this.el.createDiv({ cls: "zl-output-status" });

    this.body = this.el.createDiv({ cls: "zl-results-body" });
    // Una compensación de altura nunca debe deshacer un gesto del lector.
    for (const event of ["wheel", "touchstart", "pointerdown", "keydown"]) {
      this.body.addEventListener(event, () => this.scrollIntent++, { passive: true, capture: true });
    }
    // Los enlaces «Local» (file://) no los abre Obsidian de forma fiable: se abren con el sistema, igual que desde el menú del ítem.
    this.body.addEventListener(
      "click",
      (e) => {
        const a = (e.target as HTMLElement | null)?.closest?.("a");
        const path = a ? fileLinkToPath(a.getAttribute("href") ?? "", typeof process !== "undefined" ? process.platform : "linux") : null;
        if (!path) return;
        e.preventDefault();
        e.stopPropagation();
        this.host.openLocal(path);
      },
      true,
    );
    // Doble clic sobre una tarjeta: la marca (o desmarca) para la salida.
    this.body.addEventListener("dblclick", (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      // Los enlaces, botones, insignias e imágenes tienen su propio gesto.
      if (target?.closest?.("a, button, input, img, .zl-badge, .zl-card-actions, .internal-embed, .image-embed")) return;
      const card = target?.closest?.(".zl-card") as HTMLElement | null;
      const kind = card?.getAttribute("data-kind");
      const key = card?.getAttribute("data-key");
      if (!card || !key || (kind !== "item" && kind !== "annotation")) return;
      // El doble clic selecciona una palabra: se quita para que no quede texto seleccionado.
      card.ownerDocument.defaultView?.getSelection()?.removeAllRanges();
      this.toggleMark(kind, key);
    });
  }

  /** Contenido ya dibujado de una tarjeta, si no está ahora mismo en pantalla (una anotación puede salir en varios grupos). */
  private takeCached(key: string): HTMLElement | null {
    const el = this.cardCache.get(key);
    if (!el || el.isConnected || this.body.contains(el)) return null;
    this.cardCache.delete(key); // se reinserta como la más reciente
    this.cardCache.set(key, el);
    return el;
  }

  private putCached(key: string, el: HTMLElement): void {
    this.cardCache.delete(key);
    this.cardCache.set(key, el);
    while (this.cardCache.size > CARD_CACHE_LIMIT) {
      const oldest = this.cardCache.keys().next().value;
      if (oldest === undefined) break;
      this.cardCache.delete(oldest);
    }
  }

  /** Lo que tardó en preparar la lista de bloques (agrupar y numerar) en el último dibujado */
  get lastBlocksMs(): number {
    return this.blocksMs;
  }

  /** Cuántas tarjetas del último dibujado salieron de la caché */
  get cachedCards(): number {
    return this.cacheHits;
  }

  private markList(kind: "item" | "annotation"): string[] {
    const s = this.host.state();
    return kind === "item" ? s.markedItems : s.markedAnnotations;
  }

  private toggleMark(kind: "item" | "annotation", key: string): void {
    const list = toggleInList(this.markList(kind), key);
    this.host.setMarks(kind === "item" ? { markedItems: list } : { markedAnnotations: list });
    const marked = list.includes(key);
    for (const copy of this.body.querySelectorAll<HTMLElement>(".zl-card")) {
      if (copy.dataset.kind === kind && copy.dataset.key === key) this.paintMark(copy, marked);
    }
    this.refreshMarks();
  }

  /** Aspecto de una tarjeta marcada: barra de acento y fondo teñido con el color de la anotación (sin insignia de texto). */
  private paintMark(card: HTMLElement, marked: boolean): void {
    card.toggleClass("is-marked", marked);
  }

  /** Alcance de «Copiar», «Insertar» y «Nueva nota»: las marcadas si las hay (se vean o no); si no, todo. */
  private outputScope(): OutputScope {
    const marks = this.markList(this.host.state().mode);
    if (!marks.length) return { type: "all" };
    const mode = this.host.state().mode;
    return { type: "marked", mode, items: mode === "item" ? marks : [], annotations: mode === "annotation" ? marks : [] };
  }

  private clearMarks(): void {
    const mode = this.host.state().mode;
    this.host.setMarks(mode === "item" ? { markedItems: [] } : { markedAnnotations: [] });
    for (const card of this.body.querySelectorAll<HTMLElement>(`.zl-card.is-marked[data-kind="${mode}"]`)) this.paintMark(card, false);
    this.refreshMarks();
  }

  /** Contador de marcadas, aviso de las ocultas, ayudas de los botones y contador de cada grupo. */
  private refreshMarks(): void {
    const mode = this.host.state().mode;
    const stored = this.markList(mode);
    const hidden = stored.filter((k) => !this.visible.has(k)).length;
    const markedLabel = (n: number) => t(`${n} marcada${n === 1 ? "" : "s"}`, `${n} marked`);
    this.marksBar.toggleClass("is-hidden", stored.length === 0);
    // Las marcas que los filtros ocultan se conservan y cuentan igual para la salida.
    const hiddenNote = hidden ? t(` (${hidden} no se ve${hidden === 1 ? "" : "n"} con los filtros actuales, pero se saca${hidden === 1 ? "" : "n"} igual)`,
      ` (${hidden} hidden by current filters and included in the output)`) : "";
    this.marksText.setText(stored.length ? t(`${markedLabel(stored.length)}: «Copiar», «Insertar» y «Nueva nota» usan solo las marcadas${hiddenNote}.`,
      `${markedLabel(stored.length)}. Copy, Insert into note and New note use only marked cards${hiddenNote}.`) : "");
    const what = stored.length > 0 ? t("las tarjetas marcadas", "the marked cards") : t("el resultado", "the result");
    const [copy, insert, note] = this.outputButtons;
    copy?.setAttribute("title", t(`Copia ${what} al portapapeles`, `Copy ${what} to the clipboard`));
    insert?.setAttribute("title", t(`Inserta ${what} en el cursor de la nota activa`, `Insert ${what} at the cursor in the active note`));
    note?.setAttribute("title", t(`Crea una nota con ${what}`, `Create a note with ${what}`));
    // Un grupo plegado esconde sus marcas: su encabezado cuenta las que tiene.
    for (const wrap of this.body.querySelectorAll<HTMLElement>(".zl-group-wrap")) {
      const n = wrap.querySelectorAll(".zl-card.is-marked").length;
      wrap.querySelector(".zl-group")?.setAttribute("data-marked", n ? ` · ${markedLabel(n)}` : "");
    }
  }

  /** Lanza una salida y muestra su resumen (o el error) junto a los botones. */
  private async fire(action: OutputAction, scope: OutputScope, override: Partial<OutputRequest> = {}): Promise<void> {
    const s = this.host.state();
    // Los botones de cada tarjeta: un ítem usa el tipo elegido (salvo «solo anotaciones»); una anotación, siempre «solo anotaciones»
    // (salvo con «Enlace Markdown», que también vale para anotaciones).
    const kind: OutputKind =
      s.outputKind === "link" ? "link" : scope.type === "annotation" ? "annotations" : scope.type === "item" && s.outputKind === "annotations" ? "full" : s.outputKind;
    const request: OutputRequest = { kind, mode: s.mode, template: s.outputTemplates[kind] ?? "", style: s.outputStyle, ...override };
    this.outputStatus.setText(t("Preparando…", "Preparing…"));
    this.outputStatus.toggleClass("is-error", false);
    try {
      this.outputStatus.setText(`✓ ${await this.host.runOutput(action, request, scope)}${scope.type === "marked" ? t(" · solo las marcadas", " · marked cards only") : ""}`);
    } catch (e) {
      this.outputStatus.setText(`⚠️ ${(e as Error).message}`);
      this.outputStatus.toggleClass("is-error", true);
    }
  }

  /** Contenedor desplazable, para delegar clics (enlaces internos de las tarjetas). */
  get scrollEl(): HTMLElement {
    return this.body;
  }

  /** Cuántas tarjetas hay dibujadas ahora mismo. */
  get renderedCards(): number {
    return this.body.querySelectorAll(".zl-card").length;
  }

  /** Detiene lotes y caché pendientes desde la petición, antes de preparar otro motor. */
  invalidateRendering(): void {
    this.token++;
    this.renderer = null;
    this.observer?.disconnect();
    this.observer = null;
  }

  updateOutput(s: ViewState): void {
    // Barra de salida
    this.kindSel.set(s.outputKind);
    const names = this.host.templateNames(s.outputKind);
    this.tplSel.empty();
    this.tplSel.createEl("option", { text: t("Por defecto", "Default"), value: "", attr: { title: t("La plantilla incluida en el plugin", "The template included with the plugin") } });
    // «Enlace Markdown» trae cinco plantillas con nombre propio, además de las de la carpeta de plantillas
    if (s.outputKind === "link") for (const t of LINK_TEMPLATES) this.tplSel.createEl("option", { text: t.label, value: LINK_TEMPLATE_PREFIX + t.id });
    for (const n of names) this.tplSel.createEl("option", { text: templateFileName(n), value: n, attr: { title: n } });
    const chosen = s.outputTemplates[s.outputKind] ?? "";
    this.tplSel.value = names.includes(chosen) || (s.outputKind === "link" && linkTemplateById(chosen)) ? chosen : "";
    this.styleBox.toggleClass("is-hidden", s.outputKind !== "bibliography");
    this.tplSel.toggleClass("is-hidden", false);
    if (this.styleInput.value !== s.outputStyle && this.styleInput.ownerDocument.activeElement !== this.styleInput) this.styleInput.value = s.outputStyle;
  }

  async update(d: Derived, s: ViewState, renderer: CardRenderer): Promise<void> {
    const token = ++this.token;
    this.renderer = renderer;
    if (renderer.signature !== this.cacheSignature) {
      this.cardCache.clear();
      this.cacheSignature = renderer.signature;
    }
    this.cacheHits = 0;
    const isItem = s.mode === "item";
    this.modeSeg.set(s.mode);
    const renderChosen = isItem ? s.renderItemTemplate : s.renderAnnotationTemplate;
    this.renderSel.empty();
    this.renderSel.createEl("option", { value: "", text: t("Visualización: por defecto", "Display: default") });
    const renderNames = this.host.templateNames(s.mode);
    for (const name of renderNames) this.renderSel.createEl("option", { value: name, text: templateFileName(name), attr: { title: name } });
    this.renderSel.value = renderNames.includes(renderChosen) ? renderChosen : "";
    this.itemSort.el.toggleClass("is-hidden", !isItem);
    this.annSort.el.toggleClass("is-hidden", isItem);
    this.itemGroup.el.toggleClass("is-hidden", !isItem);
    this.annGroup.el.toggleClass("is-hidden", isItem);
    this.itemSort.set(s.itemSort.key);
    this.annSort.set(s.annotationSort.key);
    this.itemGroup.set(s.itemGroup);
    this.annGroup.set(s.annotationGroup);
    if (this.contentInput.value !== s.contentSearch && this.contentInput.ownerDocument.activeElement !== this.contentInput) this.contentInput.value = s.contentSearch;
    this.contentScope.set(s.contentScope);
    this.terms = contentTerms(parseContentQuery(s.contentSearch));
    const dir = isItem ? s.itemSort.dir : s.annotationSort.dir;
    this.dirBtn.setText(dir === "asc" ? "↑" : "↓");

    // La salida puede haber cambiado durante la preparación asíncrona del motor.
    this.updateOutput(this.host.state());
    for (const b of this.outputButtons) (b as HTMLButtonElement).disabled = d.selectedItems.length === 0;

    this.observer?.disconnect();
    const anchor = this.scrollAnchor();
    this.body.querySelector(".zl-more")?.remove();
    this.body.querySelector(".zl-empty")?.remove();
    this.body.querySelector(".zl-previous")?.remove();
    this.visible = new Set(isItem ? d.results.items.map((i) => i.key) : d.annotations.map((a) => a.key));
    const b0 = performance.now();
    this.blocks = this.buildBlocks(d, s);
    this.blocksMs = performance.now() - b0;
    this.chunkNo = 0;
    this.cursor = 0;
    this.refreshMarks();

    const total = [...d.results.allAnnotations.values()].reduce((n, l) => n + l.length, 0);
    if (isItem) {
      const count = d.results.items.length;
      this.summary.setText(d.selectedItems.length ? t(`${count} ítems`, `${count} ${count === 1 ? "item" : "items"}`) : "");
    } else {
      const count = d.annotations.length;
      this.summary.setText(d.selectedItems.length ? t(`${count}${count !== total ? ` de ${total}` : ""} anotaciones`,
        `${count}${count !== total ? ` of ${total}` : ""} ${total === 1 ? "annotation" : "annotations"}`) : "");
    }

    if (!this.blocks.length || !d.selectedItems.length) {
      this.body.empty();
      this.mounted.clear();
      this.groups.clear();
    }
    if (d.selectedItems.length === 0) {
      this.body.createDiv({ cls: "zl-empty", text: t("Selecciona uno o más ítems en el panel de ítems para ver aquí sus datos.", "Select one or more items in the Items panel to see their details here.") });
      return;
    }
    if (this.blocks.length === 0) {
      this.body.createDiv({ cls: "zl-empty", text: isItem ? t("No hay ítems que mostrar.", "There are no items to display.") : t("Ninguna anotación coincide con la búsqueda o las etiquetas elegidas.", "No annotations match the search or selected tags.") });
      return;
    }
    // Tras filtrar u ordenar, la tarjeta leída puede quedar a miles de posiciones.
    // Monta su página directamente y deja disponibles las páginas a cada lado.
    const rank = anchor ? this.blocks.findIndex(b => b.id === anchor.id) : -1;
    const page = Math.floor(Math.max(0, rank) / CHUNK);
    this.pageStart = Math.max(0, page - 1) * CHUNK;
    const extra = rank >= 0 && (page > 0 || rank >= CHUNK / 2) ? 1 : 0;
    this.cursor = Math.min(this.blocks.length, (page + 1 + extra) * CHUNK);
    if (anchor && rank < 0) this.body.scrollTop = 0;
    await this.renderChunk(token, this.pageStart, this.cursor, "replace", rank < 0 ? null : anchor);
  }

  private buildBlocks(d: Derived, s: ViewState): CardBlock[] {
    const blocks: CardBlock[] = [];
    const kind = s.mode === "item" ? s.itemGroup : s.annotationGroup;
    const groupFor = (g: Group<unknown>): CardGroup | undefined => g.label
      ? { id: JSON.stringify([s.mode, kind, g.key]), label: groupDisplayLabel(kind, g), count: g.entries.length }
      : undefined;
    if (s.mode === "item") {
      for (const g of d.itemGroups) {
        const group = groupFor(g);
        for (const item of g.entries) blocks.push({ type: "item", id: (group?.id ?? "item") + item.key, item, group });
      }
    } else {
      const position = new Map<string, number>();
      d.annotations.forEach((a, i) => position.set(a.key, i + 1));
      for (const g of d.annotationGroups) {
        const group = groupFor(g);
        for (const annotation of g.entries) blocks.push({ type: "annotation", id: (group?.id ?? "annotation") + annotation.key,
          annotation, position: position.get(annotation.key) ?? 0, group });
      }
    }
    return blocks;
  }

  private scrollAnchor(): ScrollAnchor | null {
    if (!this.body.scrollTop) return null;
    const bounds = this.body.getBoundingClientRect();
    if (bounds.height === 0) return null;
    // En una página profunda la búsqueda habitual toca únicamente el nodo visible.
    const hit = this.body.ownerDocument.elementFromPoint?.(bounds.left + bounds.width / 2, bounds.top + 1)?.closest<HTMLElement>(".zl-card");
    const hitId = hit && this.cardIds.get(hit);
    if (hitId && hit) return { id: hitId, offset: hit.getBoundingClientRect().top - bounds.top };
    for (const el of this.body.querySelectorAll<HTMLElement>(".zl-card")) {
      const rect = el.getBoundingClientRect();
      const id = this.cardIds.get(el);
      if (id && rect.bottom > bounds.top && rect.top < bounds.bottom && rect.height) return { id, offset: rect.top - bounds.top };
    }
    return null;
  }

  private groupBox(b: CardGroup): HTMLElement {
    const existing = this.groups.get(b.id);
    if (existing) {
      existing.querySelector(".zl-group")!.setText(`${b.label} (${b.count})`);
      return existing;
    }
    const wrap = this.body.createDiv({ cls: "zl-group-wrap" });
    const head = wrap.createEl("h4", {
      cls: "zl-group",
      text: `${b.label} (${b.count})`,
      attr: { role: "button", tabindex: "0", "aria-expanded": "true", title: t("Plegar o desplegar el grupo (no cambia lo que se saca)", "Collapse or expand the group") },
    });

    const toggle = () => {
      const folded = !wrap.hasClass("is-collapsed");
      // Cuenta antes de medir: el registro no debe sumarse al tiempo del plegado.
      const inGroup = wrap.querySelectorAll(".zl-card").length;
      const onScreen = this.body.querySelectorAll(".zl-card").length;
      const t0 = performance.now();
      wrap.toggleClass("is-collapsed", folded);
      head.setAttribute("aria-expanded", String(!folded));
      this.measureToggle(b.label, folded, t0, inGroup, onScreen);
    };
    head.addEventListener("click", toggle);
    head.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggle();
      }
    });
    wrap.createDiv({ cls: "zl-group-cards" });
    this.groups.set(b.id, wrap);
    return wrap;
  }

  private signatureFor(b: CardBlock, renderer: CardRenderer): string | undefined {
    if (b.type === "item") return renderer.itemSignature?.(b.item);
    return renderer.signature === undefined ? undefined : JSON.stringify([renderer.signature, b.annotation.key, b.position, this.terms]);
  }

  /** Reconcilia la página de lectura o añade una página contigua sin desmontar las demás. */
  private async renderChunk(token: number, from: number, to: number, action: "replace" | "previous" | "next", anchor: ScrollAnchor | null = null): Promise<void> {
    const renderer = this.renderer;
    if (!renderer || token !== this.token) return;
    const start = performance.now(), intent = this.scrollIntent;
    const blocks = this.blocks.slice(from, to);
    // Leer geometría antes de modificar el árbol evita recalcular el diseño por tarjeta.
    const heights = new Map<string, number>();
    if (anchor) {
      for (const b of blocks) {
        const old = this.mounted.get(b.id);
        if (old && old.signature !== this.signatureFor(b, renderer)) heights.set(b.id, old.el.offsetHeight);
      }
    }
    if (action === "replace") {
      const wanted = new Set(blocks.map(b => b.id));
      const wantedGroups = new Set(blocks.map(b => b.group?.id));
      for (const [id, entry] of this.mounted) {
        if (wanted.has(id)) continue;
        entry.el.remove();
        this.mounted.delete(id);
      }
      for (const [id, group] of this.groups) {
        if (wantedGroups.has(id)) continue;
        group.remove();
        this.groups.delete(id);
      }
    }
    // En la primera página solo se mueven los nodos que cambiaron de orden.
    const previous = new Map<HTMLElement, HTMLElement>();
    const place = (parent: HTMLElement, el: HTMLElement) => {
      if (action !== "next") {
        const last = previous.get(parent);
        const next = last ? last.nextElementSibling : parent.firstElementChild;
        if (next !== el) parent.insertBefore(el, next);
        previous.set(parent, el);
      }
    };
    const jobs: Array<{ block: CardBlock; entry: MountedCard; signature?: string }> = [];
    const selected = new Set(this.host.state().selectedTags);
    const initialHits = this.cacheHits;
    let anchorJob = 0;
    let currentGroup: CardGroup | undefined;
    let parent = this.body;
    for (const b of blocks) {
      if (b.group !== currentGroup) {
        currentGroup = b.group;
        parent = this.body;
        if (currentGroup) {
          const wrap = this.groupBox(currentGroup);
          place(this.body, wrap);
          parent = wrap.lastElementChild as HTMLElement;
        }
      }
      const signature = this.signatureFor(b, renderer);
      const old = this.mounted.get(b.id);
      if (b.id === anchor?.id) anchorJob = jobs.length;
      if (old && signature !== undefined && old.signature === signature) {
        place(parent, old.el);
        this.cacheHits++;
        this.paintMark(old.el, this.markList(b.type).includes(old.el.dataset.key!));
        for (const badge of old.el.querySelectorAll<HTMLElement>(".zl-badge")) badge.toggleClass("is-selected", selected.has(badge.textContent ?? ""));
        continue;
      }
      const el = parent.createDiv({ cls: "zl-card" });
      if (old) {
        const height = heights.get(b.id);
        if (height) el.style.minHeight = height + "px";
        old.el.replaceWith(el);
      }
      const entry: MountedCard = { el };
      this.mounted.set(b.id, entry);
      this.cardIds.set(el, b.id);
      place(parent, el);
      jobs.push({ block: b, entry, signature });
    }
    const restoreAnchor = () => {
      if (!anchor || intent !== this.scrollIntent) return;
      const el = this.mounted.get(anchor.id)?.el;
      if (el) this.body.scrollTop += el.getBoundingClientRect().top - this.body.getBoundingClientRect().top - anchor.offset;
    };
    restoreAnchor();
    // La zona que el lector estaba viendo recibe su contenido primero.
    const ordered = anchorJob ? [...jobs.slice(anchorJob), ...jobs.slice(0, anchorJob)] : jobs;
    let next = 0;
    while (next < ordered.length) {
      const sliceStart = performance.now();
      const pending: Promise<void>[] = [];
      do {
        const { block, entry, signature } = ordered[next++];
        pending.push(this.drawCard(block, entry, renderer, signature, token));
      } while (next < ordered.length && pending.length < SLICE_CARDS && performance.now() - sliceStart < SLICE_MS);
      await Promise.all(pending);
      if (token !== this.token) return;
      if (next < ordered.length) {
        await new Promise<void>(resolve => window.setTimeout(resolve, 0));
        if (token !== this.token) return;
      }
    }
    this.refreshMarks();
    const ms = performance.now() - start;
    if (this.chunkNo++ === 0 || ms > 200) trace.log(`vista: lote de ${blocks.length} tarjetas (${this.cacheHits - initialHits} reutilizadas) en ${ms.toFixed(0)} ms; bloques ${this.blocksMs.toFixed(0)} ms`);
    this.offerPages(token);
    restoreAnchor();
    if (action === "previous" && intent === this.scrollIntent) this.body.scrollTop = 0;
  }

  private offerPages(token: number): void {
    const add = (back: boolean) => {
      const remaining = back ? this.pageStart : this.blocks.length - this.cursor;
      if (!remaining) return;
      const control = this.body.createDiv({ cls: back ? "zl-previous" : "zl-more" });
      if (back) this.body.prepend(control);
      const load = () => {
        if (token !== this.token || control.parentElement !== this.body) return;
        this.observer?.disconnect();
        this.body.querySelector(".zl-more")?.remove();
        this.body.querySelector(".zl-previous")?.remove();
        const from = back ? Math.max(0, this.pageStart - CHUNK) : this.cursor;
        const to = back ? this.pageStart : Math.min(this.blocks.length, from + CHUNK);
        if (back) this.pageStart = from;
        else this.cursor = to;
        void this.renderChunk(token, from, to, back ? "previous" : "next");
      };
      const btn = actionButton(control, t(`${back ? "Mostrar anteriores" : "Mostrar más"} (${remaining} restantes)`, `${back ? "Show previous" : "Show more"} (${remaining} remaining)`), load);
      if (!back && typeof IntersectionObserver !== "undefined") {
        this.observer = new IntersectionObserver(entries => {
          if (entries.some(e => e.isIntersecting)) load();
        }, { root: this.body });
        this.observer.observe(btn);
      }
    };
    add(true);
    add(false);
  }

  private async drawCard(b: CardBlock, entry: MountedCard, renderer: CardRenderer, signature: string | undefined, token: number): Promise<void> {
    const card = entry.el;
    let done: Promise<void> | undefined;
    card.setAttribute("data-kind", b.type);
    card.setAttribute("data-key", b.type === "item" ? b.item.key : b.annotation.key);
    const content = card.createDiv({ cls: "zl-card-body" });
    const scope: OutputScope = b.type === "item" ? { type: "item", key: b.item.key } : { type: "annotation", key: b.annotation.key };
    if (b.type === "item") {
      done = renderer.item(content, b.item);
      if (b.item.fromAttachment) card.createDiv({ cls: "zl-attachment-note", text: t("Adjunto sin contenedor: no tiene ítem en Zotero, solo el archivo y sus anotaciones.", "Standalone attachment containing a file and its annotations, with no parent item in Zotero.") });
    } else {
      const a = b.annotation;
      if (a.color) {
        card.setCssStyles({ borderLeftColor: a.color });
        card.setCssProps({ "--zl-card-color": a.color }); // también tiñe el fondo cuando la tarjeta está marcada
      }
      card.addClass("zl-card-annotation");
      const terms = this.terms;
      // La posición y los términos resaltados forman parte de la clave: cambian lo que se ve dentro de la tarjeta.
      const cacheKey = signature;
      const cached = cacheKey ? this.takeCached(cacheKey) : null;
      if (cached) {
        content.replaceWith(cached);
        this.cacheHits++;
      } else {
        done = renderer.annotation(content, a, b.position).then(() => {
          if (token !== this.token) return;
          highlightTerms(content, terms);
          if (cacheKey && !content.querySelector(".zl-error")) this.putCached(cacheKey, content);
        });
      }
      this.renderBadges(card, a);
    }
    // Siempre lo último de la tarjeta: debajo del contenido y de las insignias.
    const actions = card.createDiv({ cls: "zl-card-actions" });
    actionButton(actions, t("Copiar", "Copy"), () => void this.fire("copy", scope), t("Copia solo este resultado", "Copy this result only"));
    actionButton(actions, t("Insertar", "Insert"), () => void this.fire("insert", scope), t("Inserta solo este resultado en la nota activa", "Insert this result only into the active note"));
    actionButton(actions, "ID", () => void this.fire("copy", scope, { kind: "link", template: `${LINK_TEMPLATE_PREFIX}id` }), b.type === "item" ? t("Copia la clave de Zotero de este ítem", "Copy this item's Zotero key") : t("Copia la clave de Zotero de esta anotación", "Copy this annotation's Zotero key"));
    actionButton(actions, t("Datos", "Data"), () => this.host.explore(b.type, b.type === "item" ? b.item.key : b.annotation.key), t("Explora las variables de esta tarjeta para usarlas en una plantilla", "Explore this card's template variables"));
    if (this.markList(b.type).includes(b.type === "item" ? b.item.key : b.annotation.key)) this.paintMark(card, true);
    await done;
    if (token !== this.token) return;
    card.style.removeProperty("min-height");
    if (!card.querySelector(".zl-error")) entry.signature = signature;
  }

  /** Mide cuánto tarda en verse un grupo plegado o desplegado (cambio de clase, estilos y pintado). */
  private measureToggle(label: string, folded: boolean, t0: number, inGroup: number, onScreen: number): void {
    const syncMs = performance.now() - t0;
    const raf = (typeof requestAnimationFrame === "function" ? requestAnimationFrame : (cb: () => void) => window.setTimeout(cb, 0)) as (cb: () => void) => unknown;
    raf(() => {
      const styleMs = performance.now() - t0;
      raf(() => {
        const paintedMs = performance.now() - t0;
        if (paintedMs < 200) return; // solo se anota lo que se nota
        trace.log(
          `vista: grupo «${label}» ${folded ? "plegado" : "desplegado"}: cambio ${syncMs.toFixed(0)} ms, ` +
            `hasta el siguiente cuadro ${styleMs.toFixed(0)} ms, hasta pintado ${paintedMs.toFixed(0)} ms ` +
            `(${inGroup} tarjetas en el grupo, ${onScreen} en pantalla)`,
        );
      });
    });
  }

  /** Insignias de las etiquetas de la anotación, (de)seleccionables. */
  private renderBadges(card: HTMLElement, a: ZoteroAnnotation): void {
    const tags = [...new Set(a.tags.map((t) => t.tag))];
    if (!tags.length) return;
    const selected = new Set(this.host.state().selectedTags);
    const box = card.createDiv({ cls: "zl-badges" });
    for (const t of tags) {
      const badge = box.createSpan({ cls: "zl-badge", text: t, attr: { title: t } });
      badge.toggleClass("is-selected", selected.has(t));
      badge.addEventListener("click", () => this.host.toggleTag(t));
    }
  }
}
