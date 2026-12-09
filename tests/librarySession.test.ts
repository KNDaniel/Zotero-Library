// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
vi.mock("obsidian", async () => (await import("./obsidianStub")).mockObsidian());
import { deferred, libraryHttp, modalState, pluginHarness, reply, snapshot } from "./pluginHarness";
import { installObsidianDom } from "./obsidianDom";
import { ZoteroLibrarySettingTab } from "../src/settings/SettingTab";
import { packCache, unpackCache } from "../src/index/cache";
import type { HttpClient, HttpResponse } from "../src/source/http";
import { item, attachment, annotation } from "./fixtures";
import { LibraryIndex } from "../src/index/LibraryIndex";
import ZoteroLibraryPlugin from "../src/main";
import { TFile } from "obsidian";
import { noticeState } from "./obsidianStub";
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


describe("promoción de snapshots completos", () => {
  it("conserva versión, fecha y caché si también falla la recarga y recupera los cambios al reintentar", async () => {
    let version = 7, partial = false;
    const base = [item("ITEMAAA1"), attachment("ATTAAA01", "ITEMAAA1"), annotation("ANNAAA01", "ATTAAA01")];
    const changes = [item("ITEMAAA1", { title: "Actualizado" }), item("ITEMBBB1")];
    const h = pluginHarness(async ({ url }) => {
      const u = new URL(url);
      if (u.pathname.endsWith("/deleted")) return reply({ items: [], collections: [] }, version);
      if (u.pathname.endsWith("/collections") || u.searchParams.has("itemType")) return reply([], version);
      if (u.searchParams.get("limit") === "1" && !u.searchParams.has("start")) return reply([base[0]], version);
      if (partial) return reply(Number(u.searchParams.get("start") ?? 0) ? [] : [changes[0]], version, 2);
      return reply(u.searchParams.has("since") ? changes : base, version);
    });
    await h.plugin.loadLibrary(false);
    await h.plugin.saveCache();
    const previous = h.plugin.getIndex(), date = h.plugin.lastSyncAt(), cache = h.disk.get(cachePath);
    version = 8; partial = true;
    const failed = await h.plugin.syncLibrary();
    expect(failed.status).toBe("failed");
    expect(h.plugin.getIndex()).toBe(previous);
    expect(h.plugin.lastSyncAt()).toBe(date);
    await h.plugin.saveCache();
    expect((await unpackCache(h.disk.get(cachePath)!))?.raw.libraryVersion).toBe(7);
    expect(cache).toBeDefined();
    partial = false;
    const recovered = await h.plugin.syncLibrary();
    expect(recovered.index?.libraryVersion).toBe(8);
    expect(recovered.index?.items.get("ITEMAAA1")?.title).toBe("Actualizado");
    expect(recovered.index?.items.has("ITEMBBB1")).toBe(true);
  });
  it.each(["itemType-filter", "children", "none", "unknown"])("recarga altas, cambios y bajas de anotaciones procedentes de %s", async mode => {
    let version = 7;
    const base = [item("ITEMAAA1"), attachment("ATTAAA01", "ITEMAAA1")];
    const anns = () => version === 7 ? [annotation("ANNAAA01", "ATTAAA01"), annotation("ANNAAA02", "ATTAAA01")] : [annotation("ANNAAA02", "ATTAAA01", { annotationText: "Editada" }), annotation("ANNAAA03", "ATTAAA01")];
    const h = pluginHarness(async ({ url }) => {
      const u = new URL(url);
      if (u.pathname.endsWith("/deleted")) return reply({ items: [], collections: [] }, version);
      if (u.pathname.endsWith("/collections") || u.searchParams.has("since")) return reply([], version);
      if (u.searchParams.has("itemType")) return reply(mode === "itemType-filter" ? anns() : [], version);
      if (u.pathname.endsWith("/children")) return reply(mode === "children" ? anns() : [], version);
      const inItems = mode === "unknown" || mode === "none" && version === 8;
      return reply(inItems ? [...base, ...anns()] : base, version);
    });
    await h.plugin.loadLibrary(false);
    if (mode === "unknown") {
      const raw = h.plugin.index!.toRaw(); delete raw.annotationSource;
      h.plugin.index = LibraryIndex.fromRaw(raw);
    }
    version = 8;
    const result = await h.plugin.syncLibrary();
    expect(result.status).toBe("full");
    expect([...result.index!.annotations.keys()].sort()).toEqual(["ANNAAA02", "ANNAAA03"]);
    expect(result.index!.annotations.get("ANNAAA02")?.text).toBe("Editada");
  });
});


