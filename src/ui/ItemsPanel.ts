import { t } from "../i18n";
import { ANY_FIELD, FIELD_SUGGESTIONS, fieldLabel, resolveFieldName } from "../filter/fields";
import type { Condition } from "../filter/query";
import { parseQuery } from "../filter/query";
import { primaryCreator } from "../filter/sortGroup";
import type { ItemGroupKey, ItemSortKey } from "../filter/sortGroup";
import { collator, norm } from "../filter/text";
import type { LibraryIndex } from "../index/LibraryIndex";
import type { ZoteroCollection, ZoteroItem } from "../model/types";
import { BUILTIN_PREFIX, DEFAULT_ROW_FORMAT_ID, ROW_FORMATS } from "../template/rowFormats";
import { Floating, helpButton, helpRow } from "./floating";
import { SELECTED_SECTION, buildListRows, type ListRow } from "./listRows";
import { ITEM_GROUPS, ITEM_SORTS } from "./options";
import { OPERATORS, emptyCondition, fieldFromText, operatorById, operatorOf } from "./operators";
import { toggleInList, type Derived, type ViewState } from "./state";
import { VirtualList } from "./VirtualList";
import { actionButton, segmented, selectControl, type Segmented, type SelectControl } from "./widgets";

export interface PanelHost {
  state(): ViewState;
  patch(p: Partial<ViewState>): void;
  index(): LibraryIndex;
}

export interface ItemsHost extends PanelHost {
  /** Texto de una fila de la lista según el formato de fila elegido */
  rowLabel(item: ZoteroItem): string;
  /** Clic derecho sobre un ítem de la lista (menú de abrir y encontrar) */
  onItemMenu(item: ZoteroItem, e: MouseEvent): void;
  attachmentMissing(item: ZoteroItem): Promise<boolean>;
}

export function itemLabel(i: ZoteroItem): string {
  const c = primaryCreator(i);
  const who = c?.lastName ?? c?.name;
  return `${who || t("s. a.", "n.a.")} (${i.year ?? t("s. f.", "n.d.")}) — ${i.title || t("(sin título)", "(untitled)")}`;
}

/** Nombres de campo reales de la biblioteca, con su capitalización original. */
export function realFieldNames(index: LibraryIndex): string[] {
  const names = new Set<string>();
  for (const i of index.items.values()) for (const k of Object.keys(i.fields)) names.add(k);
  return [...names].sort((a, b) => collator.compare(a, b));
}

/** Panel de ítems: colecciones, búsqueda (simple o compleja) y lista con selección. */
export class ItemsPanel {
  readonly el: HTMLElement;
  private readonly expanded = new Set<string>();
  private readonly selectedButton: HTMLButtonElement;
  private readonly selectedBody: HTMLElement;
  private readonly selectedSearch: HTMLInputElement;
  private readonly selectedFloat: Floating;
  private readonly countEl: HTMLElement;
  private readonly collSummary: HTMLElement;
  private readonly collFloat: Floating;
  private fieldFloat: Floating | null = null;
  private readonly collExpand: HTMLElement;
  private readonly collBody: HTMLElement;
  private readonly subToggle: HTMLInputElement;
  private readonly pickSeg: Segmented<"all" | "none">;
  private readonly searchSeg: Segmented<"simple" | "complex">;
  private readonly combineSeg: Segmented<"and" | "or">;
  private readonly simpleBox: HTMLElement;
  private readonly simpleInput: HTMLInputElement;
  private readonly complexBox: HTMLElement;
  private readonly rowsBox: HTMLElement;
  private readonly warnings: HTMLElement;
  private readonly list: VirtualList<ListRow>;
  private readonly listSort: SelectControl<ItemSortKey>;
  private readonly listGroup: SelectControl<ItemGroupKey>;
  private readonly listDir: HTMLElement;
  private readonly rowFormatSel: HTMLSelectElement;
  /** Secciones plegadas de la lista (el plegado no se recuerda entre sesiones; «Seleccionados» empieza plegado) */
  private readonly collapsed = new Set<string>([SELECTED_SECTION]);
  private lastDerived: Derived | null = null;
  private rowsSignature = "";
  private selected = new Set<string>();
  private lastAvailableKey = "";

