// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
vi.mock("obsidian", async () => (await import("./obsidianStub")).mockObsidian());
import { deferred, libraryHttp, modalState, pluginHarness, reply, snapshot } from "./pluginHarness";
import { installObsidianDom } from "./obsidianDom";
import { ZoteroLibrarySettingTab } from "../src/settings/SettingTab";
import { packCache, unpackCache } from "../src/index/cache";
import type { HttpClient, HttpResponse } from "../src/source/http";
import { derive, defaultViewState } from "../src/ui/state";

let dom: JSDOM;
beforeAll(() => {
  dom = new JSDOM("<!doctype html><html><body></body></html>");
  for (const key of ["window", "document", "Node", "Element", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "Event", "MouseEvent", "KeyboardEvent"]) Object.defineProperty(globalThis, key, { configurable: true, value: Reflect.get(dom.window, key) });
  installObsidianDom(window as unknown as Window & typeof globalThis);
});
afterAll(() => dom?.window.close());
const change = async (h: ReturnType<typeof pluginHarness>, key: string, value: unknown) => new ZoteroLibrarySettingTab(h.app, h.plugin).setControlValue(key, value);
const cachePath = ".obsidian/plugins/zotero-library/library-cache.json.gz";

describe("operaciones de biblioteca por origen", () => {
  it("no confunde dos servidores con la misma ruta y versión", async () => {
    const h = pluginHarness();
    await h.plugin.loadLibrary(false);
    await h.plugin.saveCache();
    await change(h, "baseUrl", "http://127.0.0.1:23120");
    const result = await h.plugin.syncLibrary();
    expect(result.status).toBe("full");
    expect(result.index?.items.has("ITEMBBB1")).toBe(true);
    expect(result.index?.items.has("ITEMAAA1")).toBe(false);
  });
  it("conserva un índice si solo cambia la representación normalizada de la URL", async () => {
    const h = pluginHarness();
    const index = await h.plugin.loadLibrary(false);
    await change(h, "baseUrl", "http://127.0.0.1:23119/");
    expect(h.plugin.getIndex()).toBe(index);
  });
  it("descarta una carga antigua y no comparte su promesa con el nuevo origen", async () => {
    const gate = deferred<HttpResponse>();
    const http: HttpClient = (req) => new URL(req.url).port === "23119" && !new URL(req.url).searchParams.has("itemType") && req.url.includes("/items") ? gate.promise : libraryHttp(req);
    const h = pluginHarness(http);
    const old = h.plugin.loadLibrary(false);
    await change(h, "baseUrl", "http://127.0.0.1:23120");
    const fresh = h.plugin.loadLibrary(false);
    gate.resolve(reply(snapshot().entities));
    expect(await old).toBeNull();
    expect((await fresh)?.items.has("ITEMBBB1")).toBe(true);
    expect(h.plugin.getIndex()?.items.has("ITEMBBB1")).toBe(true);
  });
  it("una lectura de caché no sobrevive a un cambio A→B→A", async () => {
    const h = pluginHarness();
    const bytes = await packCache(snapshot(), { savedAt: 1, libraryPath: "users/0", sourceId: "http://127.0.0.1:23119/api/users/0", plugin: "0.9.12" });
    h.disk.set(cachePath, Uint8Array.from(bytes).buffer);
    const gate = deferred<ArrayBuffer>();
    let readStarted = false;
    h.adapter.readBinary = () => { readStarted = true; return gate.promise; };
    const old = h.plugin.loadFromCache();
    await vi.waitFor(() => expect(readStarted).toBe(true));
    await Promise.resolve();
    await change(h, "baseUrl", "http://127.0.0.1:23120");
    await change(h, "baseUrl", "http://127.0.0.1:23119");
    gate.resolve(Uint8Array.from(bytes).buffer);
    expect(await old).toBeNull();
    expect(h.plugin.getIndex()).toBeNull();
  });
  it("ordena los guardados para que el último snapshot correcto quede en disco", async () => {
    const h = pluginHarness();
    const gate = deferred<void>();
    const write = h.adapter.writeBinary;
    let started = false;
    h.adapter.writeBinary = async (path, bytes) => { if (!started) { started = true; await gate.promise; } await write(path, bytes); };
    await h.plugin.loadLibrary(false);
    await vi.waitFor(() => expect(started).toBe(true));
    await change(h, "baseUrl", "http://127.0.0.1:23120");
    await h.plugin.loadLibrary(false);
    const saved = h.plugin.saveCache();
    gate.resolve();
    await saved;
    const back = await unpackCache(h.disk.get(cachePath)!);
    expect(back?.meta.sourceId).toBe("http://127.0.0.1:23120/api/users/0");
    expect(back?.raw.entities[0].key).toBe("ITEMBBB1");
  });
  it("invalida biblioteca y diálogos al cambiar biblioteca o permiso remoto", async () => {
    const h = pluginHarness();
    await h.plugin.loadLibrary(false);
    await h.plugin.openSearchPreview();
    const modal = modalState.opened[modalState.opened.length - 1]!;
    await change(h, "libraryPath", "groups/42");
    expect(h.plugin.getIndex()).toBeNull();
    expect(h.plugin.lastSyncAt()).toBeNull();
    expect(modal.closed).toBe(true);
    h.plugin.settings.baseUrl = "https://example.test";
    h.plugin.settings.allowRemoteHost = true;
    await h.plugin.loadLibrary(false);
    await change(h, "allowRemoteHost", false);
    expect(h.plugin.getIndex()).toBeNull();
  });
  it("detiene una salida pausada antes de crear archivos con otra conexión", async () => {
    const h = pluginHarness();
    const index = (await h.plugin.loadLibrary(false))!;
    const engine = await h.plugin.createEngine();
    const gate = deferred<typeof engine>();
    h.plugin.createEngine = () => gate.promise;
    const d = derive(index, { ...defaultViewState(), selectedItems: ["ITEMAAA1"] });
    const output = h.plugin.runOutput("note", { kind: "meta", template: "", style: "" }, { type: "all" }, d);
    const rejected = expect(output).rejects.toThrow(/conexión cambió/);
    await change(h, "baseUrl", "http://127.0.0.1:23120");
    gate.resolve(engine);
    await rejected;
    expect(h.notes).toEqual([]);
  });
});

