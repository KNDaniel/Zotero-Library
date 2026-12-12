// @vitest-environment node
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
vi.mock("obsidian", async () => (await import("./obsidianStub")).mockObsidian());
import { Setting, TFile, TFolder } from "obsidian";
import { deferred, libraryHttp, pluginHarness, reply } from "./pluginHarness";
import { item, attachment, annotation } from "./fixtures";
import { modalState, noticeState } from "./obsidianStub";
import { installObsidianDom } from "./obsidianDom";
import { defaultViewState, derive } from "../src/ui/state";
import { TEMPLATE_KINDS } from "../src/template/choices";
import { ZoteroLibraryView } from "../src/ui/ZoteroLibraryView";
import { packCache } from "../src/index/cache";
import { snapshot } from "./pluginHarness";
import { ZoteroLibrarySettingTab } from "../src/settings/SettingTab";

let dom: JSDOM;
const views: ZoteroLibraryView[] = [];
beforeAll(() => {
  dom = new JSDOM("<!doctype html><html><body></body></html>");
  for (const key of ["window", "document", "Node", "Element", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "Event", "MouseEvent", "KeyboardEvent"]) Object.defineProperty(globalThis, key, { configurable: true, value: Reflect.get(dom.window, key) });
  installObsidianDom(window as unknown as Window & typeof globalThis);
});
afterEach(async () => { for (const view of views.splice(0)) { await view.onClose(); view.contentEl.remove(); } vi.useRealTimers(); });
afterAll(() => dom.window.close());
async function mount(h: ReturnType<typeof pluginHarness>) {
  const view = new ZoteroLibraryView({ app: h.app } as never, h.plugin);
  views.push(view); document.body.append(view.contentEl);
  await view.onOpen(); await view.ready;
  return view;
}
const sync = (view: ZoteroLibraryView) => {
  const button = [...view.contentEl.querySelectorAll("button")].find(b => b.textContent === "Sincronizar con Zotero")!;
  button.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
};

it("cerrar antes del guardado diferido conserva la última búsqueda", async () => {
  const h = pluginHarness(), view = await mount(h);
  const input = view.contentEl.querySelector<HTMLInputElement>('.zl-simple input')!;
  input.value = "Búsqueda recién escrita";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await view.onClose();
  expect(h.plugin.settings.viewState.searchText).toBe("Búsqueda recién escrita");
});

describe.each(["openSearchPreview", "openCompare", "pickItemToExplore", "openReport"] as const)("comando %s", command => {
  it("muestra una sola vez el error de Zotero y no abre un modal sin biblioteca", async () => {
    const { plugin } = pluginHarness(async () => { throw new Error("Zotero desconectado"); });
    const before = noticeState.length;
    const opened = modalState.opened.length;
    await plugin[command]();
    const notices = noticeState.slice(before).filter(message => !message.startsWith("Cargando"));
    expect(notices).toEqual([expect.stringContaining("Zotero desconectado")]);
    expect(modalState.opened).toHaveLength(opened);
  });

  it("explica una ruta de biblioteca incompleta antes de consultar Zotero", async () => {
    const http = vi.fn(libraryHttp);
    const { plugin } = pluginHarness(http);
    plugin.settings.libraryPath = "groups/";
    const before = noticeState.length;
    const opened = modalState.opened.length;
    await plugin[command]();
    expect(noticeState.slice(before)).toEqual([expect.stringContaining("groups/<id numérico>")]);
    expect(http).not.toHaveBeenCalled();
    expect(modalState.opened).toHaveLength(opened);
  });

  it("descarta una carga que termina después de cambiar de biblioteca", async () => {
    const response = deferred<ReturnType<typeof reply>>();
    const started = deferred<void>();
    const { plugin } = pluginHarness(async () => { started.resolve(); return response.promise; });
    const pending = plugin[command]();
    await started.promise;
    plugin.settings.libraryPath = "groups/42";
    plugin.invalidateLibrary();
    const before = noticeState.length;
    const opened = modalState.opened.length;
    response.resolve(reply(snapshot().entities));
    await pending;
    expect(noticeState).toHaveLength(before);
    expect(modalState.opened).toHaveLength(opened);
  });
});