  constructor(
    parent: HTMLElement,
    private readonly host: ItemsHost,
  ) {
    this.el = parent.createDiv({ cls: "zl-panel zl-items" });

    const head = this.el.createDiv({ cls: "zl-panel-head" });
    head.createEl("h3", { text: t("Ítems", "Items") });
    this.countEl = head.createSpan({ cls: "zl-count" });
    // --- Colecciones: desplegable flotante por encima del panel; sigue abierto para elegir varias ---
    const collBtn = this.el.createEl("button", { cls: "zl-coll-btn", attr: { type: "button", title: t("Limitar la lista a una o varias colecciones", "Filter the list by one or more collections") } });
    this.collSummary = collBtn.createSpan({ cls: "zl-coll-label", text: t("Colecciones", "Collections") });
    collBtn.createSpan({ cls: "zl-coll-chevron", text: "▾" });
    const collMenu = this.el.createDiv({ cls: "zl-coll-menu" });
    const subRow = collMenu.createDiv({ cls: "zl-row-inline" });
    const subLabel = subRow.createEl("label");
    this.subToggle = subLabel.createEl("input", { type: "checkbox" });
    subLabel.createSpan({ text: t(" Incluir subcolecciones", " Include subcollections") });
    this.subToggle.addEventListener("change", () => this.host.patch({ includeSubcollections: this.subToggle.checked }));
    actionButton(subRow, t("Limpiar", "Clear"), () => this.host.patch({ collections: [] }));
    this.collExpand = actionButton(subRow, "+", () => {
      const index = this.host.index();
      const branches = [...index.collections.values()].flatMap(c => c.parentKey && index.collections.has(c.parentKey) ? [c.parentKey] : []);
      if (branches.every(key => this.expanded.has(key))) this.expanded.clear();
      else for (const key of branches) this.expanded.add(key);
      this.renderTree(new Set(this.host.state().collections));
    }, t("Desplegar todas las colecciones", "Expand all collections"));
    this.collExpand.addClass("zl-coll-expand");
    this.collBody = collMenu.createDiv({ cls: "zl-tree" });
    this.collFloat = new Floating(collBtn, collMenu, { cls: "zl-float-collections", maxHeight: 420, minWidth: 320 });
    collBtn.addEventListener("click", () => this.collFloat.toggle());

    // --- Búsqueda ---
    const search = this.el.createDiv({ cls: "zl-search" });
    const modes = search.createDiv({ cls: "zl-search-modes" });
    this.searchSeg = segmented(modes, [
      { value: "simple", label: "Simple", title: t("Busca en los metadatos de los ítems. Usa @campo: valor para limitar un término", "Search item metadata. Use @field: value to search a specific field") },
      { value: "complex", label: t("Compleja", "Advanced"), title: t("Combina condiciones por campo y operador con Y u O", "Combine field conditions and operators using AND or OR") },
    ], (v) => this.switchSearchMode(v));
    const modesRight = modes.createDiv({ cls: "zl-actions" });
    this.combineSeg = segmented(modesRight, [
      { value: "and", label: t("Y", "AND"), title: t("Se deben cumplir todas las condiciones", "All conditions must match") },
      { value: "or", label: t("O", "OR"), title: t("Basta con que se cumpla una", "At least one condition must match") },
    ], (v) => this.host.patch({ combine: v }));
    this.pickSeg = segmented(modesRight, [
      { value: "all", label: t("Todos", "All"), title: t("Selecciona los ítems de la búsqueda; excluye los adjuntos sin contenedor", "Select items in the search results, excluding standalone attachments") },
      { value: "none", label: t("Ninguno", "None"), title: t("Quita toda la selección, incluidos los ítems fuera de la búsqueda", "Clear the entire selection, including items outside the search results") },
    ], (v) => this.host.patch({ selectedItems: v === "all" ? [...new Set([...this.host.state().selectedItems, ...this.currentAvailable.filter((i) => !i.fromAttachment).map((i) => i.key)])] : [] }));

    this.simpleBox = search.createDiv({ cls: "zl-simple" });
    const field = this.simpleBox.createDiv({ cls: "zl-field" });
    this.simpleInput = field.createEl("input", { type: "search", cls: "zl-input", placeholder: t("Buscar ítems…", "Search items…"), attr: { "aria-label": t("Buscar en los metadatos de ítems", "Search item metadata") } });
    this.simpleInput.addEventListener("input", () => this.host.patch({ searchText: this.simpleInput.value }));
    helpButton(field, (box) => {
      box.createDiv({ cls: "zl-help-title", text: t("Sintaxis de la búsqueda", "Search syntax") });
      helpRow(box, t("@campo: valor", "@field: value"), t("busca solo en ese campo (@autor, @año, @título…)", "search that field only (@author, @year, @title…)"));
      helpRow(box, t("-término", "-term"), t("excluye lo que coincida", "exclude matches"));
      helpRow(box, t("@año: 1850-1900", "@year: 1850-1900"), t("rango de años; también >1990 o <1900", "year range. Also accepts >1990 or <1900"));
      helpRow(box, "XIX", t("un siglo en números romanos (1801–1900)", "a century in Roman numerals (1801–1900)"));
      helpRow(box, "|", t("separa términos; se combinan con Y / O", "separate terms, then combine them with AND or OR"));
      helpRow(box, t("@autor: Marx | ideología", "@author: Marx | ideology"), t("ejemplo con dos términos", "an example with two terms"));
    }, t("Ayuda de la búsqueda", "Search help"));

    this.complexBox = search.createDiv({ cls: "zl-complex" });
    this.rowsBox = this.complexBox.createDiv({ cls: "zl-rows" });
    actionButton(this.complexBox, t("+ Añadir condición", "+ Add condition"), () => this.host.patch({ complexConditions: [...this.host.state().complexConditions, emptyCondition()] }));

    this.warnings = search.createDiv({ cls: "zl-warnings" });

    // --- Opciones de la lista: orden, agrupación y formato de fila (independientes de los de resultados) ---
    const opts = this.el.createDiv({ cls: "zl-toolbar zl-list-opts" });
    this.listSort = selectControl(opts, ITEM_SORTS, (v) => this.host.patch({ listSort: { ...this.host.state().listSort, key: v } }));
    this.listDir = actionButton(opts, "↑", () => {
      const cur = this.host.state().listSort;
      this.host.patch({ listSort: { ...cur, dir: cur.dir === "asc" ? "desc" : "asc" } });
    }, t("Invertir el orden de la lista", "Reverse list order"));
    this.listGroup = selectControl(opts, ITEM_GROUPS, (v) => this.host.patch({ listGroup: v }));
    this.rowFormatSel = opts.createEl("select", { cls: "dropdown zl-select zl-row-format", attr: { title: t("Formato de cada fila de la lista (plantilla Nunjucks de una línea)", "List row format (single-line Nunjucks template)") } });
    this.rowFormatSel.addEventListener("change", () => this.host.patch({ rowFormat: this.rowFormatSel.value }));

    this.selectedButton = this.el.createEl("button", { cls: "zl-coll-btn zl-selected-button", text: t("Seleccionados (0) ▾", "Selected (0) ▾"), attr: { type: "button", title: t("Revisa y quita ítems de la selección, incluidos los que quedan fuera de la búsqueda", "Review and remove selected items, including items outside the search results") } });
    const menu = this.el.createDiv({ cls: "zl-selected-menu" });
    const selectedSearch = menu.createEl("input", { type: "search", cls: "zl-input", placeholder: t("Buscar entre seleccionados…", "Search selected items…"), attr: { "aria-label": t("Buscar entre seleccionados", "Search selected items") } });
    this.selectedBody = menu.createDiv({ cls: "zl-selected-list", attr: { tabindex: "0", "aria-label": t("Ítems seleccionados", "Selected items") } });
    this.selectedSearch = selectedSearch;
    selectedSearch.addEventListener("input", () => this.drawSelected());
    actionButton(menu, t("Limpiar", "Clear"), () => this.host.patch({ selectedItems: [] }));
    this.selectedFloat = new Floating(this.selectedButton, menu, { cls: "zl-float-selected", maxHeight: 360, fixedWidth: this.el.clientWidth || 420 });
    this.selectedButton.addEventListener("click", () => { this.drawSelected(); this.selectedFloat.toggle(); });

    // --- Lista ---
    this.list = new VirtualList<ListRow>(this.el, {
      rowHeight: 30,
      key: r => r.type === "header" ? `header:${r.id}` : `item:${r.section}:${r.item.key}`,
      renderRow: (row, r) => (r.type === "header" ? this.renderHeaderRow(row, r) : this.renderItemRow(row, r.item, r.section, !!r.hidden, !!r.last)),
    });
  }

