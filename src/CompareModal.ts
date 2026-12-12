import { App, Modal, Notice, Setting } from "obsidian";
import { annotationKeysIn, compareText, formatComparison } from "./template/compare";
import { writeClipboardText } from "./clipboard";
import { t } from "./i18n";

export interface CompareState {
  template: string;
  itemKey: string;
  notePath: string;
}

/** Lo que el modal necesita del plugin (evita una dependencia circular). */
export interface CompareHost {
  templates(): string[];
  /** Nota activa en este momento (o la última abierta) */
  activeNotePath(): string | null;
  /** Última comparación, para recordar plantilla, ítem y nota */
  loadState(): CompareState;
  saveState(state: CompareState): Promise<void>;
  /** Renderiza una plantilla de ámbito ítem con todas las anotaciones del ítem */
  renderItemTemplate(templatePath: string, itemKey: string): Promise<string>;
  /** Lee una nota del vault; acepta la ruta con o sin «.md» */
  readNote(path: string): Promise<string | null>;
  /** Datos de orden de las anotaciones implicadas en las diferencias */
  describeAnnotations(keys: string[]): string[];
}

/**
 * Renderiza una plantilla para un ítem y la compara con una nota que ya
 * generaste con Zotero Integration: es la prueba de compatibilidad con tus datos reales.
 */
export class CompareModal extends Modal {
  private state: CompareState;
  private out!: HTMLElement;
  private lastText = "";
  private noteInput: HTMLInputElement | null = null;

  constructor(
    app: App,
    private readonly host: CompareHost,
  ) {
    super(app);
    this.state = host.loadState();
  }

  onOpen(): void {
    const { contentEl } = this;
    this.setTitle(t("Comparar plantilla con una nota existente", "Compare a template with an existing note"));
    contentEl.createEl("p", {
      text: t("Renderiza la plantilla para un ítem de Zotero y la compara línea a línea con una nota que ya generaste. Recuerda tu última elección.", "Renders the template for a Zotero item and compares it line by line with a note you’ve already generated. Remembers your last selection."),
      cls: "setting-item-description",
    });

    const templates = this.host.templates();
    if (!templates.includes(this.state.template)) this.state.template = templates[0] ?? "";
    new Setting(contentEl).setName(t("Plantilla", "Template")).addDropdown((d) => {
      if (!templates.length) d.addOption("", t("(no hay plantillas en la carpeta configurada)", "(no templates in the configured folder)"));
      for (const t of templates) d.addOption(t, t);
      d.setValue(this.state.template).onChange(async (v) => {
        this.state.template = v;
        await this.host.saveState(this.state);
      });
    });

    new Setting(contentEl)
      .setName(t("Clave del ítem de Zotero", "Zotero item key"))
      .setDesc(t("Las 8 letras/números del ítem (no del adjunto), p. ej. ITEM0001.", "Enter the item’s 8-character key, such as ITEM0001. Use the parent item’s key for an attachment."))
      .addText((t) =>
        t.setPlaceholder("ITEM0001").setValue(this.state.itemKey).onChange(async (v) => {
          this.state.itemKey = v.trim().toUpperCase();
          await this.host.saveState(this.state);
        }),
      );

    // La nota activa tiene prioridad; si no hay ninguna, la última que se usó.
    const active = this.host.activeNotePath();
    if (active) this.state.notePath = active;
    new Setting(contentEl)
      .setName(t("Nota a comparar", "Note to compare"))
      .setDesc(t("Por defecto, la nota activa. Si lo dejas vacío al comparar, se usa la nota activa en ese momento.", "Defaults to the active note. If you leave this field blank, the comparison uses whichever note is active at that time."))
      .addText((t) => {
        t.inputEl.classList.add("zl-input");
        this.noteInput = t.inputEl;
        t.setValue(this.state.notePath).onChange((v) => (this.state.notePath = v.trim()));
      })
      .addButton((b) =>
        b.setButtonText(t("Usar la nota activa", "Use active note")).onClick(() => {
          const path = this.host.activeNotePath();
          if (!path) return void new Notice(t("No hay ninguna nota activa.", "There’s no active note."));
          this.state.notePath = path;
          if (this.noteInput) this.noteInput.value = path;
        }),
      );

    new Setting(contentEl)
      .addButton((b) => b.setButtonText(t("Comparar", "Compare")).setCta().onClick(() => void this.run()))
      .addButton((b) =>
        b.setButtonText(t("Copiar resultado", "Copy result")).onClick(async () => {
          await writeClipboardText(this.lastText);
          new Notice(t("Copiado al portapapeles", "Copied to clipboard"));
        }),
      );
    this.out = contentEl.createEl("pre");
    this.out.classList.add("zl-compare-output");
  }

  private async run(): Promise<void> {
    this.out.setText(t("Renderizando…", "Rendering…"));
    try {
      const { template, itemKey } = this.state;
      const notePath = this.state.notePath || this.host.activeNotePath() || "";
      if (!template) throw new Error(t("Elige una plantilla.", "Choose a template."));
      if (!/^[A-Z0-9]{8}$/.test(itemKey)) throw new Error(t("La clave del ítem debe tener 8 letras o números.", "The item key must contain 8 letters or digits."));
      if (!notePath) throw new Error(t("Indica la nota a comparar o abre una nota para usarla como referencia.", "Enter the note to compare or open a note to use as the reference."));
      this.state.notePath = notePath;
      if (this.noteInput) this.noteInput.value = notePath;
      await this.host.saveState(this.state);

      const expected = await this.host.readNote(notePath);
      if (expected === null) throw new Error(t(`No encuentro la nota «${notePath}».`, `Could not find the note “${notePath}”.`));
      const actual = await this.host.renderItemTemplate(template, itemKey);
      const comparison = compareText(actual, expected);
      const lines = [formatComparison(comparison)];
      if (!comparison.identical) {
        const info = this.host.describeAnnotations(annotationKeysIn(comparison));
        if (info.length) lines.push(t("Datos de orden de las anotaciones implicadas:", "Sort details for the annotations involved:"), ...info.map((i) => `  ${i}`));
      }
      this.lastText = lines.join("\n");
    } catch (e) {
      this.lastText = `Error: ${(e as Error).message}`;
    }
    this.out.setText(this.lastText);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