it("el informe descarta el índice en memoria antes de consultar una biblioteca recién cambiada", async () => {
  const http = vi.fn(libraryHttp);
  const { plugin } = pluginHarness(http);
  await plugin.loadLibrary(false);
  http.mockClear();
  const before = noticeState.length;
  const opened = modalState.opened.length;
  const pending = plugin.openReport();
  plugin.settings.libraryPath = "groups/42";
  plugin.invalidateLibrary();
  await pending;
  expect(http).not.toHaveBeenCalled();
  expect(noticeState).toHaveLength(before);
  expect(modalState.opened).toHaveLength(opened);
});

describe("recuperación de la vista", () => {
  it("monta tres paneles en la misma vista tras fallar la primera carga", async () => {
    let online = false;
    const h = pluginHarness(req => online ? libraryHttp(req) : Promise.reject(new Error("simulated offline")));
    h.plugin.settings.useDiskCache = false;
    const view = await mount(h);
    expect(view.health()).toBe("failed"); expect(view.contentEl.querySelectorAll(".zl-panel")).toHaveLength(0);
    online = true; sync(view);
    await vi.waitFor(() => expect(view.health()).toBe("ready"));
    expect(view.contentEl.querySelectorAll(".zl-items, .zl-tags, .zl-results")).toHaveLength(3);
    expect(view.contentEl.textContent).not.toContain("No se pudo cargar la biblioteca");
    expect(view.contentEl.querySelector(".zl-status")?.textContent).toBe("Sincronizado");
    const items = view.contentEl.querySelector(".zl-items");
    sync(view); await vi.waitFor(() => expect(view.contentEl.querySelector(".zl-status")?.textContent).toBe("Sincronizado"));
    expect(view.contentEl.querySelector(".zl-items")).toBe(items);
    expect(view.contentEl.querySelectorAll(".zl-items, .zl-tags, .zl-results")).toHaveLength(3);
  });
  it("mantiene el fallo recuperable si Zotero continúa sin responder", async () => {
    const h = pluginHarness(async () => { throw new Error("simulated offline"); });
    const view = await mount(h); sync(view);
    await vi.waitFor(() => expect(view.contentEl.querySelector(".zl-status")?.textContent).not.toBe("Sincronizando con Zotero…"));
    expect(view.health()).toBe("failed");
    expect(view.contentEl.querySelectorAll(".zl-items, .zl-tags, .zl-results")).toHaveLength(0);
    expect(view.contentEl.querySelector(".zl-status")?.textContent).not.toBe("Sincronizado");
  });
  it("limpia el origen anterior y monta los nuevos paneles solo al sincronizar", async () => {
    const h = pluginHarness();
    const view = await mount(h);
    expect(view.health()).toBe("ready");
    await new ZoteroLibrarySettingTab(h.app, h.plugin).setControlValue("libraryPath", "groups/42");
    expect(view.contentEl.querySelectorAll(".zl-items, .zl-tags, .zl-results")).toHaveLength(0);
    expect(view.contentEl.textContent).toContain("La conexión cambió");
    sync(view);
    await vi.waitFor(() => expect(view.health()).toBe("ready"));
    expect(view.contentEl.querySelectorAll(".zl-items, .zl-tags, .zl-results")).toHaveLength(3);
    expect(view.contentEl.querySelector(".zl-items")?.textContent).toContain("ITEMBBB1");
    expect(view.contentEl.querySelector(".zl-items")?.textContent).not.toContain("ITEMAAA1");
  });
});

it("recupera paneles si el comando de carga ya dejó el host al día", async () => {
  let online = false;
  const h = pluginHarness(req => online ? libraryHttp(req) : Promise.reject(new Error("simulated offline")));
  const view = await mount(h);
  online = true; await h.plugin.loadLibrary(false);
  sync(view);
  await vi.waitFor(() => expect(view.health()).toBe("ready"));
  expect(view.contentEl.querySelectorAll(".zl-items, .zl-tags, .zl-results")).toHaveLength(3);
});