  private drawSelected(): void {
    const scroll = this.selectedBody.scrollTop;
    this.selectedBody.empty();
    const query = norm(this.selectedSearch.value);
    const d = this.lastDerived;
    const items = d ? [...d.available, ...d.selectedHidden].filter((i) => this.selected.has(i.key)) : [];
    for (const item of items) {
      const label = this.host.rowLabel(item);
      if (!norm(label).includes(query)) continue;
      const row = this.selectedBody.createDiv({ cls: "zl-row-inline zl-selected-item-row", attr: { title: t("Doble clic para quitar este ítem de la selección", "Double-click to deselect this item") } });
      row.createSpan({ cls: "zl-selected-item-label", text: label, attr: { title: label } });
      const remove = () => this.host.patch({ selectedItems: this.host.state().selectedItems.filter(k => k !== item.key) });
      const button = actionButton(row, "✕", () => {
        const buttons = [...this.selectedBody.querySelectorAll<HTMLButtonElement>(".zl-selected-remove")];
        const position = buttons.indexOf(button as HTMLButtonElement);
        remove();
        const remaining = this.selectedBody.querySelectorAll<HTMLButtonElement>(".zl-selected-remove");
        (remaining[Math.min(position, remaining.length - 1)] ?? this.selectedSearch).focus({ preventScroll: true });
      }, t(`Quitar ${label} de la selección`, `Deselect ${label}`));
      button.addClass("zl-selected-remove");
      button.setAttribute("aria-label", t(`Quitar ${label} de la selección`, `Deselect ${label}`));
      row.addEventListener("dblclick", event => { if (!(event.target as HTMLElement).closest("button")) remove(); });
    }
    if (!this.selectedBody.childElementCount) this.selectedBody.createDiv({ cls: "zl-empty", text: t("No hay ítems seleccionados que coincidan", "No selected items match") });
    this.selectedBody.scrollTop = scroll;
  }

