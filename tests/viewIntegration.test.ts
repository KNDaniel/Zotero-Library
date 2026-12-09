// @vitest-environment node
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
vi.mock("obsidian", async () => (await import("./obsidianStub")).mockObsidian());
import { deferred, libraryHttp, pluginHarness } from "./pluginHarness";
import { installObsidianDom } from "./obsidianDom";
import { ZoteroLibraryView } from "../src/ui/ZoteroLibraryView";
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
    await new ZoteroLibrarySettingTab(h.app, h.plugin).setControlValue("baseUrl", "http://127.0.0.1:23120");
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