async function controlledView() {
  const data = [item("FIRST001", { title: "Libro inicial" }), item("SECOND01", { title: "Libro segundo" }), attachment("ATTAAA01", "FIRST001"), annotation("ANNAAA01", "ATTAAA01", { annotationText: "Anotación real" })];
  const h = pluginHarness(async ({ url }) => reply(new URL(url).pathname.endsWith("/collections") ? [] : data));
  h.plugin.settings.useDiskCache = false;
  const view = await mount(h);
  await vi.waitFor(() => expect(view.contentEl.querySelector(".zl-results-body")?.textContent).toContain("Selecciona"));
  const engine = await h.plugin.createEngine();
  const gates: Array<ReturnType<typeof deferred<typeof engine>>> = [];
  h.plugin.createEngine = () => { const gate = deferred<typeof engine>(); gates.push(gate); return gate.promise; };
  const renders: Promise<void>[] = [];
  const render = view.renderResults.bind(view);
  view.renderResults = (...args: Parameters<typeof render>) => { const promise = render(...args); renders.push(promise); return promise; };
  const pick = (title: string) => [...view.contentEl.querySelectorAll(".zl-items .zl-item-row")].find(e => e.textContent?.includes(title))!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  const start = async () => { pick("Libro inicial"); await vi.waitFor(() => expect(gates.length).toBe(1)); };
  const second = async () => { pick("Libro inicial"); pick("Libro segundo"); await vi.waitFor(() => expect(gates.length).toBe(2)); };
  return { ...h, view, engine, gates, renders, pick, start, second, body: view.contentEl.querySelector<HTMLElement>(".zl-results-body")! };
}

describe("adopción de resultados asíncronos", () => {
  it("mantiene la última selección aunque termine primero la lectura más reciente", async () => {
    const h = await controlledView(); await h.start(); await h.second();
    h.gates[1].resolve(h.engine); await h.renders[1];
    expect(h.body.textContent).toContain("Libro segundo");
    h.gates[0].resolve(h.engine); await h.renders[0];
    expect(h.body.textContent).toContain("Libro segundo"); expect(h.body.textContent).not.toContain("Libro inicial");
    h.plugin.createEngine = async () => h.engine;
    const note = [...h.view.contentEl.querySelectorAll(".zl-output button")].find(e => e.textContent === "Nueva nota")!;
    note.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(h.notes).toHaveLength(1));
    expect(h.notes[0].text).toContain("Libro segundo"); expect(h.notes[0].text).not.toContain("Libro inicial");
  });
  it("no mezcla el estado actual de modo y búsqueda con datos derivados anteriores", async () => {
    const h = await controlledView(); await h.start();
    const query = h.view.contentEl.querySelector<HTMLInputElement>(".zl-content-search input")!;
    query.value = "inexistente"; query.dispatchEvent(new window.Event("input", { bubbles: true }));
    [...h.view.contentEl.querySelectorAll(".zl-results .zl-panel-head button")].find(e => e.textContent === "Anotaciones")!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(h.gates.length).toBe(2));
    h.gates[1].resolve(h.engine); await h.renders[1];
    expect(h.body.querySelectorAll(".zl-card")).toHaveLength(0);
    h.gates[0].resolve(h.engine); await h.renders[0];
    expect(h.body.querySelectorAll(".zl-card")).toHaveLength(0);
    expect(h.body.textContent).toContain("Ninguna anotación coincide");
  });
  it("no pinta ni repuebla resultados después de cerrar la vista", async () => {
    const h = await controlledView(); await h.start();
    const before = h.body.innerHTML;
    await h.view.onClose();
    h.gates[0].resolve(h.engine); await h.renders[0];
    expect(h.body.innerHTML).toBe(before);
  });
  it("no anuncia errores de una lectura de plantilla que ya caducó", async () => {
    const h = await controlledView(); await h.start(); await h.second();
    h.gates[1].resolve(h.engine); await h.renders[1];
    const before = noticeState.length;
    h.gates[0].reject(new Error("lectura obsoleta")); await h.renders[0];
    expect(noticeState.slice(before).some(message => message.includes("lectura obsoleta"))).toBe(false);
    expect(h.body.textContent).toContain("Libro segundo");
  });
  it("invalida el dibujo anterior desde que se pide otro, antes de su debounce", async () => {
    const h = await controlledView(); await h.start();
    h.pick("Libro inicial"); h.pick("Libro segundo");
    h.gates[0].resolve(h.engine); await h.renders[0];
    expect(h.body.textContent).not.toContain("Libro inicial");
    await vi.waitFor(() => expect(h.gates.length).toBe(2));
    h.gates[1].resolve(h.engine); await h.renders[1];
    expect(h.body.textContent).toContain("Libro segundo");
  });
});


