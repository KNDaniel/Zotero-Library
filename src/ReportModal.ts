import { App, Modal, Notice, Setting } from "obsidian";
import { writeClipboardText } from "./clipboard";
import { t } from "./i18n";

export class ReportModal extends Modal {
  constructor(
    app: App,
    private readonly markdown: string,
    private readonly saveAsNote: (() => Promise<void>) | null = null,
    private readonly title = t("Informe de verificación", "Verification report"),
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    this.setTitle(this.title);
    contentEl.createEl("p", {
      text: t("Copia el texto y pégalo en el chat para ajustar el plugin a tus datos reales.", "Copy the text and paste it into the chat to help tailor the plugin to your data."),
    });
    const buttons = new Setting(contentEl).addButton((b) =>
      b
        .setButtonText(t("Copiar", "Copy"))
        .setCta()
        .onClick(async () => {
          await writeClipboardText(this.markdown);
          new Notice(t("Copiado al portapapeles", "Copied to clipboard"));
        }),
    );
    const save = this.saveAsNote;
    if (save) {
      buttons.addButton((b) =>
        b.setButtonText(t("Guardar como nota", "Save as note")).onClick(async () => {
          await save();
          this.close();
        }),
      );
    }
    const area = contentEl.createEl("textarea", { text: this.markdown });
    area.readOnly = true;
    area.rows = 18;
    area.classList.add("zl-report-area");
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
