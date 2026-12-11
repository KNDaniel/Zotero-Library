import { Notice, PluginSettingTab, Setting, type App, type DropdownComponent, type SettingDefinitionItem } from "obsidian";
import type ZoteroLibraryPlugin from "../main";
import type { ZoteroLibrarySettings } from "../settings";
import { parseTemplateLists, reconcileTemplateSelections, templateVaultPath, type TemplateKind } from "../template/choices";
import { ZOTERO_LOCAL_API_URL, validateLibraryPath } from "../source/endpoint";
import { normalizeVaultFolder } from "../vaultPaths";
import { sourceIdentity } from "../source/identity";
import { isAbsolute } from "node:path";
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
    dropdown.addOption("", "Añadir plantilla…");
    for (const path of remaining) dropdown.addOption(path, templateVaultPath(this.plugin.settings.templatesFolder, path));
    dropdown.setValue(""); dropdown.selectEl.disabled = remaining.length === 0;
    list.empty();
    if (!selected.length) list.createDiv({ cls: "zl-empty", text: "Sin plantillas personalizadas." });
    for (const path of selected) {
      const fullPath = templateVaultPath(this.plugin.settings.templatesFolder, path);
      const row = list.createDiv({ cls: "zl-template-entry" });
      row.createSpan({ cls: "zl-template-path", text: fullPath });
      if (!paths.includes(path)) row.createSpan({ cls: "zl-template-missing", text: "No encontrada" });
      const remove = row.createEl("button", { text: "Quitar", attr: { type: "button", "aria-label": `Quitar ${fullPath}` } });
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
      desc: `${desc} «Por defecto» usa la plantilla incluida del plugin.`,
      render: (setting: Setting) => {
        setting.settingEl.addClass("zl-template-setting");
        setting.settingEl.dataset.templateKind = kind;
        let dropdown!: DropdownComponent;
        setting.addDropdown(control => { dropdown = control; control.selectEl.setAttribute("aria-label", `Añadir plantilla: ${name}`); });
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
    const toggleControl = (name: string, desc: string, key: keyof ZoteroLibrarySettings) => ({
      name,
      desc,
      control: { type: "toggle" as const, key: String(key) },
    });

    return [
      {
        type: "group",
        heading: "Conexión con Zotero",
        items: [
          { name: "API local de Zotero", desc: `Punto de conexión fijo: ${ZOTERO_LOCAL_API_URL}. Zotero debe estar abierto y permitir la comunicación con otras aplicaciones.` },
          {
            ...textControl("Biblioteca", "users/0 para la biblioteca personal; groups/<id> para una biblioteca de grupo.", "libraryPath", "users/0"),
            control: { type: "text" as const, key: "libraryPath", placeholder: "users/0", validate: (value: string) => { try { validateLibraryPath(value); } catch (error) { return (error as Error).message; } } },
          },
          {
            ...textControl("Carpeta de datos de Zotero", "El plugin consulta la existencia de algunos adjuntos en storage/ y cache/library/. Lee PNG de cache/library/ solo cuando una salida los referencia y activas su copia al vault.", "zoteroDataDir"),
            control: { type: "text" as const, key: "zoteroDataDir", validate: (value: string) => !isAbsolute(value.trim()) ? "Indica una ruta absoluta a la carpeta de datos de Zotero." : undefined },
          },
          saveButton("Probar conexión", "Comprueba la conexión con la API local oficial de Zotero.", "Probar conexión", () => this.plugin.testConnection()),
          toggleControl("Copia local comprimida", "Guarda una copia de la biblioteca en la carpeta de datos del plugin dentro del vault; puede contener metadatos bibliográficos.", "useDiskCache"),
          saveButton("Borrar la copia local", "Elimina solo la caché local de Zotero de este plugin.", "Borrar la copia", async () => { new Notice((await this.plugin.clearCache()) ? "Copia borrada." : "No había ninguna copia."); }),
          saveButton("Recargar la biblioteca", "Vuelve a pedir la biblioteca a Zotero.", "Recargar todo", async () => { await this.plugin.loadLibrary(true); }),
        ],
      },
      {
        type: "group",
        heading: "Plantillas",
        items: [
          {
            name: "Confianza de plantillas",
            desc: "Nunjucks no aísla las plantillas: su código se ejecuta en el contexto del plugin. Usa solo plantillas propias o revisadas. El plugin les pasa una copia de datos bibliográficos, no objetos vivos de Obsidian ni del plugin.",
          },
          { name: "Carpeta de plantillas", desc: "Carpeta del vault donde se buscan archivos .md, .njk y .txt.", control: { type: "folder" as const, key: "templatesFolder", placeholder: "Zotero Library/Plantillas", validate: (value: string) => normalizeVaultFolder(value) === null ? "La carpeta debe quedar dentro del vault." : undefined } },
          saveButton("Editar plantilla incluida", "Crea una nota con una plantilla predeterminada para editarla.", "Elegir plantilla…", () => this.plugin.pickDefaultTemplate()),
          templateControl("Renderizar ítems", "Plantillas disponibles para las tarjetas de ítems.", "item"),
          templateControl("Renderizar anotaciones", "Plantillas disponibles para las tarjetas de anotaciones.", "annotation"),
          templateControl("Impresión: metadata + anotaciones", "Plantillas disponibles para la salida completa por ítem.", "full"),
          templateControl("Impresión: solo metadata", "Plantillas disponibles para la salida de metadata.", "meta"),
          templateControl("Impresión: solo anotaciones", "Plantillas disponibles para la salida de anotaciones.", "annotations"),
          templateControl("Impresión: bibliografía", "Plantillas disponibles para la bibliografía.", "bibliography"),
          templateControl("Impresión: enlaces Markdown", "Plantillas disponibles para crear enlaces Markdown.", "link"),
          textControl("Estilo bibliográfico", "Identificador CSL instalado en Zotero.", "bibliographyStyle", "apa"),
        ],
      },
      {
        type: "group",
        heading: "Notas y salidas",
        items: [
          { name: "Carpeta de notas nuevas", desc: "Destino de la acción «Nueva nota» dentro del vault.", control: { type: "folder" as const, key: "newNoteFolder", placeholder: "Zotero Library/Salidas", validate: (value: string) => normalizeVaultFolder(value) === null ? "La carpeta debe quedar dentro del vault." : undefined } },
          { name: "Nombre de notas de ítems", desc: "Plantilla Nunjucks de confianza para los nombres de archivo.", control: { type: "text" as const, key: "noteNameItem" } },
          { name: "Nombre de notas de anotaciones", desc: "Plantilla Nunjucks de confianza para los nombres de archivo.", control: { type: "text" as const, key: "noteNameAnnotation" } },
          toggleControl("Abrir nota nueva", "Abre la nota después de crearla.", "openNewNote"),
          toggleControl("Quitar frontmatter en salidas múltiples", "Quita el YAML inicial de cada pieza al combinar varios ítems.", "stripFrontmatterMulti"),
          toggleControl("Encabezados de grupo", "Añade encabezados cuando la salida de anotaciones está agrupada.", "groupHeaders"),
        ],
      },
      {
        type: "group",
        heading: "Imágenes de anotaciones",
        items: [
          { name: "Copiar imágenes al vault al generar salidas", desc: "Solo lee PNG de cache/library de Zotero y los copia a la carpeta configurada dentro del vault cuando una salida los referencia.", control: { type: "toggle" as const, key: "copyImagesOnOutput" } },
          { name: "Carpeta de imágenes", desc: "Carpeta del vault donde se guardan copias de PNG.", control: { type: "folder" as const, key: "imagesFolder", placeholder: "Recursos/Img. Titulos", validate: (value: string) => normalizeVaultFolder(value) === null ? "La carpeta debe quedar dentro del vault." : undefined } },
          textControl("Nombre de cada imagen", "Plantilla Nunjucks de confianza para el nombre del PNG.", "imageNameTemplate"),
        ],
      },
    ];
  }

}