it("cambiar la salida durante la preparación conserva la revisión y adopta el control más reciente", async () => {
  const h = await controlledView(); await h.start();
  const kind = h.view.contentEl.querySelector<HTMLSelectElement>(".zl-output select")!;
  kind.value = "bibliography"; kind.dispatchEvent(new Event("change", { bubbles: true }));
  h.gates[0].resolve(h.engine);
  await h.renders[0];
  expect(h.body.textContent).toContain("Libro inicial");
  expect(kind.value).toBe("bibliography");
  const first = h.body.querySelector(".zl-card");
  const style = h.view.contentEl.querySelector<HTMLInputElement>(".zl-output-style input")!;
  style.value = "apa"; style.dispatchEvent(new Event("input"));
  await vi.waitFor(() => expect(h.plugin.settings.viewState.outputStyle).toBe("apa"));
  expect(h.gates).toHaveLength(1);
  expect(h.body.querySelector(".zl-card")).toBe(first);
});

it("reutiliza la ficha de ítem y la actualiza cuando cambia su lista de anotaciones filtradas", async () => {
  const h = await controlledView(); await h.start();
  h.gates[0].resolve(h.engine); await h.renders[0];
  const original = h.body.querySelector(".zl-card");
  h.pick("Libro segundo");
  await vi.waitFor(() => expect(h.gates).toHaveLength(2));
  h.gates[1].resolve(h.engine); await h.renders[1];
  expect(h.body.querySelector('[data-key="FIRST001"]')).toBe(original);
  const query = h.view.contentEl.querySelector<HTMLInputElement>(".zl-content-search input")!;
  query.value = "sin-coincidencias"; query.dispatchEvent(new Event("input"));
  await vi.waitFor(() => expect(h.gates).toHaveLength(3));
  h.gates[2].resolve(h.engine); await h.renders[2];
  expect(h.body.querySelector('[data-key="FIRST001"]')).not.toBe(original);
});

async function annotationsView() {
  const data = [item("FIRST001", { title: "Libro" }), attachment("ATTAAA01", "FIRST001"), ...Array.from({ length: 71 }, (_, i) => annotation(`AN${String(i).padStart(6, "0")}`, "ATTAAA01", { annotationText: `Texto ${i}` }))];
  const h = pluginHarness(async ({ url }) => reply(new URL(url).pathname.endsWith("/collections") ? [] : data));
  h.plugin.settings.useDiskCache = false; const view = await mount(h);
  const started = deferred<void>(), render = view.renderResults.bind(view);
  let pending: Promise<void> | undefined;
  view.renderResults = (...args) => { pending = render(...args); started.resolve(); return pending; };
  view.contentEl.querySelector<HTMLElement>(".zl-item-row")!.click();
  [...view.contentEl.querySelectorAll<HTMLButtonElement>(".zl-results .zl-panel-head button")].find(e => e.textContent === "Anotaciones")!.click();
  await started.promise; await pending;
  view.renderResults = render;
  expect(view.contentEl.querySelectorAll(".zl-card-body")).toHaveLength(30);
  expect([...view.contentEl.querySelectorAll(".zl-card-body")].every(e => e.textContent!.length > 0)).toBe(true);
  return { ...h, view, body: view.contentEl.querySelector<HTMLElement>(".zl-results-body")! };
}
it("Mostrar más no guarda tarjetas vacías durante la preparación de otro render", async () => {
  const h = await annotationsView(), engine = await h.plugin.createEngine(), gate = deferred<typeof engine>();
  h.plugin.createEngine = vi.fn(() => gate.promise);
  const render = h.view.renderResults.bind(h.view); let pending: Promise<void> | undefined;
  h.view.renderResults = (...args) => { pending = render(...args); return pending; };
  const sort = h.view.contentEl.querySelector<HTMLSelectElement>(".zl-list-opts select")!;
  sort.value = "title"; sort.dispatchEvent(new window.Event("change", { bubbles: true }));
  h.body.querySelector<HTMLButtonElement>(".zl-more button")!.click();
  await vi.waitFor(() => expect(h.plugin.createEngine).toHaveBeenCalled());
  gate.resolve(engine); await pending;
  expect(h.body.querySelectorAll(".zl-card-body")).toHaveLength(30);
  h.body.querySelector<HTMLButtonElement>(".zl-more button")!.click();
  await vi.waitFor(() => expect(h.body.querySelectorAll(".zl-card-body")).toHaveLength(60));
  expect([...h.body.querySelectorAll(".zl-card-body")].every(e => e.textContent!.length > 0)).toBe(true);
});
it("cerrar la vista inhabilita los lotes del panel anterior", async () => {
  const h = await annotationsView(), before = h.body.innerHTML;
  await h.view.onClose(); h.body.querySelector<HTMLButtonElement>(".zl-more button")!.click();
  await Promise.resolve(); await Promise.resolve(); expect(h.body.innerHTML).toBe(before);
});
it("sincronizar durante apertura no vuelve a montar los paneles al terminar la caché", async () => {
  const h = pluginHarness(), path = ".obsidian/plugins/zotero-library/library-cache.json.gz";
  const bytes = await packCache(snapshot("ITEMOLD1"), { savedAt: 1, sourceId: "http://localhost:23119/api/users/0", libraryPath: "users/0", plugin: "0.9.13" });
  h.disk.set(path, Uint8Array.from(bytes).buffer);
  const started = deferred<void>(), gate = deferred<ArrayBuffer>(); h.adapter.readBinary = async () => { started.resolve(); return gate.promise; };
  const view = new ZoteroLibraryView({ app: h.app } as never, h.plugin); views.push(view); document.body.append(view.contentEl);
  await view.onOpen(); await started.promise; sync(view); await vi.waitFor(() => expect(view.health()).toBe("ready"));
  const panel = view.contentEl.querySelector<HTMLElement>(".zl-items")!;
  panel.querySelector<HTMLElement>(".zl-item-row")!.click(); panel.querySelector<HTMLButtonElement>(".zl-selected-button")!.click();
  const menu = document.querySelector(".zl-selected-menu")!;
  gate.resolve(Uint8Array.from(bytes).buffer); await view.ready;
  expect(view.contentEl.querySelector(".zl-items")).toBe(panel); expect(menu.isConnected).toBe(true);
  expect(panel.querySelector(".zl-selected-button")?.textContent).toContain("(1)");
});


