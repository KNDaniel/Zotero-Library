import { t } from "../i18n";
import { toggleInList, visibleTags, type Derived, type TagRow } from "./state";
import type { PanelHost } from "./ItemsPanel";
import { VirtualList } from "./VirtualList";
import { Floating } from "./floating";
import { actionButton, segmented, type Segmented } from "./widgets";

/** Panel de etiquetas de anotaciones: solo las de los ítems seleccionados. */
export class TagsPanel {
  readonly el: HTMLElement;
  private readonly countEl: HTMLElement;
  private readonly matchSeg: Segmented<"all" | "any">;
  private readonly searchInput: HTMLInputElement;
  private readonly chosen: HTMLElement;
  private readonly chosenHead: HTMLButtonElement;
  private readonly chips: HTMLElement;
  private readonly chosenFloat: Floating;
  private readonly empty: HTMLElement;
  private readonly list: VirtualList<TagRow>;
  private lastSignature = "";

  constructor(
    parent: HTMLElement,
    private readonly host: PanelHost,
  ) {
    this.el = parent.createDiv({ cls: "zl-panel zl-tags" });
    const head = this.el.createDiv({ cls: "zl-panel-head" });
    head.createEl("h3", { text: t("Etiquetas", "Tags") });
    this.countEl = head.createSpan({ cls: "zl-count" });
    const actions = head.createDiv({ cls: "zl-actions" });
    this.matchSeg = segmented(actions, [
      { value: "all", label: t("Y", "AND"), title: t("La anotación debe tener todas las etiquetas elegidas", "Annotations must have all selected tags") },
      { value: "any", label: t("O", "OR"), title: t("Basta con que tenga una", "Annotations must have at least one selected tag") },
    ], (v) => this.host.patch({ tagMatch: v }));
    actionButton(actions, t("Limpiar", "Clear"), () => this.host.patch({ selectedTags: [] }));

    this.searchInput = this.el.createEl("input", { type: "search", cls: "zl-input", placeholder: t("Buscar etiqueta…", "Search tags…") });
    this.searchInput.addEventListener("input", () => this.host.patch({ tagSearch: this.searchInput.value }));
    this.chosen = this.el.createDiv({ cls: "zl-chosen" });
    this.chosenHead = this.chosen.createEl("button", { cls: "zl-chosen-head", attr: { type: "button" } });
    this.chips = this.chosen.createDiv({ cls: "zl-chips" });
    this.chosenFloat = new Floating(this.chosenHead, this.chips, {
      cls: "zl-float-chosen-tags",
      maxHeight: 280,
      maxWidth: () => this.chosenHead.getBoundingClientRect().width || 420,
    });
    this.chosenHead.addEventListener("click", () => this.chosenFloat.toggle());
    this.empty = this.el.createDiv({ cls: "zl-empty" });
    this.list = new VirtualList<TagRow>(this.el, { rowHeight: 28, key: t => t.tag, renderRow: (row, t) => this.renderRow(row, t) });
  }

  update(d: Derived): void {
    const s = this.host.state();
    this.matchSeg.set(s.tagMatch);
    if (this.searchInput.value !== s.tagSearch && this.searchInput.ownerDocument.activeElement !== this.searchInput) this.searchInput.value = s.tagSearch;

    const noItems = d.selectedItems.length === 0;
    this.empty.toggleClass("is-hidden", !noItems);
    this.empty.setText(noItems ? t("Selecciona ítems para ver las etiquetas de sus anotaciones.", "Select items to see their annotation tags.") : "");

    const rows = noItems ? [] : visibleTags(d.tags, d.selectedTags, s.tagSearch);
    this.countEl.setText(noItems ? "" : t(`${rows.length} de ${d.tags.tags.length}`, `${rows.length} of ${d.tags.tags.length}`));

    this.chips.empty();
    for (const tag of d.selectedTags) {
      const chip = this.chips.createSpan({ cls: "zl-chip", text: tag, attr: { title: t(`Quitar etiqueta: ${tag}`, `Remove tag: ${tag}`) } });
      chip.addEventListener("click", () => this.host.patch({ selectedTags: toggleInList(this.host.state().selectedTags, tag) }));
    }
    this.syncChosen([...d.selectedTags]);

    // Vuelve arriba solo si cambia la lista (no al marcar una etiqueta).
    const signature = `${s.tagSearch}|${d.selectedItems.join(",")}`;
    this.list.setItems(rows, signature !== this.lastSignature);
    this.lastSignature = signature;
    this.chosenFloat.place();
  }

  /** Libera la lista y el flotante al desmontar el panel. */
  destroy(): void {
    this.list.destroy();
    this.chosenFloat.destroy();
  }

  /** Redibuja la ventana visible al mostrar el panel después de estar oculto. */
  refreshViewport(): void {
    this.list.refresh();
  }

  /** Menú de etiquetas elegidas: oculta el disparador si no hay ninguna. */
  private syncChosen(tags: string[]): void {
    this.chosen.toggleClass("is-hidden", tags.length === 0);
    this.chosenHead.setText(t(`Etiquetas elegidas (${tags.length}) ▾`, `Selected tags (${tags.length}) ▾`));
    if (tags.length === 0) this.chosenFloat.close();
  }

  private renderRow(row: HTMLElement, t: TagRow): void {
    row.addClass("zl-tag-row");
    row.toggleClass("is-selected", t.selected);
    const box = row.createEl("input", { type: "checkbox" });
    box.checked = t.selected;
    row.createSpan({ cls: "zl-tag-name", text: t.tag, attr: { title: t.tag } });
    row.createSpan({ cls: "zl-tag-count", text: String(t.count), attr: { title: tagCountTitle(this.host.state().tagMatch, this.host.state().selectedTags.length) } });
    row.addEventListener("click", (e) => {
      e.preventDefault();
      this.host.patch({ selectedTags: toggleInList(this.host.state().selectedTags, t.tag) });
    });
  }
}

/** Qué significa el número junto a una etiqueta según el estado de la selección. */
export function tagCountTitle(match: "all" | "any", chosen: number): string {
  if (chosen === 0 || match === "any") return t("Anotaciones con esta etiqueta", "Annotations with this tag");
  return t("Anotaciones que quedarían si la eliges ahora (de las del resultado actual)", "Annotations from the current results that would remain if you selected this tag");
}