  /** Vuelve a dibujar las filas visibles (p. ej. cuando cambia la plantilla del formato de fila). */
  redrawRows(): void {
    this.list.refresh();
    if (this.selectedFloat.isOpen) this.drawSelected();
  }

  destroy(): void {
    this.list.destroy();
    this.fieldFloat?.destroy();
    Floating.sweep(this.el);
  }

  /** Redibuja la ventana visible al mostrar el panel después de estar oculto. */
  refreshViewport(): void {
    this.list.refresh();
  }

  private currentAvailable: ZoteroItem[] = [];

  update(d: Derived): void {
    const s = this.host.state();
    this.currentAvailable = d.available;
    this.selected = new Set(d.selectedItems);
    const outside = d.selectedHidden.length;
    const shown = d.selectedItems.length - outside;
    this.countEl.setText(t(`${shown} ${shown === 1 ? "seleccionado" : "seleccionados"} de ${d.available.length}${outside ? ` · ${outside} fuera de la búsqueda` : ""}`,
      `${shown} selected out of ${d.available.length}${outside ? ` · ${outside} outside the search` : ""}`));
    const eligible = d.available.filter((i) => !i.fromAttachment);
    this.pickSeg.set(d.selectedItems.length === 0 ? "none" : eligible.length > 0 && eligible.every((i) => this.selected.has(i.key)) ? "all" : null);
    this.selectedButton.setText(t(`Seleccionados (${d.selectedItems.length}) ▾`, `Selected (${d.selectedItems.length}) ▾`));

    this.collSummary.setText(s.collections.length ? t(`Colecciones (${s.collections.length} elegidas)`, `Collections (${s.collections.length} selected)`) : t("Colecciones (toda la biblioteca)", "Collections (entire library)"));
    this.subToggle.checked = s.includeSubcollections;
    this.renderTree(new Set(s.collections));

    this.searchSeg.set(s.searchMode);
    this.combineSeg.set(s.combine);
    this.simpleBox.toggleClass("is-hidden", s.searchMode !== "simple");
    this.complexBox.toggleClass("is-hidden", s.searchMode !== "complex");
    if (this.simpleInput.value !== s.searchText && this.simpleInput.ownerDocument.activeElement !== this.simpleInput) this.simpleInput.value = s.searchText;
    this.syncRows(s.complexConditions);

    this.warnings.empty();
    for (const w of d.warnings) this.warnings.createDiv({ cls: "zl-warning", text: `⚠️ ${w}` });

    this.lastDerived = d;
    if (this.selectedFloat.isOpen) this.drawSelected();
    this.listSort.set(s.listSort.key);
    this.listDir.setText(s.listSort.dir === "asc" ? "↑" : "↓");
    this.listGroup.set(s.listGroup);
    this.syncRowFormats(s.rowFormat);

    // Si cambia el conjunto disponible, su orden o su agrupación, la lista vuelve arriba; si solo cambia la selección, no.
    const key = `${d.available.map((i) => i.key).join(",")}|${s.listSort.key}${s.listSort.dir}|${s.listGroup}`;
    this.updateList(d, key !== this.lastAvailableKey);
    this.lastAvailableKey = key;
  }