it("cambiar la carpeta actualiza los selectores generales y los de una vista abierta", async () => {
  const h = pluginHarness();
  const file = Object.assign(Object.create(TFile.prototype), { path: "Plantillas/sub/Ficha.md", extension: "md" });
  const sub = Object.assign(Object.create(TFolder.prototype), { path: "Plantillas/sub", children: [file] });
  const folder = Object.assign(Object.create(TFolder.prototype), { path: "Plantillas", children: [sub] });
  h.app.vault.getAbstractFileByPath = path => path === folder.path ? folder : path === file.path ? file : null;
  h.app.vault.cachedRead = async () => "Ficha: {{ item.title }}";
  const view = await mount(h);
  h.app.workspace.getLeavesOfType = () => [{ view }] as never;
  const tab = new ZoteroLibrarySettingTab(h.app, h.plugin);
  const settingsRoot = document.body.createDiv();
  const cleanup: Array<() => void> = [];
  for (const group of tab.getSettingDefinitions()) {
    if (!("items" in group)) continue;
    for (const def of group.items ?? []) {
      if ("render" in def) {
        const teardown = def.render?.(new Setting(settingsRoot), {} as never);
        if (teardown) cleanup.push(teardown);
      }
    }
  }
  const options = () => [...settingsRoot.querySelectorAll<HTMLSelectElement>("select")];
  expect(options()).toHaveLength(7);
  expect(options().every(select => ![...select.options].some(o => o.value === "sub/Ficha.md"))).toBe(true);
  await tab.setControlValue("templatesFolder", "/Plantillas/");
  expect(h.plugin.settings.templatesFolder).toBe("Plantillas");
  expect(options().every(select => [...select.options].some(o => o.value === "sub/Ficha.md"))).toBe(true);
  expect(options().every(select => [...select.options].find(o => o.value === "sub/Ficha.md")?.text === "Plantillas/sub/Ficha.md")).toBe(true);
  const originalControls = options();
  for (const [i, select] of options().entries()) {
    select.value = "sub/Ficha.md"; select.dispatchEvent(new window.Event("change", { bubbles: true }));
    await vi.waitFor(() => expect(h.plugin.settings.templateLists[TEMPLATE_KINDS[i]]).toEqual(["sub/Ficha.md"]));
  }
  await vi.waitFor(() => expect(settingsRoot.querySelectorAll(".zl-template-entry")).toHaveLength(7));
  expect([...settingsRoot.querySelectorAll(".zl-template-path")].every(e => e.textContent === "Plantillas/sub/Ficha.md")).toBe(true);
  expect(options()).toEqual(originalControls);
  const row = view.contentEl.querySelector<HTMLSelectElement>(".zl-row-format")!;
  expect([...row.options].map(o => o.value)).not.toContain("sub/Ficha.md");
  await vi.waitFor(() => {
    for (const selector of ['select[aria-label="Plantilla de visualización"]', ".zl-output-template"]) {
      const select = view.contentEl.querySelector<HTMLSelectElement>(selector)!;
      expect([...select.options].find(o => o.value === "sub/Ficha.md")?.text).toBe("Ficha.md");
    }
  });
  const render = view.contentEl.querySelector<HTMLSelectElement>('.zl-render-template')!;
  render.value = "sub/Ficha.md"; render.dispatchEvent(new window.Event("change", { bubbles: true }));
  await vi.waitFor(() => expect(h.plugin.settings.viewState.renderItemTemplate).toBe("sub/Ficha.md"));
  const remove = settingsRoot.querySelector<HTMLButtonElement>('[data-template-kind="item"] .zl-template-entry button')!;
  remove.click();
  await vi.waitFor(() => expect(h.plugin.settings.templateLists.item).toEqual([]));
  await vi.waitFor(() => expect(render.value).toBe(""));
  expect([...render.options].map(o => o.value)).toEqual([""]);
  expect(h.plugin.settings.viewState.renderItemTemplate).toBe("");
  await tab.setControlValue("templateLists", { ...h.plugin.settings.templateLists, item: ["sub/Ficha.md"] });
  const reopened = await mount(h);
  await vi.waitFor(() => expect(reopened.contentEl.querySelector<HTMLSelectElement>(".zl-render-template")?.value).toBe(""));
  await tab.setControlValue("templatesFolder", "NoExiste");
  expect(options().every(select => ![...select.options].some(o => o.value === "sub/Ficha.md"))).toBe(true);
  cleanup.forEach(fn => fn()); settingsRoot.remove();
});


