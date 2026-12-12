import { t } from "../i18n";
import { childNodes, pathExpression, previewOf, rootNodes, searchNodes, templateVariable, valueText, type ExplorerNode } from "../explorer/tree";
import { norm } from "../filter/text";
import { VirtualList } from "./VirtualList";
import { Floating } from "./floating";

/** Lo que el explorador necesita saber de la biblioteca (lo aporta el plugin). */
export interface ExplorerSource {
  itemLabel(itemKey: string): string;
  /** Contexto de una plantilla de ítem, con todas las anotaciones del ítem */
  itemContext(itemKey: string): Record<string, unknown> | null;
  /** Todos los ítems de la biblioteca, para el selector */
  libraryItems(): Array<{ key: string; label: string }>;
  /** El ítem al que pertenece una anotación (si se abre desde una tarjeta de anotación se explora su ítem completo) */
  itemKeyOfAnnotation(annotationKey: string): string | null;
}

/** Qué se copió: la variable (`{{ title }}`) o su valor (el texto de `title`). */
export type CopyKind = "variable" | "valor";

export interface ExplorerStart {
  kind: "item" | "annotation";
  key: string;
  /** Ítems seleccionados en la vista: van primero en el selector */
  selectedKeys?: string[];
}

type PickerChoice = { key: string; label: string; folded: string };

/** Hijos que se dibujan de golpe en un nodo con muchos (listas de anotaciones, etc.). */
export const EXPLORER_PAGE = 100;

/**
 * Árbol con buscador de todas las variables de una plantilla de ítem (con todas sus anotaciones). Arriba, un selector con
 * buscador sobre toda la biblioteca para cambiar de ítem sin salir de la ventana. Un clic en una variable copia
 * `{{ variable }}`. Solo DOM: lo envuelve un modal de Obsidian.
 */
export class DataExplorer {
  readonly el: HTMLElement;
  private itemKey: string;
  private readonly selectedKeys: Set<string>;
  private readonly pickBtn: HTMLElement;
  private readonly pickLabel: HTMLElement;
  private readonly pickFloat: Floating;
  private readonly pickSearch: HTMLInputElement;
  private readonly pickList: VirtualList<PickerChoice>;
  private readonly pickEmpty: HTMLElement;
  private readonly search: HTMLInputElement;
  private readonly note: HTMLElement;
  private readonly tree: HTMLElement;
  private ctx: Record<string, unknown> = {};
  private choices: PickerChoice[] | null = null;
  private pickMatches: PickerChoice[] = [];
  private pickCursor = -1;

  constructor(
    parent: HTMLElement,
    private readonly source: ExplorerSource,
    private readonly onCopy: (text: string, what: CopyKind) => void,
    start: ExplorerStart,
  ) {
    this.el = parent.createDiv({ cls: "zl-explorer" });
    this.selectedKeys = new Set(start.selectedKeys ?? []);

    // Selector de ítem: botón con el ítem actual y, al pulsarlo, un desplegable con buscador
    this.pickBtn = this.el.createEl("button", { cls: "zl-ex-pick", attr: { type: "button", title: t("Cambiar de ítem", "Change item") } });
    this.pickLabel = this.pickBtn.createSpan({ cls: "zl-ex-head" });
    this.pickBtn.createSpan({ cls: "zl-coll-chevron", text: "▾" });
    const box = this.el.createDiv({ cls: "zl-ex-picker" });
    this.pickSearch = box.createEl("input", { cls: "zl-ex-pick-search", type: "search", placeholder: t("Buscar ítem…", "Search items…"), attr: { "aria-label": t("Buscar ítem", "Search items") } });
    this.pickSearch.addEventListener("input", () => this.drawPicker());
    this.pickSearch.addEventListener("keydown", event => this.navigatePicker(event));
    this.pickList = new VirtualList(box, { rowHeight: 28, key: choice => choice.key, renderRow: (row, choice, index) => {
      row.addClass("zl-ex-pick-item"); row.setText(choice.label); row.setAttribute("title", choice.label);
      row.id = `${this.pickList.el.id}-option-${index}`;
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(index === this.pickCursor));
      row.toggleClass("is-keyboard-active", index === this.pickCursor);
      row.toggleClass("is-selected-item", this.selectedKeys.has(choice.key));
      row.toggleClass("is-current", choice.key === this.itemKey);
      row.addEventListener("mousedown", event => { event.preventDefault(); this.pickItem(choice.key); });
    } });
    this.pickList.el.addClass("zl-ex-pick-list");
    this.pickEmpty = box.createDiv({ cls: "zl-empty is-hidden", text: t("Ningún ítem coincide.", "No items match.") });
    this.pickFloat = new Floating(this.pickBtn, box, {
      container: this.el.closest<HTMLElement>(".modal") ?? this.el,
      cls: "zl-float-explorer", maxHeight: 360,
      maxWidth: () => this.el.clientWidth || 320,
      onClose: () => {
        this.pickSearch.value = "";
        this.pickSearch.setAttribute("aria-expanded", "false");
        this.pickSearch.removeAttribute("aria-activedescendant");
      },
    });
    this.pickList.el.id = `${this.pickFloat.el.id}-list`;
    this.pickList.el.setAttribute("role", "listbox");
    this.pickList.el.setAttribute("aria-label", t("Ítems de la biblioteca", "Library items"));
    this.pickSearch.setAttribute("role", "combobox");
    this.pickSearch.setAttribute("aria-autocomplete", "list");
    this.pickSearch.setAttribute("aria-controls", this.pickList.el.id);
    this.pickSearch.setAttribute("aria-expanded", "false");
    this.pickBtn.addEventListener("click", () => {
      this.pickFloat.toggle();
      if (this.pickFloat.isOpen) {
        this.pickSearch.setAttribute("aria-expanded", "true");
        this.drawPicker();
        this.pickFloat.place();
        this.pickList.refresh();
        this.pickSearch.focus();
      }
    });