  private updateList(d: Derived, resetScroll: boolean): void {
    const rows = buildListRows(d, this.collapsed, this.host.state().listGroup);
    this.list.setItems(rows.filter(r => r.type === "header" ? r.kind !== "selected" : r.section !== SELECTED_SECTION), resetScroll);
  }

  /** Los formatos de fila se eligen únicamente aquí y son siempre los incluidos. */
  private syncRowFormats(chosen: string): void {
    if (!this.rowFormatSel.options.length) {
      for (const format of ROW_FORMATS) this.rowFormatSel.createEl("option", { text: format.label, value: BUILTIN_PREFIX + format.id });
    }
    this.rowFormatSel.value = chosen && ROW_FORMATS.some(format => BUILTIN_PREFIX + format.id === chosen) ? chosen : DEFAULT_ROW_FORMAT_ID;
  }

  private renderHeaderRow(row: HTMLElement, r: Extract<ListRow, { type: "header" }>): void {
    row.addClass("zl-group-row");
    row.addClass(`is-${r.kind}`);
    row.createSpan({ cls: "zl-chevron", text: r.collapsed ? "▸" : "▾" });

    // Casilla de tres estados: todos / algunos / ninguno de los ítems de la sección.
    // «Seleccionados» siempre está marcada (todo lo que contiene está seleccionado) y al pulsarla quita toda la selección.
    const chosen = this.selected;
    const inSection = r.keys.filter((k) => chosen.has(k)).length;
    const all = r.keys.length > 0 && inSection === r.keys.length;
    const box = row.createEl("input", { type: "checkbox", cls: "zl-group-check" });
    box.checked = all;
    box.indeterminate = inSection > 0 && !all;
    box.addEventListener("click", (e) => {
      e.stopPropagation(); // el clic en el nombre pliega; el de la casilla solo selecciona
      const cur = this.host.state().selectedItems;
      if (r.kind === "selected") {
        this.host.patch({ selectedItems: [] });
      } else if (all) {
        const drop = new Set(r.keys);
        this.host.patch({ selectedItems: cur.filter((k) => !drop.has(k)) });
      } else {
        this.host.patch({ selectedItems: [...new Set([...cur, ...r.keys])] });
      }
    });

    row.createSpan({ cls: "zl-group-label", text: r.label, attr: { title: r.label } });
    row.createSpan({ cls: "zl-tag-count", text: String(r.count) });
    row.addEventListener("click", () => {
      if (this.collapsed.has(r.id)) this.collapsed.delete(r.id);
      else this.collapsed.add(r.id);
      if (this.lastDerived) this.updateList(this.lastDerived, false);
    });
  }