it("conserva el campo de carpeta y su foco mientras actualiza las plantillas", async () => {
  const h = pluginHarness(), tab = new ZoteroLibrarySettingTab(h.app, h.plugin);
  const container = document.body.createDiv(), input = container.createEl("input", { value: "Plantillas/sub" });
  Object.assign(tab, { containerEl: container });
  vi.spyOn(tab, "update").mockImplementation(() => container.replaceChildren());
  input.focus(); input.setSelectionRange(10, 10);
  await tab.setControlValue("templatesFolder", input.value);
  expect(input.isConnected).toBe(true); expect(document.activeElement).toBe(input); expect(input.selectionStart).toBe(10);
  container.remove();
});

it("cambiar carpeta adopta los includes de una plantilla de visualización con igual nombre y fuente", async () => {
  const h = pluginHarness(), files = new Map<string, TFile | TFolder>(), contents = new Map<string, string>();
  for (const name of ["A", "B"]) {
    const children = ["ficha.njk", "detalle.njk"].map(base => {
      const path = `${name}/${base}`, file = Object.assign(Object.create(TFile.prototype), { path, extension: "njk" });
      files.set(path, file); contents.set(path, base === "ficha.njk" ? '{% include "detalle.njk" %}' : name); return file;
    });
    files.set(name, Object.assign(Object.create(TFolder.prototype), { path: name, children }));
  }
  h.app.vault.getAbstractFileByPath = path => files.get(path) ?? null;
  h.app.vault.cachedRead = async file => contents.get(file.path)!;
  h.plugin.settings.templatesFolder = "A"; h.plugin.settings.templateLists.item = ["ficha.njk"]; h.plugin.settings.viewState.renderItemTemplate = "ficha.njk";
  const view = await mount(h); h.app.workspace.getLeavesOfType = () => [{ view }] as never;
  view.contentEl.querySelector<HTMLElement>(".zl-item-label")!.click();
  await vi.waitFor(() => expect(view.contentEl.querySelector(".zl-card-body")?.textContent).toBe("A"));
  await new ZoteroLibrarySettingTab(h.app, h.plugin).setControlValue("templatesFolder", "B");
  await vi.waitFor(() => expect(view.contentEl.querySelector(".zl-card-body")?.textContent).toBe("B"));
});