    this.search = this.el.createEl("input", { cls: "zl-ex-search", type: "search", placeholder: t("Buscar variables o valores…", "Search variables or values…") });
    this.search.addEventListener("input", () => this.draw());
    this.note = this.el.createDiv({ cls: "zl-ex-note" });
    this.tree = this.el.createDiv({ cls: "zl-ex-tree" });
    this.el.createDiv({ cls: "zl-ex-hint", text: t("Clic en el nombre: copia {{ variable }}. Clic en el valor: copia solo el valor. El triángulo despliega sus datos.", "Click a name to copy {{ variable }} or a value to copy the value. Use the triangle to expand its data.") });

    // Desde una anotación se explora su ítem completo (la anotación queda dentro de `annotations`)
    this.itemKey = start.kind === "annotation" ? (source.itemKeyOfAnnotation(start.key) ?? "") : start.key;
    this.refresh();
  }

  /** Foco en el buscador (al abrir el modal). */
  focus(): void {
    this.search.focus();
  }

  /** Retira el desplegable del selector (al cerrar el modal). */
  destroy(): void {
    this.pickList.destroy();
    this.pickFloat.destroy();
  }

  /** Ítems del selector: los seleccionados en la vista primero y después el resto de la biblioteca, por nombre. */
  private pickerChoices(): PickerChoice[] {
    if (!this.choices) {
      const all = this.source.libraryItems().map((i) => ({ ...i, folded: norm(i.label) }));
      const rank = (k: string): number => (this.selectedKeys.has(k) ? 0 : 1);
      this.choices = all.sort((a, b) => rank(a.key) - rank(b.key) || a.label.localeCompare(b.label, "es"));
    }
    return this.choices;
  }

  private drawPicker(): void {
    const words = norm(this.pickSearch.value).split(/\s+/).filter(Boolean);
    const matches = this.pickerChoices().filter(c => words.every(w => c.folded.includes(w)));
    this.pickMatches = matches;
    this.pickCursor = -1;
    this.pickSearch.removeAttribute("aria-activedescendant");
    this.pickList.setItems(matches, true);
    this.pickEmpty.toggleClass("is-hidden", matches.length > 0);
  }

  private navigatePicker(event: KeyboardEvent): void {
    if (!this.pickFloat.isOpen || !["ArrowDown", "ArrowUp", "Home", "End", "Enter"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!this.pickMatches.length) return;
    if (event.key === "Enter") {
      this.pickItem(this.pickMatches[Math.max(0, this.pickCursor)].key);
      return;
    }
    if (event.key === "Home") this.pickCursor = 0;
    else if (event.key === "End") this.pickCursor = this.pickMatches.length - 1;
    else if (event.key === "ArrowDown") this.pickCursor = Math.min(this.pickMatches.length - 1, this.pickCursor + 1);
    else this.pickCursor = this.pickCursor < 0 ? this.pickMatches.length - 1 : Math.max(0, this.pickCursor - 1);
    this.pickList.scrollToIndex(this.pickCursor);
    this.pickSearch.setAttribute("aria-activedescendant", `${this.pickList.el.id}-option-${this.pickCursor}`);
  }

  private pickItem(key: string): void {
    this.pickFloat.close();
    this.pickBtn.focus({ preventScroll: true });
    if (key === this.itemKey) return;
    this.itemKey = key;
    this.search.value = "";
    this.refresh();
  }

  /** Recalcula el contexto del ítem elegido. */
  private refresh(): void {
    this.pickLabel.setText(this.itemKey ? this.source.itemLabel(this.itemKey) : t("(sin ítem)", "(no item)"));
    this.ctx = (this.itemKey && this.source.itemContext(this.itemKey)) || {};
    this.draw();
  }

  private draw(): void {
    this.tree.empty();
    this.note.setText("");
    if (!Object.keys(this.ctx).length) {
      this.tree.createDiv({ cls: "zl-empty", text: t("No hay datos para este ítem.", "There is no data for this item.") });
      return;
    }
    const q = this.search.value.trim();
    if (!q) {
      for (const n of rootNodes(this.ctx)) this.renderNode(this.tree, n, 0);
      return;
    }
    const { nodes, truncated } = searchNodes(this.ctx, q);
    this.note.setText(nodes.length ? t(`${nodes.length}${truncated ? "+" : ""} coincidencias${truncated ? " (se muestran las primeras; afina la búsqueda)" : ""}`,
      `${nodes.length}${truncated ? "+" : ""} ${nodes.length === 1 && !truncated ? "match" : "matches"}${truncated ? " (showing the first matches, refine the search to see fewer)" : ""}`) : t("Sin coincidencias.", "No matches."));
    for (const n of nodes) this.renderFlat(n);
  }

  /** Fila de la búsqueda: ruta completa y valor, sin sangrías. */
  private renderFlat(n: ExplorerNode): void {
    const row = this.tree.createDiv({ cls: "zl-ex-row is-flat", attr: { "data-path": pathExpression(n.path) } });
    row.createSpan({ cls: "zl-ex-key", text: pathExpression(n.path), attr: { title: t(`Copiar ${templateVariable(n.path)}`, `Copy ${templateVariable(n.path)}`) } });
    this.valueCell(row, n);
    row.addEventListener("click", () => this.copy(templateVariable(n.path), "variable"));
  }

  /** Celda del valor: un clic copia solo el valor, sin disparar el de la fila (que copia la variable). */
  private valueCell(row: HTMLElement, n: ExplorerNode): void {
    const cell = row.createSpan({ cls: `zl-ex-val is-${n.kind}`, text: n.kind === "empty" ? t("(vacío)", "(empty)") : previewOf(n.value), attr: { title: t("Copiar el valor", "Copy the value") } });
    cell.addEventListener("click", (e) => {
      e.stopPropagation();
      this.copy(valueText(n.value), "valor");
    });
  }

  /** Copia, salvo que el usuario esté seleccionando texto a mano (arrastrar para seleccionar no debe copiar). */
  private copy(text: string, what: CopyKind): void {
    const selected = this.el.ownerDocument.defaultView?.getSelection?.()?.toString() ?? "";
    if (selected.trim()) return;
    this.onCopy(text, what);
  }

  private renderNode(parent: HTMLElement, n: ExplorerNode, depth: number): void {
    const wrap = parent.createDiv({ cls: "zl-ex-node" });
    const row = wrap.createDiv({ cls: "zl-ex-row", attr: { "data-path": pathExpression(n.path) } });
    row.setCssProps({ "--zl-explorer-indent": `${depth * 14 + 4}px` });
    const toggle = row.createSpan({ cls: "zl-ex-toggle", text: n.size > 0 ? "▸" : "" });
    row.createSpan({ cls: "zl-ex-key", text: n.label, attr: { title: t(`Copiar ${templateVariable(n.path)}`, `Copy ${templateVariable(n.path)}`) } });
    this.valueCell(row, n);
    row.addEventListener("click", () => this.copy(templateVariable(n.path), "variable"));
    if (n.size === 0) return;

    let box: HTMLElement | null = null;
    toggle.addEventListener("click", (e) => {
      e.stopPropagation(); // el triángulo despliega; no copia
      let open: boolean;
      if (!box) {
        // Primera vez: se dibujan los hijos y quedan visibles.
        box = wrap.createDiv({ cls: "zl-ex-children" });
        this.renderChildren(box, childNodes(n), depth + 1, 0);
        open = true;
      } else {
        open = box.hasClass("is-hidden");
        box.toggleClass("is-hidden", !open);
      }
      toggle.setText(open ? "▾" : "▸");
    });
  }

  /** Dibuja los hijos de uno en uno por páginas para no llenar el DOM con listas enormes. */
  private renderChildren(box: HTMLElement, all: ExplorerNode[], depth: number, from: number): void {
    const to = Math.min(from + EXPLORER_PAGE, all.length);
    for (let i = from; i < to; i++) this.renderNode(box, all[i], depth);
    if (to < all.length) {
      const more = box.createEl("button", { cls: "zl-btn zl-ex-more", text: t(`Mostrar más (${all.length - to} restantes)`, `Show more (${all.length - to} remaining)`), attr: { type: "button" } });
      more.addEventListener("click", () => {
        more.remove();
        this.renderChildren(box, all, depth, to);
      });
    }
  }
}
