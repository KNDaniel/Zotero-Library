import { setPluginLanguage, t } from "./i18n";
import { availableTemplatePaths, reconcileTemplateSelections, type TemplateKind } from "./template/choices";
import { sourceIdentity, LibraryOperationInvalidatedError, type LibraryOperationToken } from "./source/identity";
import { createWatchdog } from "./watchdog";
import { promises as fsp } from "fs";
import { Menu, Notice, Platform, Plugin, TFile, TFolder, getLanguage, moment, normalizePath, type Modal, type TAbstractFile } from "obsidian";
import { attachmentChoices, buildItemMenu, type MenuEntry, type OpenDeps } from "./services/itemActions";
import { trace } from "./log";
import { mergeChanges, packCache, unpackCache } from "./index/cache";
import { LibraryIndex } from "./index/LibraryIndex";
import { ReportModal } from "./ReportModal";
import { SearchPreviewModal } from "./SearchPreviewModal";
import { mergeStoredSettings, type ZoteroLibrarySettings } from "./settings";
import { ZoteroConnectionError } from "./source/http";
import { nodeHttp } from "./nodeHttp";
import { CompareModal } from "./CompareModal";
import { DataExplorerModal, ItemPickerModal } from "./DataExplorerModal";
import { ConfirmReplaceModal, DefaultTemplatePicker } from "./DefaultTemplateModals";
import { diagnoseConnection, renderDiagnosis, type Transport } from "./source/diagnose";
import { IncompleteLibraryError, LocalApiSource } from "./source/LocalApiSource";
import type { RawLibrary } from "./source/ZoteroSource";
import { itemContext, type ContextOptions } from "./template/context";
import type { DefaultTemplateEntry } from "./template/defaultNotes";
import type { CopyKind, ExplorerSource, ExplorerStart } from "./ui/explorer";
import { itemLabel } from "./ui/ItemsPanel";
import { TemplateEngine, type MomentFn } from "./template/engine";
import { buildTemplateMap, isTemplatePath, listTemplatesInTree } from "./template/manager";
import { VIEW_TYPE, ZoteroLibraryView } from "./ui/ZoteroLibraryView";
import { ZoteroLibrarySettingTab } from "./settings/SettingTab";
import { OutputService, type OutputAction } from "./output/OutputService";
import type { OutputRequest, OutputScope } from "./output/build";
import type { Derived } from "./ui/state";
import type { ZoteroItem } from "./model/types";
import { renderReport, runVerification, type SessionInfo } from "./verify/verify";
import { createNodeFs } from "./verify/nodeFs";
import { writeClipboardText } from "./clipboard";
import { getElectronShell } from "./electronShell";

const REPORT_NOTE = "Zotero Library — informe de verificación.md";

const TRANSPORTS: Transport[] = [
  { name: "Node http", http: nodeHttp },
];

export default class ZoteroLibraryPlugin extends Plugin {
  settings!: ZoteroLibrarySettings;
  /** Índice en memoria; null hasta que se carga la biblioteca */
  index: LibraryIndex | null = null;
  private loadMs = 0;
  /** Cómo se cargó la biblioteca en esta sesión y la última sincronización (para el informe) */
  private session: SessionInfo = {};
  /** Datos de la copia en disco con la que se abrió (si se usó) */
  cacheInfo: { savedAt: number; ms: number } | null = null;