it("actualizar plantillas en varias vistas conserva el último estado guardado por el usuario", async () => {
  const h = pluginHarness(), first = await mount(h), second = await mount(h);
  h.app.workspace.getLeavesOfType = () => [{ view: first }, { view: second }] as never;
  const search = (view: ZoteroLibraryView, value: string) => {
    const input = view.contentEl.querySelector<HTMLInputElement>(".zl-items input[type=search]")!;
    input.value = value; input.dispatchEvent(new window.Event("input", { bubbles: true }));
  };
  search(second, "Secundaria");
  await vi.waitFor(() => expect(h.plugin.settings.viewState.searchText).toBe("Secundaria"));
  search(first, "Reciente");
  await vi.waitFor(() => expect(h.plugin.settings.viewState.searchText).toBe("Reciente"));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await new ZoteroLibrarySettingTab(h.app, h.plugin).setControlValue("templatesFolder", "Plantillas");
  await vi.advanceTimersByTimeAsync(800);
  expect(h.plugin.settings.viewState.searchText).toBe("Reciente");
});


it("los ajustes generales ofrecen siete listas de plantillas y ningún formato de fila", () => {
  const h = pluginHarness(), tab = new ZoteroLibrarySettingTab(h.app, h.plugin);
  const names = tab.getSettingDefinitions().flatMap(group => "items" in group ? (group.items ?? []).map(def => "name" in def ? def.name : "") : []);
  expect(names).not.toContain("Formato de fila");
});


it("Por defecto usa las plantillas incluidas aunque haya personalizadas habilitadas", async () => {
  const h = pluginHarness();
  const file = Object.assign(Object.create(TFile.prototype), { path: "Plantillas/propia.md", extension: "md" });
  const folder = Object.assign(Object.create(TFolder.prototype), { path: "Plantillas", children: [file] });
  h.app.vault.getAbstractFileByPath = path => path === folder.path ? folder : path === file.path ? file : null;
  h.app.vault.cachedRead = async () => "PERSONALIZADA";
  h.plugin.settings.templatesFolder = "Plantillas"; h.plugin.settings.templateLists.item = ["propia.md"]; h.plugin.settings.templateLists.meta = ["propia.md"];
  h.plugin.settings.copyImagesOnOutput = false; h.plugin.settings.openNewNote = false;
  const view = await mount(h); view.contentEl.querySelector<HTMLElement>(".zl-item-label")!.click();
  await vi.waitFor(() => expect(view.contentEl.querySelector(".zl-card-body")?.textContent).toContain("ITEMAAA1"));
  expect(view.contentEl.querySelector(".zl-card-body")?.textContent).not.toContain("PERSONALIZADA");
  const index = h.plugin.getIndex()!, d = derive(index, { ...defaultViewState(), selectedItems: ["ITEMAAA1"] });
  await h.plugin.runOutput("note", { kind: "meta", template: "", style: "" }, { type: "all" }, d);
  expect(h.notes[0].text).toContain("ITEMAAA1"); expect(h.notes[0].text).not.toContain("PERSONALIZADA");
  await h.plugin.runOutput("note", { kind: "meta", template: "propia.md", style: "" }, { type: "all" }, d);
  expect(h.notes[1].text).toBe("PERSONALIZADA");
});


