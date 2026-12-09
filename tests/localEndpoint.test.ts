// @vitest-environment node
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
vi.mock("obsidian", async () => (await import("./obsidianStub")).mockObsidian());
import ZoteroLibraryPlugin from "../src/main";
import { LocalApiSource } from "../src/source/LocalApiSource";
import { sourceIdentity } from "../src/source/identity";
import { diagnoseConnection } from "../src/source/diagnose";
import { defaultSettings, mergeStoredSettings } from "../src/settings";
import { ZoteroLibrarySettingTab } from "../src/settings/SettingTab";
import { pluginHarness, reply } from "./pluginHarness";
import { installObsidianDom } from "./obsidianDom";
import type { HttpClient } from "../src/source/http";
let dom: JSDOM;
beforeAll(() => { dom = new JSDOM("<!doctype html><body></body>"); for (const key of ["window", "document", "Node", "Element", "HTMLElement"]) Object.defineProperty(globalThis, key, { configurable: true, value: Reflect.get(dom.window, key) }); installObsidianDom(window as unknown as Window & typeof globalThis); });
afterAll(() => dom.window.close());
const official = "http://localhost:23119/api/";
describe("punto único oficial de Zotero", () => {
  it("construye la fuente sin pedir una URL", async () => {
    const calls: string[] = [], http: HttpClient = async req => { calls.push(req.url); return reply([]); };
    const s = new LocalApiSource({ libraryPath: "users/0", http }); await s.ping();
    expect(s.apiRoot + "/").toBe(official); expect(calls).toEqual([official + "users/0/items?limit=1"]);
  });
  it("opciones antiguas no pueden desviar peticiones a otro servidor", async () => {
    const calls: string[] = [], http: HttpClient = async req => { calls.push(req.url); return reply([]); };
    const legacy = { baseUrl: "https://example.test", allowRemoteHost: true, libraryPath: "groups/42", http };
    const s = new LocalApiSource(legacy); await s.ping();
    expect(calls).toEqual([official + "groups/42/items?limit=1"]);
  });
  it.each(["http://localhost:23119/api/", "http://127.0.0.1:23119", "https://example.test", "URL inválida"])("descarta ajustes de conexión antiguos: %s", baseUrl => {
    const saved = mergeStoredSettings({ baseUrl, allowRemoteHost: true, libraryPath: "groups/42", templatesFolder: "Plantillas" });
    expect(saved).not.toHaveProperty("baseUrl"); expect(saved).not.toHaveProperty("allowRemoteHost");
    expect(saved.libraryPath).toBe("groups/42"); expect(saved.templatesFolder).toBe("Plantillas");
  });
  it("no atribuye fecha o colecciones de un servidor antiguo al Zotero local", () => {
    const saved = mergeStoredSettings({ baseUrl: "https://example.test", lastSyncAt: 123, viewState: { collections: ["OLDCOLL1"], searchText: "consulta" } });
    expect(saved.lastSyncAt).toBe(0); expect(saved.viewState.collections).toEqual([]); expect(saved.viewState.searchText).toBe("consulta");
  });
  it("la fábrica real e identidad ignoran propiedades de conexión heredadas", () => {
    const h = pluginHarness(); Object.assign(h.plugin.settings, { baseUrl: "https://example.test", allowRemoteHost: true });
    const s = ZoteroLibraryPlugin.prototype.createSource.call(h.plugin);
    expect(s.apiRoot + "/").toBe(official); expect(sourceIdentity(h.plugin.settings)).toBe(official + "users/0");
  });
  it("no ofrece ni acepta controles de URL o permiso remoto", async () => {
    const h = pluginHarness(), tab = new ZoteroLibrarySettingTab(h.app, h.plugin);
    const definitions = JSON.stringify(tab.getSettingDefinitions());
    expect(definitions).toContain(official); expect(definitions).not.toContain('"key":"baseUrl"'); expect(definitions).not.toContain('"key":"allowRemoteHost"');
    await tab.setControlValue("baseUrl", "https://example.test"); await tab.setControlValue("allowRemoteHost", true);
    expect(h.plugin.settings).not.toHaveProperty("baseUrl"); expect(h.plugin.settings).not.toHaveProperty("allowRemoteHost");
  });
  it("el diagnóstico solo prueba la raíz oficial y la biblioteca elegida", async () => {
    const urls: string[] = [], http: HttpClient = async req => { urls.push(req.url); return reply([]); };
    const result = await diagnoseConnection([{ name: "prueba", http }], "users/0");
    expect(urls).toEqual([official, official + "users/0/items?limit=1"]); expect(result.workingBaseUrl).toBe(official);
    expect(result.verdict).not.toMatch(/Cambia la URL/);
  });
});