  private renderItemRow(row: HTMLElement, item: ZoteroItem, section: string, hidden = false, last = false): void {
    row.addClass("zl-item-row");
    if (section === SELECTED_SECTION) row.addClass("in-selected-section");
    if (last) row.addClass("is-section-last");
    const checked = this.selected.has(item.key);
    row.toggleClass("is-selected", checked);
    const box = row.createEl("input", { type: "checkbox" });
    box.checked = checked;
    // Adjuntos sin contenedor: solo el nombre del archivo y una etiqueta (no tienen metadata)
    const label = item.fromAttachment ? item.title : this.host.rowLabel(item);
    row.createSpan({ cls: "zl-item-label", text: label, attr: { title: label } });
    // Total de anotaciones del ítem (todos sus adjuntos, sin depender de los filtros); se oculta si es 0.
    // Va como elemento propio de la fila, junto al borde derecho: solo el nombre se recorta, el contador siempre se ve.
    const annotations = this.annotationTotal(item);
    if (annotations > 0) row.createSpan({ cls: "zl-ann-count", text: String(annotations), attr: { title: t(`${annotations} ${annotations === 1 ? "anotación" : "anotaciones"}`, `${annotations} ${annotations === 1 ? "annotation" : "annotations"}`) } });
    if (hidden) row.createSpan({ cls: "zl-row-tag", text: t("fuera de la búsqueda", "outside the search"), attr: { title: t("Sigue seleccionado, pero la búsqueda o las colecciones elegidas no lo muestran en la lista", "This item is still selected and is hidden by the current search or collections") } });
    if (item.fromAttachment) {
      row.createSpan({ cls: "zl-row-tag", text: t("adjunto", "attachment"), attr: { title: t("Adjunto sin contenedor: no tiene ítem en Zotero", "Standalone attachment without a parent item in Zotero") } });
      void this.host.attachmentMissing(item).then((missing) => {
        if (missing && row.isConnected) row.createSpan({ cls: "zl-row-tag zl-missing-file", text: t("Sin archivo", "Missing file"), attr: { title: t("El archivo local de este adjunto no se encontró", "The local file for this attachment is missing") } });
      }).catch(() => undefined);
    }
    row.addEventListener("click", (e) => {
      e.preventDefault();
      this.host.patch({ selectedItems: toggleInList(this.host.state().selectedItems, item.key) });
    });
    row.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      this.host.onItemMenu(item, e);
    });
  }

  private annotationTotal(item: ZoteroItem): number {
    let n = 0;
    for (const a of this.host.index().attachmentsOf(item.key)) n += a.annotationKeys.length;
    return n;
  }

  // ----- Colecciones -----
  private renderTree(selected: Set<string>): void {
    const index = this.host.index();
    const direct = new Map<string, number>();
    for (const i of index.items.values()) for (const c of i.collections) direct.set(c, (direct.get(c) ?? 0) + 1);
    const children = new Map<string, ZoteroCollection[]>();
    const roots: ZoteroCollection[] = [];
    for (const c of index.collections.values()) {
      if (c.parentKey && index.collections.has(c.parentKey)) children.set(c.parentKey, [...(children.get(c.parentKey) ?? []), c]);
      else roots.push(c);
    }
    const allExpanded = children.size > 0 && [...children.keys()].every(key => this.expanded.has(key));
    const expandLabel = allExpanded ? t("Plegar todas las colecciones", "Collapse all collections") : t("Desplegar todas las colecciones", "Expand all collections");
    this.collExpand.setText(allExpanded ? "−" : "+");
    this.collExpand.setAttribute("aria-label", expandLabel);
    this.collExpand.setAttribute("title", expandLabel);
    (this.collExpand as HTMLButtonElement).disabled = children.size === 0;
    const byName = (a: ZoteroCollection, b: ZoteroCollection) => collator.compare(a.name, b.name);
    this.collBody.empty();
    const draw = (c: ZoteroCollection, depth: number) => {
      const kids = (children.get(c.key) ?? []).sort(byName);
      const row = this.collBody.createDiv({ cls: "zl-tree-row" });
      row.setCssProps({ "--zl-tree-indent": `${depth * 16}px` });
      const chevron = row.createSpan({ cls: "zl-chevron", text: kids.length ? (this.expanded.has(c.key) ? "▾" : "▸") : "" });
      if (kids.length) {
        chevron.addEventListener("click", () => {
          if (this.expanded.has(c.key)) this.expanded.delete(c.key);
          else this.expanded.add(c.key);
          this.renderTree(new Set(this.host.state().collections));
        });
      }
      const label = row.createEl("label");
      const box = label.createEl("input", { type: "checkbox" });
      box.checked = selected.has(c.key);
      box.addEventListener("change", () => this.host.patch({ collections: toggleInList(this.host.state().collections, c.key) }));
      label.createSpan({ text: ` ${c.name} (${direct.get(c.key) ?? 0})` });
      if (kids.length && this.expanded.has(c.key)) for (const k of kids) draw(k, depth + 1);
    };
    for (const r of roots.sort(byName)) draw(r, 0);
    this.collFloat.place();
  }

  private fieldNames: Array<{ id: string; label: string }> = [];
  private fieldIndex: LibraryIndex | null = null;

  private fieldOptions(): Array<{ id: string; label: string }> {
    const index = this.host.index();
    if (index !== this.fieldIndex) {
      const byId = new Map<string, { id: string; label: string }>();
      for (const name of [...FIELD_SUGGESTIONS, ...realFieldNames(index)]) {
        const id = resolveFieldName(name);
        byId.set(id, { id, label: fieldLabel(id) });
      }
      const counts = new Map<string, number>();
      for (const option of byId.values()) counts.set(option.label, (counts.get(option.label) ?? 0) + 1);
      this.fieldNames = [...byId.values()].map(option => ({ ...option, label: counts.get(option.label)! > 1 ? `${option.label} (${option.id})` : option.label }))
        .sort((a, b) => collator.compare(a.label, b.label));
      this.fieldIndex = index;
    }
    return this.fieldNames;
  }

  /** Lista flotante de campos bajo el cuadro de texto, filtrada por lo escrito; elegir uno lo pone en el cuadro. */
  private suggestFields(input: HTMLInputElement, choose: (id: string) => void): void {
    this.fieldFloat?.destroy();
    this.fieldFloat = null;
    const typed = norm(input.value.trim());
    const resolved = resolveFieldName(typed);
    const matches = this.fieldOptions().filter(f => norm(f.label).includes(typed) || norm(f.id).includes(typed) || f.id === resolved).slice(0, 60);
    if (matches.length === 0) return;
    const box = this.el.createDiv({ cls: "zl-suggest" });
    for (const f of matches) {
      const opt = box.createDiv({ cls: "zl-suggest-item", text: f.label });
      // mousedown (no click) y sin quitar el foco al cuadro de texto
      opt.addEventListener("mousedown", (e) => {
        e.preventDefault();
        input.value = f.label;
        choose(fieldFromText(f.id));
        this.fieldFloat?.destroy();
        this.fieldFloat = null;
      });
    }
    const fl = new Floating(input, box, { cls: "zl-float-suggest", maxHeight: 240 });
    this.fieldFloat = fl;
    input.addEventListener("blur", () => { if (this.fieldFloat === fl) { fl.destroy(); this.fieldFloat = null; } }, { once: true });
    fl.open();
  }

  // ----- Búsqueda compleja -----
  private switchSearchMode(mode: "simple" | "complex"): void {
    const s = this.host.state();
    if (mode === "complex" && s.complexConditions.length === 0) {
      const parsed = parseQuery(s.searchText, s.combine).spec.conditions;
      this.host.patch({ searchMode: mode, complexConditions: parsed.length ? parsed : [emptyCondition()] });
    } else {
      this.host.patch({ searchMode: mode });
    }
  }

  /** Reconstruye las filas solo si cambia su número, para no perder el foco al escribir. */
  private syncRows(conditions: Condition[]): void {
    const signature = String(conditions.length);
    if (signature === this.rowsSignature && this.rowsBox.childElementCount === conditions.length) return;
    this.rowsSignature = signature;
    this.rowsBox.empty();
    conditions.forEach((c, i) => this.renderConditionRow(c, i));
  }

  private renderConditionRow(c: Condition, i: number): void {
    const row = this.rowsBox.createDiv({ cls: "zl-cond" });
    const edit = (change: (cur: Condition) => Condition) => {
      const list = [...this.host.state().complexConditions];
      list[i] = change(list[i] ?? emptyCondition());
      this.host.patch({ complexConditions: list });
    };

    const field = row.createEl("input", { type: "text", cls: "zl-input zl-cond-field", placeholder: t("(cualquier campo)", "(any field)") });
    if (c.field !== ANY_FIELD) {
      const id = resolveFieldName(c.field);
      field.value = this.fieldOptions().find(option => option.id === id)?.label ?? fieldLabel(id);
    }
    const suggest = () => this.suggestFields(field, (id) => edit(cur => ({ ...cur, field: id })));
    field.addEventListener("input", () => {
      edit((cur) => ({ ...cur, field: fieldFromText(field.value) }));
      suggest();
    });
    field.addEventListener("focus", suggest);

    const op = row.createEl("select", { cls: "dropdown zl-cond-op" });
    for (const o of OPERATORS) op.createEl("option", { text: o.label, value: o.id });
    op.value = operatorOf(c).id;

    const v1 = row.createEl("input", { type: "text", cls: "zl-input zl-cond-value" });
    v1.value = c.value;
    const v2 = row.createEl("input", { type: "text", cls: "zl-input zl-cond-value" });
    v2.value = c.value2 ?? "";
    const showValues = () => {
      const needs = operatorById(op.value).needs;
      row.dataset.values = String(needs);
      v1.toggleClass("is-hidden", needs === 0);
      v2.toggleClass("is-hidden", needs !== 2);
    };
    showValues();
    op.addEventListener("change", () => {
      const def = operatorById(op.value);
      showValues();
      edit((cur) => ({ ...cur, op: def.op, negate: def.negate }));
    });
    v1.addEventListener("input", () => edit((cur) => ({ ...cur, value: v1.value })));
    v2.addEventListener("input", () => edit((cur) => ({ ...cur, value2: v2.value })));

    actionButton(row, "✕", () => {
      const list = this.host.state().complexConditions.filter((_, k) => k !== i);
      this.host.patch({ complexConditions: list });
    }, t("Quitar condición", "Remove condition"));
  }
}