function templatesHarness(entries: Record<string, string>) {
  const h = pluginHarness(), files = new Map<string, TFile | TFolder>();
  const root = Object.assign(Object.create(TFolder.prototype), { path: "T", children: [] as Array<TFile | TFolder> }); files.set("T", root);
  for (const path of Object.keys(entries)) {
    let folder = root;
    for (const part of path.split("/").slice(0, -1)) {
      const parentPath = `${folder.path}/${part}`;
      if (!files.has(parentPath)) { const child = Object.assign(Object.create(TFolder.prototype), { path: parentPath, children: [] }); files.set(parentPath, child); folder.children.push(child); }
      folder = files.get(parentPath) as typeof root;
    }
    const file = Object.assign(Object.create(TFile.prototype), { path: `T/${path}`, extension: path.split(".").pop() }); files.set(file.path, file); folder.children.push(file);
  }
  h.app.vault.getAbstractFileByPath = path => files.get(path) ?? null;
  h.app.vault.cachedRead = async file => entries[file.path.slice(2)];
  h.plugin.settings.templatesFolder = "T"; h.plugin.settings.copyImagesOnOutput = false; h.plugin.settings.openNewNote = false;
  h.plugin.settings.templateLists.item = ["Ficha.md"]; h.plugin.settings.templateLists.meta = ["Ficha.md"];
  return { ...h, files, root };
}
it("renderiza el archivo exacto elegido cuando otro archivo genera el mismo alias", async () => {
  const h = templatesHarness({ "Ficha.md": "ELEGIDA", "Ficha.md.njk": "OCULTA" });
  h.plugin.settings.viewState.renderItemTemplate = "Ficha.md";
  const view = await mount(h); view.contentEl.querySelector<HTMLElement>(".zl-item-label")!.click();
  await vi.waitFor(() => expect(view.contentEl.querySelector(".zl-card-body")?.textContent).toBe("ELEGIDA"));
});
it("la salida usa el archivo exacto y nunca otro archivo con un alias coincidente", async () => {
  const h = templatesHarness({ "Ficha.md": "ELEGIDA", "Ficha.md.njk": "OCULTA" });
  const index = (await h.plugin.loadLibrary(false))!, d = derive(index, { ...defaultViewState(), selectedItems: ["ITEMAAA1"] });
  await h.plugin.runOutput("note", { kind: "meta", template: "Ficha.md", style: "" }, { type: "all" }, d);
  expect(h.notes[0].text).toBe("ELEGIDA");
});
it.each(["borrada", "retirada"])("la salida vuelve a la incluida si la plantilla fue %s sin interacción en el panel", async reason => {
  const h = templatesHarness({ "Ficha.md": "ELEGIDA", "sub/Ficha.md": "OCULTA" });
  const index = (await h.plugin.loadLibrary(false))!, d = derive(index, { ...defaultViewState(), selectedItems: ["ITEMAAA1"] });
  if (reason === "borrada") { h.files.delete("T/Ficha.md"); h.root.children = h.root.children.filter((file: TFile | TFolder) => file.path !== "T/Ficha.md"); }
  else h.plugin.settings.templateLists.meta = [];
  await h.plugin.runOutput("note", { kind: "meta", template: "Ficha.md", style: "" }, { type: "all" }, d);
  expect(h.notes[0].text).toContain("ITEMAAA1"); expect(h.notes[0].text).not.toContain("OCULTA"); expect(h.notes[0].text).not.toContain("ELEGIDA");
});
it("los eventos de plantilla actualizan controles y elecciones sin cambiar filtros guardados", async () => {
  const h = templatesHarness({ "Ficha.md": "ELEGIDA", "sub/Ficha.md": "OCULTA" });
  h.plugin.settings.viewState = { renderItemTemplate: "Ficha.md", searchText: "guardada" };
  const view = await mount(h); h.app.workspace.getLeavesOfType = () => [{ view }] as never;
  const tab = new ZoteroLibrarySettingTab(h.app, h.plugin), callbacks = new Map<string, (file: TFile, oldPath?: string) => void>();
  Object.assign(h.app.vault, { on: (name: string, handler: (file: TFile, oldPath?: string) => void) => { callbacks.set(name, handler); return {}; } });
  Object.assign(h.plugin, { registerEvent: vi.fn() });
  Reflect.get(h.plugin, "watchTemplateFiles").call(h.plugin, tab);
  const removed = h.files.get("T/Ficha.md") as TFile;
  h.files.delete(removed.path); h.root.children = h.root.children.filter((file: TFile | TFolder) => file !== removed);
  callbacks.get("delete")!(removed);
  await vi.waitFor(() => expect(view.contentEl.querySelector<HTMLSelectElement>(".zl-render-template")?.value).toBe(""));
  expect(h.plugin.settings.viewState.renderItemTemplate).toBe(""); expect(h.plugin.settings.viewState.searchText).toBe("guardada");
  expect([...callbacks.keys()]).toEqual(expect.arrayContaining(["create", "delete", "modify", "rename"]));
});
