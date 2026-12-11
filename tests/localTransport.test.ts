// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import type { App, PluginManifest } from "obsidian";
const transport = vi.hoisted(() => ({
  obsidian: vi.fn(async () => ({ status: 200, headers: {}, arrayBuffer: new ArrayBuffer(0), text: "[]", json: [] })),
  node: vi.fn(async (_request: { url: string; headers?: Record<string, string> }) => ({ status: 302, headers: { location: "https://example.test/other" }, text: "", json: null })),
  report: vi.fn(),
}));
vi.mock("obsidian", async () => ({ ...(await (await import("./obsidianStub")).mockObsidian()), requestUrl: transport.obsidian }));
vi.mock("../src/nodeHttp", () => ({ nodeHttp: transport.node }));
vi.mock("../src/ReportModal", () => ({ ReportModal: class { open() { transport.report(); } } }));
import ZoteroLibraryPlugin from "../src/main";
import { defaultSettings } from "../src/settings";
beforeEach(() => { transport.obsidian.mockClear(); transport.node.mockClear(); transport.report.mockClear(); });
const plugin = () => {
  const p = new ZoteroLibraryPlugin({} as App, { id: "zotero-library", version: "0.9.13" } as PluginManifest);
  p.settings = { ...defaultSettings(), zoteroDataDir: "C:/ZoteroSynthetic", useDiskCache: false };
  return p;
};
it("la fábrica rechaza un 302 mediante Node y no usa requestUrl que puede seguirlo", async () => {
  await expect(plugin().createSource().ping()).rejects.toThrow(/302/);
  expect(transport.node).toHaveBeenCalledOnce(); expect(transport.obsidian).not.toHaveBeenCalled();
  expect(transport.node.mock.calls[0][0].url).toBe("http://localhost:23119/api/users/0/items?limit=1");
});
it("el diagnóstico también usa únicamente Node sin saltar de destino", async () => {
  await plugin().diagnose();
  expect(transport.node).toHaveBeenCalledTimes(2); expect(transport.obsidian).not.toHaveBeenCalled(); expect(transport.report).toHaveBeenCalledOnce();
});
it("la fábrica mantiene la cancelación antes de enviar una petición", async () => {
  const p = plugin(), source = p.createSource(); p.invalidateLibrary();
  await expect(source.ping()).rejects.toThrow(/conexión cambió/); expect(transport.node).not.toHaveBeenCalled(); expect(transport.obsidian).not.toHaveBeenCalled();
});