describe("hallazgos finales de concurrencia", () => {
  it("el borrado espera los guardados previos y no permite resucitar la copia", async () => {
    const h = pluginHarness(); await h.plugin.loadLibrary(false); await h.plugin.saveCache();
    const gate = deferred<void>(), started = deferred<void>(), write = h.adapter.writeBinary;
    h.adapter.writeBinary = async (p, b) => { started.resolve(); await gate.promise; await write(p, b); };
    const saving = h.plugin.saveCache(); await started.promise;
    let finished = false; const clearing = h.plugin.clearCache().then(r => { finished = true; return r; });
    await new Promise(resolve => setTimeout(resolve, 0));
    const early = finished; gate.resolve(); await saving; expect(await clearing).toBe(true);
    expect(early).toBe(false); expect(h.disk.has(cachePath)).toBe(false);
  });
  it("una carga tardía no reemplaza un snapshot más nuevo del mismo origen", async () => {
    const gate = deferred<HttpResponse>(); let held = true;
    const h = pluginHarness(async ({ url }) => {
      const u = new URL(url);
      if (u.pathname.endsWith("/items") && !u.searchParams.has("itemType") && !u.searchParams.has("limit") && held) { held = false; return gate.promise; }
      if (u.pathname.endsWith("/collections") || u.searchParams.has("itemType")) return reply([], 9);
      return reply(snapshot("ITEMBBB1", 9).entities, 9);
    });
    const loading = h.plugin.loadLibrary(false);
    await h.plugin.syncLibrary(); const index = h.plugin.getIndex();
    gate.resolve(reply(snapshot("ITEMAAA1", 8).entities, 8)); await loading;
    expect(h.plugin.getIndex()).toBe(index); expect(h.plugin.getIndex()?.libraryVersion).toBe(9);
  });
  it("una caché tardía no reemplaza una descarga ya adoptada", async () => {
    const h = pluginHarness();
    h.disk.set(cachePath, Uint8Array.from(await packCache(snapshot("ITEMOLD1", 7), { sourceId: "http://127.0.0.1:23119/api/users/0", libraryPath: "users/0", plugin: "0.9.13", savedAt: 1 })).buffer);
    const gate = deferred<ArrayBuffer>(), started = deferred<void>();
    h.adapter.readBinary = async () => { started.resolve(); return gate.promise; };
    const oldBytes = h.disk.get(cachePath)!; const loading = h.plugin.loadFromCache(); await started.promise;
    await h.plugin.loadLibrary(false); const index = h.plugin.getIndex(); gate.resolve(oldBytes); await loading;
    expect(h.plugin.getIndex()).toBe(index); expect(h.plugin.getIndex()?.items.has("ITEMAAA1")).toBe(true);
  });
  it("descargar durante loadData impide continuar la inicialización", async () => {
    const h = pluginHarness(); const p = new ZoteroLibraryPlugin(h.app, h.plugin.manifest);
    const gate = deferred<unknown>(); p.loadData = () => gate.promise;
    const command = vi.fn(); p.addCommand = command;
    const loading = p.onload(); let error: unknown;
    try { p.onunload(); } catch (e) { error = e; }
    gate.resolve({}); await loading.catch(() => undefined);
    expect(error).toBeUndefined(); expect(command).not.toHaveBeenCalled();
  });
  it.each([0, 7])("recarga completa si la versión actual %s es desconocida o retrocede", async version => {
    let initial = true;
    const h = pluginHarness(async ({ url }) => {
      const u = new URL(url), v = initial ? version === 0 ? 0 : 9 : version;
      if (u.pathname.endsWith("/deleted")) return reply({ items: [], collections: [] }, v);
      if (u.pathname.endsWith("/collections") || u.searchParams.has("since") || u.searchParams.has("itemType")) return reply([], v);
      return reply([item("ITEMAAA1", { title: initial ? "Anterior" : "Restaurada" }), attachment("ATTAAA01", "ITEMAAA1"), annotation("ANNAAA01", "ATTAAA01")], v);
    });
    await h.plugin.loadLibrary(false); initial = false;
    const result = await h.plugin.syncLibrary();
    expect(result.status).toBe("full"); expect(result.index?.items.get("ITEMAAA1")?.title).toBe("Restaurada");
  });
  it("invalidar con la vista cerrada borra las colecciones persistidas", async () => {
    const h = pluginHarness(); h.plugin.settings.viewState = { collections: ["OLDCOLL1"], searchText: "texto" };
    await change(h, "baseUrl", "http://127.0.0.1:23120");
    expect(h.plugin.settings.viewState.collections).toEqual([]); expect(h.plugin.settings.viewState.searchText).toBe("texto");
  });
  it("avisa fuera del panel si una nota ya enviada termina tras invalidar", async () => {
    const h = pluginHarness(), index = (await h.plugin.loadLibrary(false))!;
    const gate = deferred<void>(), started = deferred<void>(), create = h.app.vault.create.bind(h.app.vault);
    h.app.vault.create = async (p, t, o) => { started.resolve(); await gate.promise; return create(p, t, o); };
    const output = h.plugin.runOutput("note", { kind: "meta", template: "", style: "" }, { type: "all" }, derive(index, { ...defaultViewState(), selectedItems: ["ITEMAAA1"] }));
    const rejected = expect(output).rejects.toThrow(/acciones ya iniciadas/); await started.promise;
    const before = noticeState.length; await change(h, "baseUrl", "http://127.0.0.1:23120"); gate.resolve(); await rejected;
    expect(h.notes).toHaveLength(1); expect(noticeState.slice(before).some(m => /acciones ya iniciadas/.test(m))).toBe(true);
  });
  it("cancelar un incremental bloquea la recarga de la conexión anterior", async () => {
    const gate = deferred<HttpResponse>(), started = deferred<void>(); let hold = false, calls = 0;
    const h = pluginHarness(async req => { calls++; const u = new URL(req.url); if (hold && u.searchParams.has("since")) { started.resolve(); return gate.promise; } return u.pathname.endsWith("/collections") || u.searchParams.has("itemType") ? reply([], hold ? 8 : 7) : reply([item("ITEMAAA1"), attachment("ATTAAA01", "ITEMAAA1"), annotation("ANNAAA01", "ATTAAA01")], hold ? 8 : 7); });
    await h.plugin.loadLibrary(false); hold = true; const syncing = h.plugin.syncLibrary(); await started.promise;
    await change(h, "baseUrl", "http://127.0.0.1:23120"); const before = calls; gate.resolve({ status: 500, headers: {}, text: "", json: null }); await syncing;
    expect(calls).toBe(before);
  });
});

it("avisa si una inserción enviada termina después de desmontar el panel", async () => {
  const h = pluginHarness(), index = (await h.plugin.loadLibrary(false))!;
  const file = Object.assign(Object.create(TFile.prototype) as TFile, { path: "Destino.md", extension: "md" });
  h.app.workspace.getActiveFile = () => file;
  const gate = deferred<void>(), started = deferred<void>();
  h.app.vault.append = async () => { started.resolve(); await gate.promise; };
  const output = h.plugin.runOutput("insert", { kind: "meta", template: "", style: "" }, { type: "all" }, derive(index, { ...defaultViewState(), selectedItems: ["ITEMAAA1"] }));
  const rejected = expect(output).rejects.toThrow(/acciones ya iniciadas/); await started.promise;
  const before = noticeState.length; await change(h, "baseUrl", "http://127.0.0.1:23120"); gate.resolve(); await rejected;
  expect(noticeState.slice(before).some(m => /acciones ya iniciadas/.test(m))).toBe(true);
});
