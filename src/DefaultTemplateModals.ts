import { App, FuzzySuggestModal, Modal, Setting } from "obsidian";
import { defaultTemplateEntries, type DefaultTemplateEntry } from "./template/defaultNotes";
import { t } from "./i18n";

/** Elegir cuál de las plantillas por defecto se vuelca a una nota. */
export class DefaultTemplatePicker extends FuzzySuggestModal<DefaultTemplateEntry> {
  constructor(
    app: App,
    private readonly onPick: (entry: DefaultTemplateEntry) => void,
  ) {
    super(app);
    this.setPlaceholder(t("Elige la plantilla por defecto que quieres editar…", "Choose a built-in template to edit…"));
  }

  getItems(): DefaultTemplateEntry[] {
    return defaultTemplateEntries();
  }

  getItemText(e: DefaultTemplateEntry): string {
    return `${e.group}: ${e.label}`;
  }

  onChooseItem(e: DefaultTemplateEntry): void {
    this.onPick(e);
  }
}

/** Pregunta sí/no antes de reemplazar una nota que ya existe. */
export class ConfirmReplaceModal extends Modal {
  constructor(
    app: App,
    private readonly path: string,
    private readonly onConfirm: () => void,
  ) {
    super(app);
  }

  onOpen(): void {
    this.titleEl.setText(t("La nota ya existe", "The note already exists"));
    this.contentEl.createEl("p", { text: t(
      `Ya hay una nota «${this.path}». ¿Quieres reemplazar su contenido por la plantilla por defecto? Se perderán los cambios que le hayas hecho.`,
      `The note “${this.path}” already exists. Replace its contents with the built-in template? Your changes to the note will be lost.`,
    ) });
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText(t("Reemplazar", "Replace")).setDestructive().onClick(() => {
        this.close();
        this.onConfirm();
      }))
      .addButton((b) => b.setButtonText(t("Cancelar", "Cancel")).onClick(() => this.close()));
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