describe("finalizaciones antiguas", () => {
  it("una sincronización anterior no adopta datos ni anuncia éxito para otra conexión", async () => {
    const gate = deferred<HttpResponse>();
    let hold = false;
    const h = pluginHarness(req => hold && new URL(req.url).port === "23119" && new URL(req.url).searchParams.get("limit") === "1" ? gate.promise : libraryHttp(req));
    await h.plugin.loadLibrary(false);
    hold = true;
    const old = h.plugin.syncLibrary();
    await change(h, "baseUrl", "http://127.0.0.1:23120");
    await h.plugin.syncLibrary();
    const date = h.plugin.lastSyncAt();
    gate.resolve(reply(snapshot().entities, 7));
    const result = await old;
    expect(result.status).toBe("failed");
    expect(result.index).toBeNull();
    expect(h.plugin.getIndex()?.items.has("ITEMBBB1")).toBe(true);
    expect(h.plugin.lastSyncAt()).toBe(date);
  });
  it("finalizar A no borra la promesa en curso de B", async () => {
    const a = deferred<HttpResponse>(), b = deferred<HttpResponse>();
    let bRequests = 0;
    const http: HttpClient = req => {
      const u = new URL(req.url);
      if (u.pathname.endsWith("/items") && !u.searchParams.has("itemType")) {
        if (u.port === "23119") return a.promise;
        bRequests++; return b.promise;
      }
      return libraryHttp(req);
    };
    const h = pluginHarness(http);
    const old = h.plugin.loadLibrary(false);
    await change(h, "baseUrl", "http://127.0.0.1:23120");
    const fresh = h.plugin.loadLibrary(false);
    a.resolve(reply(snapshot().entities));
    await old;
    const shared = h.plugin.loadLibrary(false);
    expect(bRequests).toBe(1);
    b.resolve(reply(snapshot("ITEMBBB1").entities));
    expect(await shared).toBe(await fresh);
  });
});
