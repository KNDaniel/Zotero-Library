import { App, Modal, Setting } from "obsidian";
import { availableItems, tagPanel } from "./filter/selection";
import { knownFieldNames } from "./filter/fields";
import { parseQuery } from "./filter/query";
import { primaryCreator, sortItems } from "./filter/sortGroup";
import type { LibraryIndex } from "./index/LibraryIndex";
import { t } from "./i18n";

/**
 * Vista previa mínima de la Fase 2: sirve para probar la búsqueda rápida y el
 * panel de etiquetas contra tu biblioteca real. Los paneles definitivos llegan
 * en la Fase 4.
 */
export class SearchPreviewModal extends Modal {
  private text = "";
  private mode: "and" | "or" = "and";
  private includeSub = true;
  private timer: number | undefined;
  private out!: HTMLElement;

  constructor(
    app: App,
    private readonly index: LibraryIndex,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    this.setTitle(t("Buscar ítems (prueba de la Fase 2)", "Search items (Phase 2 preview)"));
    contentEl.createEl("p", {
      text: t("Ejemplos: @autor: Marx | ideología | @año: XIX   ·   -@autor: Engels   ·   @colección: Hegel   ·   @año: 1850-1900", "Examples: @author: Marx | ideology | @year: XIX   ·   -@author: Engels   ·   @collection: Hegel   ·   @year: 1850-1900"),
      cls: "setting-item-description",
    });

    new Setting(contentEl).setName(t("Búsqueda", "Search")).addText((input) => {
      input.inputEl.classList.add("zl-input");
      input.setPlaceholder(t("@autor: Marx | ideología | @año: XIX", "@author: Marx | ideology | @year: XIX")).onChange((v) => {
        this.text = v;
        this.schedule();
      });
      input.inputEl.focus();
    });
    new Setting(contentEl)
      .setName(t("Combinar términos con", "Combine terms with"))
      .addDropdown((d) =>
        d
          .addOption("and", t("Y (todos)", "AND (all)"))
          .addOption("or", t("O (alguno)", "OR (any)"))
          .setValue(this.mode)
          .onChange((v) => {
            this.mode = v as "and" | "or";
            this.render();
          }),
      );
    new Setting(contentEl).setName(t("Incluir subcolecciones en @colección", "Include subcollections in @collection")).addToggle((t) =>
      t.setValue(this.includeSub).onChange((v) => {
        this.includeSub = v;
        this.render();
      }),
    );

    this.out = contentEl.createDiv();
    this.render();
  }

  private schedule(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.render(), 150);
  }

  private render(): void {
    const out = this.out;
    out.empty();
    const { spec, warnings } = parseQuery(this.text, this.mode, knownFieldNames(this.index));
    for (const w of warnings) out.createEl("p", { text: `⚠️ ${w}` });

    const items = sortItems(availableItems(this.index, { collections: [], includeSubcollections: this.includeSub, query: spec }), "author");
    out.createEl("p", { text: t(`${items.length} de ${this.index.items.size} ítems`, `${items.length} of ${this.index.items.size} items`) });

    const list = out.createEl("ul");
    for (const i of items.slice(0, 25)) {
      const c = primaryCreator(i);
      const who = c ? (c.lastName ?? c.name ?? "") : t("s. a.", "Unknown author");
      list.createEl("li", { text: `${who} (${i.year ?? t("s. f.", "n.d.")}) — ${i.title}` });
    }
    if (items.length > 25) out.createEl("p", { text: t(`… y ${items.length - 25} más`, `… and ${items.length - 25} more`), cls: "setting-item-description" });

    // Panel de etiquetas como si todos los ítems encontrados estuvieran seleccionados.
    const panel = tagPanel(this.index, items.map((i) => i.key), []);
    const annotations = items.reduce((n, i) => n + this.index.annotationsOf(i.key).length, 0);
    out.createEl("p", {
      text: t(
        `Anotaciones de estos ítems: ${annotations}; etiquetas de anotaciones distintas: ${panel.tags.length}.`,
        `These items have ${annotations} annotations and ${panel.tags.length} distinct annotation tags.`,
      ),
    });
    const top = [...panel.tags].sort((a, b) => b.count - a.count).slice(0, 10);
    if (top.length) {
      const labels = top.map(({ tag, count }) => `${tag} (${count})`).join(" · ");
      out.createEl("p", { text: t(`Etiquetas más usadas: ${labels}`, `Most used tags: ${labels}`), cls: "setting-item-description" });
    }
  }

  onClose(): void {
    window.clearTimeout(this.timer);
    this.contentEl.empty();
  }
}