  async onload(): Promise<void> {
    const generation = this.libraryGeneration;
    const storedSettings: unknown = await this.loadData();
    if (generation !== this.libraryGeneration) return;
    setPluginLanguage(getLanguage());
    this.settings = mergeStoredSettings(storedSettings);
    const platform: NodeJS.Platform = Platform.isWin ? "win32" : Platform.isMacOS ? "darwin" : Platform.isLinux ? "linux" : process.platform;
    trace.init(this.app.vault.adapter, this.app.vault.configDir, this.manifest.id, this.manifest.version, platform);
    trace.log("onload: ajustes cargados");
    this.installWatchdog();
    const settingsTab = new ZoteroLibrarySettingTab(this.app, this);
    this.addSettingTab(settingsTab);
    this.watchTemplateFiles(settingsTab);

    this.registerView(VIEW_TYPE, (leaf) => {
      trace.log("Obsidian pide crear la vista");
      try {
        return new ZoteroLibraryView(leaf, this);
      } catch (e) {
        trace.error("el constructor de la vista", e);
        throw e;
      }
    });
    this.addRibbonIcon("library", t("Abrir Zotero Library", "Open Zotero Library"), () => void this.activateView());
    this.addCommand({
      id: "open-view",
      name: t("Abrir biblioteca", "Open library"),
      callback: () => void this.activateView(),
    });
    this.addCommand({
      id: "reset-view",
      name: t("Reiniciar la vista (si se queda en negro)", "Reset the library view"),
      callback: () => void this.activateView(true),
    });
    this.addCommand({
      id: "show-log",
      name: t("Mostrar el registro de diagnóstico", "Show diagnostic log"),
      callback: () => { void trace.tail(300).then((text) => new ReportModal(this.app, t(`Archivo: ${trace.file ?? "(solo memoria)"}\n\n${text}`, `File: ${trace.file ?? "(in memory only)"}\n\n${text}`), null, t("Registro de Zotero Library", "Zotero Library log")).open()); },
    });

    this.addCommand({
      id: "test-connection",
      name: t("Probar conexión con Zotero", "Test Zotero connection"),
      callback: () => void this.testConnection(),
    });
    this.addCommand({
      id: "diagnose-connection",
      name: t("Diagnosticar la conexión con Zotero", "Diagnose Zotero connection"),
      callback: () => void this.diagnose(),
    });
    this.addCommand({
      id: "load-library",
      name: t("Cargar la biblioteca de Zotero", "Load Zotero library"),
      callback: () => void this.loadLibrary(true),
    });
    this.addCommand({
      id: "search-preview",
      name: t("Buscar ítems (prueba de la búsqueda rápida)", "Find items (quick search preview)"),
      callback: () => void this.openSearchPreview(),
    });
    this.addCommand({
      id: "compare-template",
      name: t("Comparar plantilla con una nota existente", "Compare a template with an existing note"),
      callback: () => void this.openCompare(),
    });
    this.addCommand({
      id: "create-default-template-note",
      name: t("Crear una nota desde una plantilla por defecto", "Create a note from a built-in template"),
      callback: () => this.pickDefaultTemplate(),
    });
    this.addCommand({
      id: "explore-data",
      name: t("Explorar los datos de un ítem (variables para plantillas)", "Explore item data (template variables)"),
      callback: () => void this.pickItemToExplore(),
    });
    this.addCommand({
      id: "verification-report",
      name: t("Informe de verificación", "Verification report"),
      callback: () => void this.openReport(),
    });
  }

  private libraryGeneration = 0;
  private indexSourceId: string | null = null;
  private cacheWrites: Promise<void> = Promise.resolve();
  private readonly libraryListeners = new Set<() => void>();

  captureLibraryOperation(): LibraryOperationToken {
    return { sourceId: sourceIdentity(this.settings), generation: this.libraryGeneration };
  }

  isCurrentLibraryOperation(token: LibraryOperationToken): boolean {
    try { return token.generation === this.libraryGeneration && token.sourceId === sourceIdentity(this.settings); }
    catch { return false; } // Una configuración no válida tampoco puede adoptar datos.
  }

  onLibraryInvalidated(listener: () => void): () => void {
    this.libraryListeners.add(listener);
    return () => { this.libraryListeners.delete(listener); };
  }

  invalidateLibrary(): void {
    this.libraryGeneration++;
    this.index = null;
    this.indexSourceId = null;
    this.cacheInfo = null;
    this.session = {};
    if (this.settings) {
      this.settings.lastSyncAt = 0;
      this.settings.viewState = { ...this.settings.viewState, collections: [] };
    }
    this.loading = null;
    this.syncing = null;
    for (const listener of [...this.libraryListeners]) {
      try { listener(); } catch (error) { trace.error("invalidar la biblioteca", error); }
    }
  }

  onunload(): void {
    this.invalidateLibrary();
    this.libraryListeners.clear();
  }

  getIndex(): LibraryIndex | null {
    if (this.indexSourceId) {
      try { if (this.indexSourceId !== sourceIdentity(this.settings)) return null; }
      catch { return null; }
    }
    return this.index;
  }

  private openLibraryModal(modal: Modal, token: LibraryOperationToken): void {
    if (!this.isCurrentLibraryOperation(token)) return;
    const unsubscribe = this.onLibraryInvalidated(() => modal.close());
    const onClose = modal.onClose.bind(modal);
    modal.onClose = () => { unsubscribe(); onClose(); };
    modal.open();
  }

  private output = new OutputService(this);

  runOutput(action: OutputAction, request: OutputRequest, scope: OutputScope, d: Derived): Promise<string> {
    return this.output.run(action, request, scope, d);
  }

  get version(): string {
    return this.manifest.version;
  }

  /** Vigila el hilo principal: si algo lo bloquea, queda anotado cuánto. */
  private installWatchdog(): void {
    if (typeof window === "undefined") return;
    const dog = createWatchdog({ periodMs: 1000, thresholdMs: 1500, isHidden: () => document.visibilityState === "hidden", log: (m) => trace.log(m) });
    this.registerInterval(window.setInterval(() => dog.tick(), 1000));
    this.registerDomEvent(document, "visibilitychange", () => {
      if (document.visibilityState === "hidden") dog.markHidden();
    });
    this.registerDomEvent(window, "error", (e: ErrorEvent) => trace.log(`error de la ventana: ${e.message} (${e.filename}:${e.lineno})`));
    this.registerDomEvent(window, "unhandledrejection", (e: PromiseRejectionEvent) => trace.log(`promesa rechazada sin tratar: ${(e.reason as Error)?.stack ?? e.reason}`));
  }

