import { t } from "../i18n";
import { selectedTemplatePath } from "../template/choices";
import { LibraryOperationInvalidatedError, type LibraryOperationToken } from "../source/identity";
import { promises as fsp } from "fs";
import { Notice, TFile, normalizePath, type App, type MarkdownView } from "obsidian";
import type { LibraryIndex } from "../index/LibraryIndex";
import { trace } from "../log";
import type { ZoteroLibrarySettings } from "../settings";
import type { ContextOptions } from "../template/context";
import type { TemplateEngine } from "../template/engine";
import type { Derived } from "../ui/state";
import { buildOutput, type BuiltOutput, type OutputRequest, type OutputScope } from "./build";
import { noteBaseName, uniqueNotePath } from "./noteName";
import { copyImages, describeImages, type ImageIO } from "./images";
import type { LocalApiSource } from "../source/LocalApiSource";
import { writeClipboardText } from "../clipboard";
import { isZoteroLibraryCacheImagePath } from "../zoteroImagePaths";

export type OutputAction = "copy" | "insert" | "note";

/** Lo que el servicio necesita del plugin. */
export interface OutputHost {
  app: App;
  settings: ZoteroLibrarySettings;
  getIndex(): LibraryIndex | null;
  templatePaths(): string[];
  createEngine(): Promise<{ engine: TemplateEngine; templates: Map<string, string> }>;
  contextOptions(engine: TemplateEngine): ContextOptions;
  createSource(): LocalApiSource;
  captureLibraryOperation(): LibraryOperationToken;
  isCurrentLibraryOperation(token: LibraryOperationToken): boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");
const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}`;

function isEditableMarkdownView(view: unknown, path: string): view is Pick<MarkdownView, "file" | "editor"> {
  if (!view || typeof view !== "object") return false;
  const file: unknown = Reflect.get(view, "file");
  const editor: unknown = Reflect.get(view, "editor");
  if (!file || typeof file !== "object" || !editor || typeof editor !== "object") return false;
  const filePath: unknown = Reflect.get(file, "path");
  const replaceSelection: unknown = Reflect.get(editor, "replaceSelection");
  return filePath === path && typeof replaceSelection === "function";
}

/** Copiar al portapapeles, insertar en la nota activa o crear una nota nueva con el resultado. */
export class OutputService {
  constructor(private readonly host: OutputHost) {}

  async run(action: OutputAction, request: OutputRequest, scope: OutputScope, d: Derived): Promise<string> {
    const { host } = this;
    const token = host.captureLibraryOperation();
    const assertCurrent = () => { if (!host.isCurrentLibraryOperation(token)) throw new LibraryOperationInvalidatedError(); };
    const source = host.createSource();
    const index = host.getIndex();
    if (!index) throw new Error(t("La biblioteca todavía no está cargada.", "The library has not loaded yet."));
    if (!d.selectedItems.length) throw new Error(t("Selecciona uno o más ítems para sacar su contenido.", "Select one or more items to export their content."));
    const s = { ...host.settings };
    let effectsStarted = false;
    const beforeWrite = () => { effectsStarted = true; };
    try {
      const { engine, templates } = await host.createEngine();
      assertCurrent();
      if (host.settings.templatesFolder !== s.templatesFolder) throw new Error(t("La carpeta de plantillas cambió durante la salida; repite la acción.", "The templates folder changed during export. Try again."));
      const template = selectedTemplatePath(request.kind, request.template, host.settings.templateLists, host.templatePaths());
      const built = await buildOutput(d, { ...request, template }, scope, {
        index,
        engine,
        templates,
        opts: { ...host.contextOptions(engine), dataDir: s.zoteroDataDir, imagesFolder: s.imagesFolder, imageNameTemplate: s.imageNameTemplate },
        settings: {
          defaultTemplates: { full: "", meta: "", annotations: "", bibliography: "", link: "" },
          defaultStyle: s.bibliographyStyle,
          stripFrontmatterMulti: s.stripFrontmatterMulti,
          groupHeaders: s.groupHeaders,
        },
        fetchBibliography: async (keys, style) => {
          assertCurrent();
          const r = await source.fetchBibliography(keys, style);
          assertCurrent();
          return { entries: r.entries, failed: r.failed };
        },
      });
      assertCurrent();
      if (!built.text.trim()) throw new Error(t("La plantilla no produjo ningún texto.", "The template produced no text."));

      const notes = [...built.warnings];
      if (s.copyImagesOnOutput && built.images.length) {
        const copied = await copyImages(built.images, this.imageIO(s.zoteroDataDir, assertCurrent, beforeWrite), s.imagesFolder, s.zoteroDataDir);
        notes.push(...describeImages(copied));
        if (copied.missingKeys.length) trace.log(`imágenes sin PNG en la caché de Zotero (${copied.missingKeys.length}): ${copied.missingKeys.join(", ")}`);
      }

      assertCurrent();
      let done: string;
      if (action === "copy") {
        beforeWrite();
        await writeClipboardText(built.text);
        done = t("Copiado", "Copied");
      } else if (action === "insert") {
        const path = await this.insertIntoActiveNote(built.text, assertCurrent, beforeWrite);
        done = t(`Insertado en «${path}»`, `Inserted into “${path}”`);
      } else {
        const path = await this.createNote(built, engine, s, assertCurrent, beforeWrite);
        done = t(`Nota creada: «${path}»`, `Created note: “${path}”`);
      }

      assertCurrent();
      const what = [t(`${built.items} ítem(s)`, `${built.items} item(s)`), ...(built.annotations ? [t(`${built.annotations} anotación(es)`, `${built.annotations} annotation(s)`)] : [])].join(" · ");
      return [`${done}: ${what}`, ...notes].join(" · ");
    } catch (error) {
      if (error instanceof LibraryOperationInvalidatedError && effectsStarted) {
        const message = t(`${error.message} Las acciones ya iniciadas pueden haberse completado.`, `${error.message} Actions already started may have completed.`);
        new Notice(message, 12000);
        throw new Error(message);
      }
      throw error;
    }
  }

  /** Inserta en el cursor si la nota está abierta en un editor; si no, al final del archivo. */
  private async insertIntoActiveNote(text: string, assertCurrent: () => void, beforeWrite: () => void): Promise<string> {
    assertCurrent();
    const { app } = this.host;
    const file = app.workspace.getActiveFile();
    if (!(file instanceof TFile) || file.extension !== "md") {
      throw new Error(t("No hay ninguna nota abierta donde insertar. Abre una nota o usa «Nueva nota».", "Open a note to insert the result or use “New note”."));
    }
    const leaf = app.workspace.getLeavesOfType("markdown").find((l) => isEditableMarkdownView(l.view, file.path));
    const editor = leaf && isEditableMarkdownView(leaf.view, file.path) ? leaf.view.editor : undefined;
    beforeWrite();
    if (editor) editor.replaceSelection(text);
    else await app.vault.append(file, `\n${text}`);
    return file.path;
  }

  private async createNote(built: BuiltOutput, engine: TemplateEngine, settings: ZoteroLibrarySettings, assertCurrent: () => void, beforeWrite: () => void): Promise<string> {
    assertCurrent();
    const { app } = this.host;
    const folder = normalizePath(settings.newNoteFolder.trim() || "/");
    if (folder !== "/") await this.ensureFolder(folder, assertCurrent, beforeWrite);
    const dir = folder === "/" ? "" : `${folder}/`;
    // El nombre sale de la plantilla de ítems o de anotaciones; si ya existe se le añade la clave de Zotero
    const base = noteBaseName(engine, {
      template: built.entity === "annotation" ? settings.noteNameAnnotation : settings.noteNameItem,
      context: built.single,
      stamp: stamp(),
      count: built.entity === "annotation" ? built.annotations : built.items,
    });
    const path = normalizePath(await uniqueNotePath(dir, base, built.singleKey, (p) => app.vault.adapter.exists(normalizePath(p))));
    assertCurrent();
    beforeWrite();
    const file = await app.vault.create(path, built.text);
    assertCurrent();
    if (settings.openNewNote) await app.workspace.getLeaf(true).openFile(file);
    return path;
  }

  private async ensureFolder(path: string, assertCurrent: () => void, beforeWrite: () => void): Promise<void> {
    const { vault } = this.host.app;
    let current = "";
    for (const part of normalizePath(path).split("/")) {
      current = current ? `${current}/${part}` : part;
      const exists = await vault.adapter.exists(current);
      assertCurrent();
      if (!exists) { beforeWrite(); await vault.createFolder(current).catch(() => undefined); }
    }
  }

  private imageIO(zoteroDataDir: string, assertCurrent: () => void, beforeWrite: () => void): ImageIO {
    const { vault } = this.host.app;
    const checkedRealPath = async (path: string, inputRoot: string): Promise<string> => {
      if (!isZoteroLibraryCacheImagePath(path, inputRoot)) {
        throw new Error(t("La ruta de origen de imagen no pertenece a cache/library de Zotero.", "The image path is outside Zotero’s cache/library folder."));
      }
      const [realDataDir, realPath] = await Promise.all([fsp.realpath(zoteroDataDir), fsp.realpath(path)]);
      if (!isZoteroLibraryCacheImagePath(realPath, realDataDir)) {
        throw new Error(t("La ruta resuelta de imagen queda fuera de cache/library de Zotero.", "The resolved image path is outside Zotero’s cache/library folder."));
      }
      return realPath;
    };
    return {
      vaultExists: (p) => vault.adapter.exists(normalizePath(p)),
      diskExists: async (p) => {
        try {
          await checkedRealPath(p, zoteroDataDir);
          return true;
        } catch {
          return false;
        }
      },
      realpath: (p) => p === zoteroDataDir ? fsp.realpath(zoteroDataDir) : checkedRealPath(p, zoteroDataDir),
      readDisk: async (p) => {
        // copyImages entrega una ruta física. Validarla contra la raíz física antes de leer.
        const realPath = await checkedRealPath(p, await fsp.realpath(zoteroDataDir));
        const b = await fsp.readFile(realPath);
        return Uint8Array.from(b).buffer;
      },
      ensureFolder: (p) => { assertCurrent(); return this.ensureFolder(p, assertCurrent, beforeWrite); },
      writeVault: async (p, data) => { assertCurrent(); beforeWrite(); await vault.createBinary(normalizePath(p), data); },
    };
  }
}
