import { Notice, PluginSettingTab, Setting, type App, type DropdownComponent, type SettingDefinitionItem } from "obsidian";
import type ZoteroLibraryPlugin from "../main";
import type { ZoteroLibrarySettings } from "../settings";
import { parseTemplateLists, reconcileTemplateSelections, templateVaultPath, type TemplateKind } from "../template/choices";
import { ZOTERO_LOCAL_API_URL, validateLibraryPath } from "../source/endpoint";
import { normalizeVaultFolder } from "../vaultPaths";
import { sourceIdentity } from "../source/identity";
import { isAbsolute } from "node:path";
import { t } from "../i18n";

type TemplateListControl = { kind: TemplateKind; dropdown: DropdownComponent; list: HTMLElement };

export class ZoteroLibrarySettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly plugin: ZoteroLibraryPlugin,
  ) {
    super(app, plugin);
  }

  private readonly templateControls = new Set<TemplateListControl>();

  private fillTemplateControl({ kind, dropdown, list }: TemplateListControl, paths: string[]): void {
    const selected = this.plugin.settings.templateLists[kind];
    const remaining = paths.filter(path => !selected.includes(path));
    dropdown.selectEl.replaceChildren();
    dropdown.addOption("", t("Añadir plantilla…", "Add template…"));
    for (const path of remaining) dropdown.addOption(path, templateVaultPath(this.plugin.settings.templatesFolder, path));
    dropdown.setValue(""); dropdown.selectEl.disabled = remaining.length === 0;
    list.empty();
    if (!selected.length) list.createDiv({ cls: "zl-empty", text: t("Sin plantillas personalizadas.", "No custom templates.") });
    for (const path of selected) {
      const fullPath = templateVaultPath(this.plugin.settings.templatesFolder, path);
      const row = list.createDiv({ cls: "zl-template-entry" });
      row.createSpan({ cls: "zl-template-path", text: fullPath });
      if (!paths.includes(path)) row.createSpan({ cls: "zl-template-missing", text: t("No encontrada", "Missing") });
      const remove = row.createEl("button", {
        text: t("Quitar", "Remove"),
        attr: { type: "button", "aria-label": t(`Quitar ${fullPath}`, `Remove ${fullPath}`) },
      });
      remove.addEventListener("click", () => void this.setControlValue("templateLists", {
        ...this.plugin.settings.templateLists,
        [kind]: this.plugin.settings.templateLists[kind].filter(value => value !== path),
      }));
    }
  }

  refreshTemplateControls(): void {
    const paths = this.plugin.templatePaths();
    for (const control of this.templateControls) this.fillTemplateControl(control, paths);
  }

  getControlValue(key: string): unknown {
    return this.plugin.settings[key as keyof ZoteroLibrarySettings];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    if (!(key in this.plugin.settings)) return; // Incluye URL y permiso remoto retirados.
    const connection = () => {
      try { return sourceIdentity(this.plugin.settings); }
      catch { return this.plugin.settings.libraryPath; }
    };
    const previous = connection();
    const settings = this.plugin.settings as unknown as Record<string, unknown>;
    const normalized = typeof value === "string" ? value.trim() : value;
    settings[key] = key === "templateLists" ? parseTemplateLists(value) : key === "zoteroDataDir" && typeof normalized === "string"
      ? normalized.replace(/\\/g, "/")
      : ["templatesFolder", "newNoteFolder", "imagesFolder"].includes(key) && typeof normalized === "string"
        ? normalized.replace(/^\/+|\/+$/g, "")
        : normalized;
    if (key === "libraryPath" && connection() !== previous) this.plugin.invalidateLibrary();
    const templateChange = key === "templatesFolder" || key === "templateLists";
    if (templateChange) {
      reconcileTemplateSelections(this.plugin.settings.viewState, this.plugin.settings.templateLists, this.plugin.templatePaths());
      this.plugin.refreshTemplateSettings();
    }
    await this.plugin.saveSettings();
    if (templateChange) this.refreshTemplateControls();
    this.refreshDomState();
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const saveButton = (name: string, desc: string, label: string, action: () => void | Promise<void>) => ({
      name,
      desc,
      render: (setting: Setting) => { setting.addButton((button) => button.setButtonText(label).onClick(() => void action())); },
    });
    const templateControl = (name: string, desc: string, kind: TemplateKind) => ({
      name,
      desc: t(`${desc} «Por defecto» usa la plantilla incluida del plugin.`, `${desc} “Default” uses the built-in template.`),
      render: (setting: Setting) => {
        setting.settingEl.addClass("zl-template-setting");
        setting.settingEl.dataset.templateKind = kind;
        let dropdown!: DropdownComponent;
        setting.addDropdown(control => {
          dropdown = control;
          control.selectEl.setAttribute("aria-label", t(`Añadir plantilla: ${name}`, `Add a template for ${name}`));
        });
        const binding = { kind, dropdown, list: setting.settingEl.createDiv({ cls: "zl-template-list" }) };
        this.fillTemplateControl(binding, this.plugin.templatePaths());
        this.templateControls.add(binding);
        dropdown.onChange(path => {
          if (!path || !this.plugin.templatePaths().includes(path)) return;
          void this.setControlValue("templateLists", { ...this.plugin.settings.templateLists, [kind]: [...this.plugin.settings.templateLists[kind], path] });
        });
        return () => { this.templateControls.delete(binding); };
      },
    });
    const textControl = (name: string, desc: string, key: keyof ZoteroLibrarySettings, placeholder?: string) => ({
      name,
      desc,
      control: { type: "text" as const, key: String(key), ...(placeholder ? { placeholder } : {}) },
    });
    const folderControl = (name: string, desc: string, key: keyof ZoteroLibrarySettings, placeholder: string) => ({
      name,
      desc,
      control: {
        type: "folder" as const,
        key,
        placeholder,
        validate: (value: string) => normalizeVaultFolder(value) === null
          ? t("La carpeta debe quedar dentro del vault.", "The folder must be within the vault.")
          : undefined,
      },
    });
    const toggleControl = (name: string, desc: string, key: keyof ZoteroLibrarySettings) => ({
      name,
      desc,
      control: { type: "toggle" as const, key: String(key) },
    });

    return [
      {
        type: "group",
        heading: t("Conexión con Zotero", "Zotero connection"),
        items: [
          {
            name: t("API local de Zotero", "Zotero local API"),
            desc: t(
              `Punto de conexión fijo: ${ZOTERO_LOCAL_API_URL}. Zotero debe estar abierto y permitir la comunicación con otras aplicaciones.`,
              `The fixed endpoint is ${ZOTERO_LOCAL_API_URL}. Zotero must be open and allow communication with other applications.`,
            ),
          },
          {
            name: t("Biblioteca", "Library"),
            desc: t(
              "users/0 para la biblioteca personal; groups/<id> para una biblioteca de grupo.",
              "Use users/0 for your personal library and groups/<id> for a group library.",
            ),
            control: {
              type: "text" as const,
              key: "libraryPath",
              placeholder: "users/0",
              validate: (value: string) => {
                try {
                  validateLibraryPath(value);
                } catch (error) {
                  return (error as Error).message;
                }
              },
            },
          },
          {
            name: t("Carpeta de datos de Zotero", "Zotero data directory"),
            desc: t(
              "El plugin consulta la existencia de algunos adjuntos en storage/ y cache/library/. Lee PNG de cache/library/ solo cuando una salida los referencia y activas su copia al vault.",
              "The plugin checks for some attachments in storage/ and cache/library/. It reads PNG files from cache/library/ only when an output references them and copying to the vault is enabled.",
            ),
            control: {
              type: "text" as const,
              key: "zoteroDataDir",
              validate: (value: string) => !isAbsolute(value.trim())
                ? t("Indica una ruta absoluta a la carpeta de datos de Zotero.", "Enter an absolute path to the Zotero data directory.")
                : undefined,
            },
          },
          saveButton(t("Probar conexión", "Test connection"), t("Comprueba la conexión con la API local oficial de Zotero.", "Checks the connection to Zotero’s official local API."), t("Probar conexión", "Test connection"), () => this.plugin.testConnection()),
          toggleControl(
            t("Copia local comprimida", "Compressed local copy"),
            t(
              "Guarda una copia de la biblioteca en la carpeta de datos del plugin dentro del vault; puede contener metadatos bibliográficos.",
              "Saves a copy of the library in the plugin’s data folder within the vault. It may contain bibliographic metadata.",
            ),
            "useDiskCache",
          ),
          saveButton(
            t("Borrar la copia local", "Delete the local copy"),
            t("Elimina solo la caché local de Zotero de este plugin.", "Clears the plugin’s local Zotero cache."),
            t("Borrar la copia", "Delete copy"),
            async () => {
              const cleared = await this.plugin.clearCache();
              new Notice(cleared ? t("Copia borrada.", "Copy deleted.") : t("No había ninguna copia.", "There was no local copy."));
            },
          ),
          saveButton(t("Recargar la biblioteca", "Reload library"), t("Vuelve a pedir la biblioteca a Zotero.", "Fetches the library from Zotero again."), t("Recargar todo", "Reload everything"), async () => { await this.plugin.loadLibrary(true); }),
        ],
      },
      {
        type: "group",
        heading: t("Plantillas", "Templates"),
        items: [
          {
            name: t("Confianza de plantillas", "Template security"),
            desc: t(
              "Nunjucks no aísla las plantillas: su código se ejecuta en el contexto del plugin. Usa solo plantillas propias o revisadas. El plugin les pasa una copia de datos bibliográficos, no objetos vivos de Obsidian ni del plugin.",
              "Nunjucks runs template code in the plugin’s context without isolation. Only use templates you wrote or reviewed. The template context contains a copy of the bibliographic data without live Obsidian or plugin objects.",
            ),
          },
          folderControl(
            t("Carpeta de plantillas", "Templates folder"),
            t("Carpeta del vault donde se buscan archivos .md, .njk y .txt.", "Vault folder to search for .md, .njk, and .txt files."),
            "templatesFolder",
            "Zotero Library/Plantillas",
          ),
          saveButton(t("Editar plantilla incluida", "Edit built-in template"), t("Crea una nota con una plantilla predeterminada para editarla.", "Creates an editable note from a built-in template."), t("Elegir plantilla…", "Choose template…"), () => this.plugin.pickDefaultTemplate()),
          templateControl(t("Renderizar ítems", "Render items"), t("Plantillas disponibles para las tarjetas de ítems.", "Templates available for item cards."), "item"),
          templateControl(t("Renderizar anotaciones", "Render annotations"), t("Plantillas disponibles para las tarjetas de anotaciones.", "Templates available for annotation cards."), "annotation"),
          templateControl(t("Impresión: metadata + anotaciones", "Output with metadata and annotations"), t("Plantillas disponibles para la salida completa por ítem.", "Templates available for complete item output."), "full"),
          templateControl(t("Impresión: solo metadata", "Metadata-only output"), t("Plantillas disponibles para la salida de metadata.", "Templates available for metadata output."), "meta"),
          templateControl(t("Impresión: solo anotaciones", "Annotation-only output"), t("Plantillas disponibles para la salida de anotaciones.", "Templates available for annotation output."), "annotations"),
          templateControl(t("Impresión: bibliografía", "Bibliography output"), t("Plantillas disponibles para la bibliografía.", "Templates available for the bibliography."), "bibliography"),
          templateControl(t("Impresión: enlaces Markdown", "Markdown link output"), t("Plantillas disponibles para crear enlaces Markdown.", "Templates available for creating Markdown links."), "link"),
          textControl(t("Estilo bibliográfico", "Citation style"), t("Identificador CSL instalado en Zotero.", "ID of a CSL style installed in Zotero."), "bibliographyStyle", "apa"),
        ],
      },
      {
        type: "group",
        heading: t("Notas y salidas", "Notes and output"),
        items: [
          folderControl(
            t("Carpeta de notas nuevas", "New notes folder"),
            t("Destino de la acción «Nueva nota» dentro del vault.", "Folder in the vault where the “New note” action creates notes."),
            "newNoteFolder",
            "Zotero Library/Salidas",
          ),
          { name: t("Nombre de notas de ítems", "Item note filenames"), desc: t("Plantilla Nunjucks de confianza para los nombres de archivo.", "Trusted Nunjucks template for filenames."), control: { type: "text" as const, key: "noteNameItem" } },
          { name: t("Nombre de notas de anotaciones", "Annotation note filenames"), desc: t("Plantilla Nunjucks de confianza para los nombres de archivo.", "Trusted Nunjucks template for filenames."), control: { type: "text" as const, key: "noteNameAnnotation" } },
          toggleControl(t("Abrir nota nueva", "Open new note"), t("Abre la nota después de crearla.", "Opens the note after creating it."), "openNewNote"),
          toggleControl(t("Quitar frontmatter en salidas múltiples", "Strip frontmatter from combined output"), t("Quita el YAML inicial de cada pieza al combinar varios ítems.", "Removes the opening YAML block from each piece when combining multiple items."), "stripFrontmatterMulti"),
          toggleControl(t("Encabezados de grupo", "Group headings"), t("Añade encabezados cuando la salida de anotaciones está agrupada.", "Adds headings when annotation output is grouped."), "groupHeaders"),
        ],
      },
      {
        type: "group",
        heading: t("Imágenes de anotaciones", "Annotation images"),
        items: [
          toggleControl(
            t("Copiar imágenes al vault al generar salidas", "Copy images to the vault when generating output"),
            t(
              "Solo lee PNG de cache/library de Zotero y los copia a la carpeta configurada dentro del vault cuando una salida los referencia.",
              "Copies PNG files from Zotero’s cache/library folder to the configured vault folder when an output references them.",
            ),
            "copyImagesOnOutput",
          ),
          folderControl(
            t("Carpeta de imágenes", "Images folder"),
            t("Carpeta del vault donde se guardan copias de PNG.", "Vault folder where PNG copies are saved."),
            "imagesFolder",
            "Recursos/Img. Titulos",
          ),
          textControl(t("Nombre de cada imagen", "Image filename"), t("Plantilla Nunjucks de confianza para el nombre del PNG.", "Trusted Nunjucks template for PNG filenames."), "imageNameTemplate"),
        ],
      },
    ];
  }

}