  /**
   * Abre la vista principal. Si ya hay una sana, la trae al frente; si hay una
   * rota o a medio cargar (pestaña en negro), la cierra y crea otra. Con
   * `force`, siempre empieza de nuevo.
   */
  async activateView(force = false): Promise<void> {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE);
    const states = leaves.map((l) => (l.view instanceof ZoteroLibraryView ? l.view.health() : "sin-vista"));
    trace.log(`activateView: ${leaves.length} pestaña(s) existentes [${states.join(", ")}], force=${force}`);
    const healthy = force ? undefined : leaves.find((l) => l.view instanceof ZoteroLibraryView && l.view.health() !== "failed");
    if (healthy) {
      void this.app.workspace.revealLeaf(healthy);
      return;
    }
    for (const l of leaves) l.detach();
    const leaf = this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type: VIEW_TYPE, active: true });
    void this.app.workspace.revealLeaf(leaf);
    trace.log("activateView: pestaña creada");
  }

  /** Lo que el menú de un ítem necesita del sistema: enlaces de Zotero y archivos locales (Electron, solo escritorio). */
  private openDeps(): OpenDeps {
    const shell = () => {
      try {
        const requireElectron: unknown = Reflect.get(window, "require");
        return getElectronShell(requireElectron, window);
      } catch {
        return null;
      }
    };
    return {
      openUrl: (url) => void window.open(url),
      openPath: (path) => {
        const sh = shell();
        if (!sh) return void new Notice(t("Abrir archivos locales solo funciona en la versión de escritorio.", "Opening local files requires the desktop app."));
        void sh.openPath(path).then((err) => err && new Notice(t(`No se pudo abrir el archivo: ${err}`, `Could not open the file: ${err}`), 8000));
      },
      showInFolder: (path) => {
        const sh = shell();
        if (!sh) return void new Notice(t("Mostrar archivos locales solo funciona en la versión de escritorio.", "Showing local files requires the desktop app."));
        void fsp.stat(path).then(() => sh.showItemInFolder(path)).catch(() => {
          new Notice(t("No se encontró el archivo local. Comprueba la carpeta de datos de Zotero y la disponibilidad del adjunto. Si es un archivo enlazado, revisa su ruta en Zotero.", "Local file not found. Check the Zotero data folder and verify that the attachment is available. For linked files, check the path in Zotero."), 8000);
        });
      },
    };
  }

  /** Abre un archivo local con el sistema (enlace «Local» de las tarjetas). */
  openLocalFile(path: string): void {
    this.openDeps().openPath(path);
  }

  /** Clic derecho sobre un ítem de la lista: abrir y encontrar, en Zotero y en local. */
  showItemMenu(item: ZoteroItem, evt: MouseEvent): void {
    if (!this.index) return;
    const platform = typeof process !== "undefined" ? process.platform : "linux";
    const entries = buildItemMenu(attachmentChoices(this.index, item, this.settings.zoteroDataDir), item.key, this.openDeps(), platform);
    const fill = (menu: Menu, list: MenuEntry[]): void => {
      for (const e of list) {
        menu.addItem((mi) => {
          mi.setTitle(e.title);
          if (e.disabled) mi.setDisabled(true);
          if (e.submenu) {
            const sub = (mi as unknown as { setSubmenu?: () => Menu }).setSubmenu?.();
            if (sub) fill(sub, e.submenu);
            else
              mi.onClick(() => {
                const second = new Menu();
                fill(second, e.submenu!);
                second.showAtMouseEvent(evt);
              });
          } else if (e.run) {
            mi.onClick(() => e.run!());
          }
        });
      }
    };
    const menu = new Menu();
    fill(menu, entries);
    menu.showAtMouseEvent(evt);
  }

  /** Fecha de la última sincronización correcta; si aún no hay ninguna, la de la copia en disco. */
  lastSyncAt(): number | null {
    return this.settings.lastSyncAt || this.cacheInfo?.savedAt || null;
  }

  private markSynced(): void {
    this.settings.lastSyncAt = Date.now();
    void this.saveSettings();
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  createSource(): LocalApiSource {
    const token = this.captureLibraryOperation();
    const assertCurrent = () => { if (!this.isCurrentLibraryOperation(token)) throw new LibraryOperationInvalidatedError(); };
    return new LocalApiSource({
      assertCurrent,
      libraryPath: this.settings.libraryPath,
      http: nodeHttp, // Node devuelve los 3xx sin seguir Location a otro destino.
    });
  }

  async diagnose(): Promise<void> {
    const d = await diagnoseConnection(TRANSPORTS, this.settings.libraryPath);
    new ReportModal(this.app, renderDiagnosis(d), null, t("Diagnóstico de conexión", "Connection diagnostics")).open();
  }

  private reportError(e: unknown): void {
    if (e instanceof ZoteroConnectionError) {
      new Notice(t(`${e.message}\n${e.hint}\nUsa el comando «Diagnosticar la conexión con Zotero» para más detalle.`, `${e.message}\n${e.hint}\nRun “Diagnose Zotero connection” for more details.`), 12000);
    } else {
      new Notice(`Error: ${(e as Error).message}`, 8000);
      console.error("[zotero-library]", e);
    }
  }

  async testConnection(): Promise<void> {
    try {
      const ping = await this.createSource().ping();
      new Notice(t(`Conectado a Zotero. Entidades: ${ping.total}. Versión de la biblioteca: ${ping.libraryVersion}.`, `Connected to Zotero. Records: ${ping.total}. Library version: ${ping.libraryVersion}.`));
    } catch (e) {
      if (e instanceof ZoteroConnectionError && e.status === undefined) {
        // Sin respuesta HTTP: abrir directamente el diagnóstico.
        await this.diagnose();
      } else {
        this.reportError(e);
      }
    }
  }

  /** Carga en curso: si se pide otra mientras tanto, se comparte (Zotero solo atiende de una en una). */
  private loading: Promise<LibraryIndex | null> | null = null;
  private syncing: ReturnType<ZoteroLibraryPlugin["runSync"]> | null = null;

  async loadLibrary(announce: boolean, onProgress?: (loaded: number, total: number) => void): Promise<LibraryIndex | null> {
    if (!this.loading) {
      const pending = this.runLoad(onProgress).finally(() => { if (this.loading === pending) this.loading = null; });
      this.loading = pending;
    }
    const index = await this.loading;
    if (announce && index) {
      const s = index.stats();
      new Notice(t(`Biblioteca cargada en ${this.loadMs} ms: ${s.items} ítems, ${s.annotations} anotaciones, ${s.collections} colecciones.`, `Library loaded in ${this.loadMs} ms: ${s.items} items, ${s.annotations} annotations, ${s.collections} collections.`), 8000);
    }
    return index;
  }

  private async runLoad(onProgress?: (loaded: number, total: number) => void): Promise<LibraryIndex | null> {
    const progress = new Notice(t("Cargando la biblioteca de Zotero…", "Loading Zotero library…"), 0);
    trace.log("loadLibrary: empieza la descarga completa");
    const previous = this.index;
    let token: LibraryOperationToken | undefined;
    try {
      token = this.captureLibraryOperation();
      const t0 = Date.now();
      const raw = await this.createSource().fetchLibrary((loaded, total) => {
        progress.setMessage(t(`Cargando la biblioteca de Zotero… ${loaded}/${total}`, `Loading Zotero library… ${loaded}/${total}`));
        onProgress?.(loaded, total);
      });
      if (!this.isCurrentLibraryOperation(token)) { progress.hide(); return null; }
      if (this.index !== previous) { progress.hide(); return this.getIndex(); }
      if (raw.truncated || raw.annotationErrors) throw new IncompleteLibraryError(t("biblioteca", "library"));
      this.index = LibraryIndex.fromRaw(raw);
      this.indexSourceId = token.sourceId;
      this.loadMs = Date.now() - t0;
      this.session = { ...this.session, origin: "download", ms: this.loadMs };
      this.cacheInfo = null;
      this.markSynced();
      void this.saveCache();
      progress.hide();
      trace.log(`loadLibrary: terminada en ${this.loadMs} ms (${raw.entities.length} entidades, ${raw.requests ?? "?"} peticiones)`);
      if (raw.truncated) new Notice(t("Aviso: llegaron menos entidades de las anunciadas.", "Warning: Zotero returned fewer records than reported."), 8000);
      return this.index;
    } catch (e) {
      progress.hide();
      if (token && !this.isCurrentLibraryOperation(token)) return null;
      if (this.index !== previous) return this.getIndex();
      trace.error("loadLibrary", e);
      this.reportError(e);
      return null;
    }
  }

  // ----- Copia en disco y sincronización incremental -----

  private cachePath(): string {
    return normalizePath(`${this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`}/library-cache.json.gz`);
  }

  /** Abre la biblioteca desde la copia en disco (casi instantáneo). */
  async loadFromCache(): Promise<LibraryIndex | null> {
    if (!this.settings.useDiskCache) return null;
    if (this.getIndex()) return this.getIndex();
    const previous = this.index;
    const token = this.captureLibraryOperation();
    try {
      const adapter = this.app.vault.adapter;
      const path = this.cachePath();
      if (!(await adapter.exists(path))) return null;
      const t0 = Date.now();
      trace.log("loadFromCache: leyendo la copia");
      const bytes = await adapter.readBinary(path);
      trace.log(`loadFromCache: leída (${(bytes.byteLength / 1e6).toFixed(1)} MB comprimidos) en ${Date.now() - t0} ms`);
      const packed = await unpackCache(bytes);
      trace.log(`loadFromCache: descomprimida en ${Date.now() - t0} ms${packed ? "" : " (copia inválida)"}`);
      if (!packed || packed.meta.sourceId !== token.sourceId || !this.isCurrentLibraryOperation(token)) return null;
      if (this.index !== previous) return this.getIndex();
      this.index = LibraryIndex.fromRaw(packed.raw);
      this.indexSourceId = token.sourceId;
      this.cacheInfo = { savedAt: packed.meta.savedAt, ms: Date.now() - t0 };
      this.session = { ...this.session, origin: "cache", ms: this.cacheInfo.ms, cacheSavedAt: packed.meta.savedAt };
      trace.log(`loadFromCache: índice listo en ${this.cacheInfo.ms} ms`);
      return this.index;
    } catch (e) {
      trace.error("loadFromCache", e);
      return null;
    }
  }

  async saveCache(): Promise<void> {
    const index = this.getIndex();
    if (!this.settings.useDiskCache || !index) return;
    const token = this.captureLibraryOperation();
    const raw = index.toRaw();
    const meta = { savedAt: Date.now(), libraryPath: this.settings.libraryPath, sourceId: token.sourceId, plugin: this.manifest.version };
    const adapter = this.app.vault.adapter;
    const path = this.cachePath();
    const write = this.cacheWrites.then(async () => {
      if (!this.isCurrentLibraryOperation(token) || !this.settings.useDiskCache) return;
      const data = await packCache(raw, meta);
      if (!this.isCurrentLibraryOperation(token) || !this.settings.useDiskCache) return;
      const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
      await adapter.writeBinary(path, buffer);
    }).catch((error: unknown) => { trace.error("saveCache", error); });
    this.cacheWrites = write;
    await write;
  }

  async clearCache(): Promise<boolean> {
    const adapter = this.app.vault.adapter;
    const path = this.cachePath();
    const clearing = this.cacheWrites.then(async () => {
      if (!(await adapter.exists(path))) return false;
      await adapter.remove(path);
      return true;
    });
    this.cacheWrites = clearing.then(() => undefined, () => undefined);
    return clearing;
  }

  /**
   * Pone la biblioteca al día. Si la versión no cambió, no hace nada; si cambió,
   * pide solo lo modificado (y lo eliminado) y, si la API no lo permite, recarga todo.
   */
  syncLibrary(): ReturnType<ZoteroLibraryPlugin["runSync"]> {
    if (!this.syncing) {
      const pending = this.runSync().finally(() => { if (this.syncing === pending) this.syncing = null; });
      this.syncing = pending;
    }
    return this.syncing;
  }

  private async runSync(): Promise<{ status: "unchanged" | "incremental" | "full" | "offline" | "failed"; index: LibraryIndex | null; message?: string; ms: number }> {
    const t0 = Date.now();
    let token: LibraryOperationToken | undefined;
    const done = (status: "unchanged" | "incremental" | "full" | "offline" | "failed", message?: string) => {
      if (token && !this.isCurrentLibraryOperation(token)) return { status: "failed" as const, index: null, message: new LibraryOperationInvalidatedError().message, ms: Date.now() - t0 };
      trace.log(`syncLibrary: ${status} en ${Date.now() - t0} ms${message ? ` (${message})` : ""}`);
      this.session = { ...this.session, lastSync: { status, ms: Date.now() - t0, at: Date.now() } };
      return { status, index: this.index, message, ms: Date.now() - t0 };
    };
    let source: LocalApiSource;
    let previous: LibraryIndex | null = null;
    let version: number;
    try {
      if (this.index && !this.getIndex()) this.invalidateLibrary();
      token = this.captureLibraryOperation();
      previous = this.index;
      source = this.createSource();
      version = (await source.ping()).libraryVersion;
    } catch (e) {
      return done("offline", (e as Error).message);
    }
    if (!this.isCurrentLibraryOperation(token)) return done("failed");
    if (this.index !== previous) return done("unchanged");
    if (this.index && version > 0 && version === this.index.libraryVersion) {
      this.markSynced();
      return done("unchanged");
    }

    try {
      let raw: RawLibrary | null = null;
      let status: "incremental" | "full" = "full";
      if (this.index?.annotationSource === "items" && this.index.libraryVersion > 0 && version > this.index.libraryVersion) {
        try {
          const current = this.index.toRaw();
          const changes = await source.fetchChanges(this.index.libraryVersion, {
            items: new Set(current.entities.map((e) => e.key)),
            collections: new Set(current.collections.map((c) => c.key)),
          });
          if (changes.deleted) {
            raw = mergeChanges(current, changes, version);
            status = "incremental";
          }
        } catch {
          raw = null; // se recarga todo
        }
      }
      if (!this.isCurrentLibraryOperation(token)) return done("failed");
      if (this.index !== previous) return done("unchanged");
      if (!raw) raw = await source.fetchLibrary();
      if (!this.isCurrentLibraryOperation(token)) return done("failed");
      if (this.index !== previous) return done("unchanged");
      if (raw.truncated || raw.annotationErrors) throw new IncompleteLibraryError(t("biblioteca", "library"));
      this.index = LibraryIndex.fromRaw(raw);
      this.indexSourceId = token.sourceId;
      this.cacheInfo = null;
      this.markSynced();
      void this.saveCache();
      return done(status);
    } catch (e) {
      return done("failed", (e as Error).message);
    }
  }

  private watchTemplateFiles(tab: ZoteroLibrarySettingTab): void {
    const changed = (file: TAbstractFile, oldPath?: string) => {
      const folder = this.settings.templatesFolder;
      const touches = (path: string) => !folder || path === folder || path.startsWith(`${folder}/`) || folder.startsWith(`${path}/`);
      if (!touches(file.path) && !(oldPath && touches(oldPath))) return;
      const paths = this.templatePaths();
      const stateChanged = reconcileTemplateSelections(this.settings.viewState, this.settings.templateLists, paths);
      tab.refreshTemplateControls();
      this.refreshTemplateSettings();
      if (stateChanged) void this.saveSettings();
    };
    this.registerEvent(this.app.vault.on("create", changed));
    this.registerEvent(this.app.vault.on("delete", changed));
    this.registerEvent(this.app.vault.on("modify", changed));
    this.registerEvent(this.app.vault.on("rename", changed));
  }

  /** Actualiza las vistas abiertas sin volver a pedir la biblioteca a Zotero. */
  refreshTemplateSettings(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof ZoteroLibraryView) leaf.view.refreshTemplates();
    }
  }

  templateChoices(kind: TemplateKind): string[] {
    return availableTemplatePaths(kind, this.settings.templateLists, this.templatePaths());
  }

  /** Rutas relativas de las plantillas de la carpeta configurada. */
  templatePaths(): string[] {
    const folder = this.settings.templatesFolder;
    const root = folder ? this.app.vault.getAbstractFileByPath(folder) : this.app.vault.getRoot();
    if (!(root instanceof TFolder)) return [];
    return listTemplatesInTree(root, folder);
  }

  /** Crea el motor con las plantillas actuales de la carpeta (para {% include %}). */
  /** Último motor creado: se reutiliza mientras no cambien las plantillas (así no se recompilan en cada dibujado). */
  private engineCache: { signature: string; engine: TemplateEngine; templates: Map<string, string> } | null = null;

  async createEngine(): Promise<{ engine: TemplateEngine; templates: Map<string, string> }> {
    const folder = this.settings.templatesFolder;
    const root = folder ? this.app.vault.getAbstractFileByPath(folder) : this.app.vault.getRoot();
    const paths = root instanceof TFolder ? listTemplatesInTree(root, folder) : [];
    const files = paths
      .map((path) => this.app.vault.getAbstractFileByPath(folder ? `${folder}/${path}` : path))
      .filter((file): file is TFile => file instanceof TFile && isTemplatePath(file.path));
    const contents = await Promise.all(files.map(async (f) => ({ path: f.path, content: await this.app.vault.cachedRead(f) })));
    const signature = `${folder}\u0000${contents.map((c) => `${c.path}\u0001${c.content}`).join("\u0000")}`;
    if (this.engineCache?.signature === signature) return { engine: this.engineCache.engine, templates: this.engineCache.templates };
    const templates = buildTemplateMap(contents, folder);
    const engine = new TemplateEngine({ moment: moment as unknown as MomentFn, templates });
    this.engineCache = { signature, engine, templates };
    return { engine, templates };
  }

  contextOptions(engine: TemplateEngine): ContextOptions {
    return {
      dataDir: this.settings.zoteroDataDir,
      imagesFolder: this.settings.imagesFolder,
      imageNameTemplate: this.settings.imageNameTemplate,
      renderString: (t, c) => engine.render(t, c),
    };
  }

  async renderItemTemplate(templatePath: string, itemKey: string): Promise<string> {
    const token = this.captureLibraryOperation();
    const index = this.getIndex() ?? (await this.loadLibrary(false));
    if (!index) throw new Error(t("No se pudo cargar la biblioteca de Zotero.", "Could not load the Zotero library."));
    const item = index.items.get(itemKey);
    if (!item) throw new Error(t(`No hay ningún ítem con la clave ${itemKey}. ¿Es la clave del ítem y no la del adjunto?`, `No item has the key ${itemKey}. Check that you entered an item key.`));
    const { engine, templates } = await this.createEngine();
    if (!this.isCurrentLibraryOperation(token)) throw new LibraryOperationInvalidatedError();
    const source = templates.get(templatePath);
    if (!this.templatePaths().includes(templatePath) || source === undefined) throw new Error(t(`No encuentro la plantilla «${templatePath}» en «${this.settings.templatesFolder}».`, `Could not find the template “${templatePath}” in “${this.settings.templatesFolder}”.`));
    const all = index.annotationsOf(itemKey);
    return engine.render(source, itemContext(index, item, all, all, this.contextOptions(engine)), templatePath);
  }

  /** Elige una plantilla por defecto y la vuelca a una nota de la raíz de la bóveda. */
  pickDefaultTemplate(): void {
    new DefaultTemplatePicker(this.app, (entry) => void this.createDefaultTemplateNote(entry)).open();
  }

  /**
   * Crea en la raíz de la bóveda una nota con el contenido de una plantilla por defecto, para editarla.
   * No cambia la opción «por defecto» ni vigila la nota después: si la mueves a la carpeta de plantillas, la eliges en los ajustes.
   */
  async createDefaultTemplateNote(entry: DefaultTemplateEntry): Promise<void> {
    const path = normalizePath(entry.fileName);
    const existing = this.app.vault.getAbstractFileByPath(path);
    const write = async (): Promise<void> => {
      try {
        let file: TFile;
        if (existing instanceof TFile) {
          await this.app.vault.modify(existing, entry.source);
          file = existing;
        } else {
          file = await this.app.vault.create(path, entry.source);
        }
        await this.app.workspace.getLeaf(true).openFile(file);
        new Notice(t(`${existing instanceof TFile ? "Nota reemplazada" : "Nota creada"} en la raíz: «${path}». Para usarla, muévela a «${this.settings.templatesFolder}» y elígela en los ajustes o en los paneles.`, `${existing instanceof TFile ? "Replaced" : "Created"} the note “${path}” at the vault root. To use it, move it to “${this.settings.templatesFolder}” and select it in settings or a panel.`), 9000);
      } catch (e) {
        trace.error("createDefaultTemplateNote", e);
        new Notice(t(`No se pudo crear la nota: ${(e as Error).message}`, `Could not create the note: ${(e as Error).message}`), 8000);
      }
    };
    if (existing && !(existing instanceof TFile)) {
      new Notice(t(`«${path}» existe y no es una nota; cámbiale el nombre o muévela.`, `“${path}” already exists. Rename or move it before creating the note.`), 8000);
      return;
    }
    if (existing instanceof TFile) new ConfirmReplaceModal(this.app, path, () => void write()).open();
    else await write();
  }

  /** Datos de la biblioteca para el explorador: los mismos contextos que reciben las plantillas. */
  private async explorerSource(index: LibraryIndex): Promise<ExplorerSource> {
    const { engine } = await this.createEngine();
    const opts = this.contextOptions(engine);
    return {
      itemLabel: (k) => {
        const it = index.entry(k);
        return it ? itemLabel(it) : k;
      },
      itemContext: (k) => {
        const it = index.entry(k);
        if (!it) return null;
        const all = index.annotationsOf(k);
        return itemContext(index, it, all, all, opts);
      },
      libraryItems: () => [...index.items.values(), ...index.attachmentItems.values()].map((i) => ({ key: i.key, label: itemLabel(i) })),
      itemKeyOfAnnotation: (k) => {
        const a = index.annotations.get(k);
        return a ? index.itemKeyOf(a) : null;
      },
    };
  }

  /** Abre el explorador de datos; copia `{{ variable }}` al portapapeles con cada clic. */
  async openExplorer(start: ExplorerStart): Promise<void> {
    const token = this.captureLibraryOperation();
    const index = this.getIndex() ?? (await this.loadLibrary(false));
    if (!index) {
      new Notice(t("No se pudo cargar la biblioteca de Zotero.", "Could not load the Zotero library."), 6000);
      return;
    }
    const source = await this.explorerSource(index);
    if (!this.isCurrentLibraryOperation(token)) return;
    const copy = (text: string, what: CopyKind) => {
      if (!this.isCurrentLibraryOperation(token)) return;
      if (!text) {
        new Notice(t("Ese valor está vacío: no hay nada que copiar.", "This value is empty. There is nothing to copy."), 2500);
        return;
      }
      const shown = text.replace(/\s+/g, " ").trim();
      const label = `${what === "valor" ? t("Valor copiado", "Value copied") : t("Variable copiada", "Variable copied")}: ${shown.length > 80 ? `${shown.slice(0, 79)}…` : shown}`;
      void writeClipboardText(text).then(
        () => new Notice(label, 2500),
        () => new Notice(t("No se pudo copiar al portapapeles.", "Could not copy to the clipboard."), 4000),
      );
    };
    this.openLibraryModal(new DataExplorerModal(this.app, source, copy, start), token);
  }

  private async withCommandLibrary(run: (index: LibraryIndex, token: LibraryOperationToken) => void | Promise<void>): Promise<void> {
    let token: LibraryOperationToken;
    try {
      token = this.captureLibraryOperation();
    } catch (error) {
      this.reportError(error);
      return;
    }
    // La carga compartida ya informa del error si no logra obtener el índice.
    const index = await (this.getIndex() ?? this.loadLibrary(false));
    if (index && this.isCurrentLibraryOperation(token)) await run(index, token);
  }

  /** Comando: elegir un ítem de la biblioteca y explorar sus datos. */
  pickItemToExplore(): Promise<void> {
    return this.withCommandLibrary((index, token) => {
      const choices = [...index.items.values(), ...index.attachmentItems.values()].map((i) => ({ key: i.key, label: itemLabel(i) }));
      this.openLibraryModal(new ItemPickerModal(this.app, choices, (key) => {
        if (this.isCurrentLibraryOperation(token)) void this.openExplorer({ kind: "item", key });
      }), token);
    });
  }

  openCompare(): Promise<void> {
    return this.withCommandLibrary((_index, token) => {
      const settings = this.settings;
      this.openLibraryModal(new CompareModal(this.app, {
        templates: () => this.templatePaths(),
        // getActiveFile devuelve la nota activa o, si la vista no es una nota, la última abierta
        activeNotePath: () => this.app.workspace.getActiveFile()?.path ?? this.app.workspace.getLastOpenFiles()[0] ?? null,
        loadState: () => ({ template: settings.compareTemplate, itemKey: settings.compareItemKey, notePath: settings.compareNotePath }),
        saveState: async (st) => {
          if (!this.isCurrentLibraryOperation(token)) throw new LibraryOperationInvalidatedError();
          settings.compareTemplate = st.template;
          settings.compareItemKey = st.itemKey;
          settings.compareNotePath = st.notePath;
          await this.saveSettings();
        },
        renderItemTemplate: (t, k) => {
          if (!this.isCurrentLibraryOperation(token)) return Promise.reject(new LibraryOperationInvalidatedError());
          return this.renderItemTemplate(t, k);
        },
        readNote: async (path) => {
          const f = this.app.vault.getAbstractFileByPath(path) ?? this.app.vault.getAbstractFileByPath(`${path}.md`);
          return f instanceof TFile ? this.app.vault.cachedRead(f) : null;
        },
        describeAnnotations: (keys) =>
          keys.map((k) => {
            const a = this.index?.annotations.get(k);
            return a ? t(`${k}: sortIndex ${a.sortIndex || "(vacío)"} · alta ${a.dateAdded} · página ${a.pageLabel || "?"}`, `${k}: sortIndex ${a.sortIndex || "(empty)"} · added ${a.dateAdded} · page ${a.pageLabel || "?"}`) : t(`${k}: no está en la biblioteca cargada`, `${k}: missing from the loaded library`);
          }),
      }), token);
    });
  }

  openSearchPreview(): Promise<void> {
    return this.withCommandLibrary((index, token) => {
      this.openLibraryModal(new SearchPreviewModal(this.app, index), token);
    });
  }

  openReport(): Promise<void> {
    return this.withCommandLibrary(async (index, token) => {
      try {
        const checks = await runVerification({
          source: this.createSource(),
          index,
          fs: createNodeFs((p) => fsp.access(p), (p) => fsp.readdir(p), (p) => fsp.realpath(p), this.settings.zoteroDataDir),
          dataDir: this.settings.zoteroDataDir,
          session: this.session,
        });
        const markdown = renderReport(checks, {
          date: new Date().toISOString(),
          pluginVersion: this.manifest.version,
        });
        this.openLibraryModal(new ReportModal(this.app, markdown, () => this.saveReportNote(markdown, token)), token);
      } catch (e) {
        if (this.isCurrentLibraryOperation(token)) this.reportError(e);
      }
    });
  }

  private async saveReportNote(markdown: string, token: LibraryOperationToken): Promise<void> {
    if (!this.isCurrentLibraryOperation(token)) throw new LibraryOperationInvalidatedError();
    const existing = this.app.vault.getAbstractFileByPath(REPORT_NOTE);
    const write = async (): Promise<void> => {
      if (!this.isCurrentLibraryOperation(token)) throw new LibraryOperationInvalidatedError();
      if (existing instanceof TFile) await this.app.vault.modify(existing, markdown);
      else await this.app.vault.create(REPORT_NOTE, markdown);
      new Notice(t(`Informe guardado en «${REPORT_NOTE}»`, `Report saved to “${REPORT_NOTE}”`));
    };
    if (existing && !(existing instanceof TFile)) {
      new Notice(t(`«${REPORT_NOTE}» existe y no es una nota; cámbiale el nombre o muévela.`, `“${REPORT_NOTE}” already exists. Rename or move it before saving the report.`), 8000);
      return;
    }
    if (existing instanceof TFile) this.openLibraryModal(new ConfirmReplaceModal(this.app, REPORT_NOTE, () => void write()), token);
    else await write();
  }
}
