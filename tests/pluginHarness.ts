import type { App, PluginManifest } from "obsidian";
import { TFolder, TFile } from "obsidian";
import ZoteroLibraryPlugin from "../src/main";
import { defaultSettings } from "../src/settings";
import { LibraryOperationInvalidatedError } from "../src/source/identity";
import { LocalApiSource } from "../src/source/LocalApiSource";
import type { HttpClient, HttpResponse } from "../src/source/http";
import type { RawLibrary } from "../src/source/ZoteroSource";
import { item } from "./fixtures";

export { modalState } from "./obsidianStub";

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
export const reply = (json: unknown, version = 7, total = Array.isArray(json) ? json.length : 0): HttpResponse => ({
  status: 200, headers: { "total-results": String(total), "last-modified-version": String(version) }, text: JSON.stringify(json), json,
});
export const snapshot = (key = "ITEMAAA1", version = 7): RawLibrary => ({ entities: [item(key, { title: key })], collections: [], total: 1, truncated: false, libraryVersion: version, annotationSource: "items" });
export const libraryHttp: HttpClient = async ({ url }) => {
  const u = new URL(url);
  if (u.pathname.endsWith("/deleted")) return reply({ items: [], collections: [] });
  if (u.pathname.endsWith("/collections") || u.searchParams.has("itemType")) return reply([]);
  return reply(snapshot(u.pathname.includes("/groups/42/") ? "ITEMBBB1" : "ITEMAAA1").entities);
};

export function pluginHarness(http: HttpClient = libraryHttp) {
  const disk = new Map<string, ArrayBuffer>();
  const writes: string[] = [];
  const notes: Array<{ path: string; text: string }> = [];
  const root = Object.assign(Object.create(TFolder.prototype) as TFolder, { path: "", children: [] });
  const adapter = {
    exists: async (path: string) => disk.has(path),
    readBinary: async (path: string) => disk.get(path)!,
    writeBinary: async (path: string, bytes: ArrayBuffer) => { writes.push(path); disk.set(path, bytes.slice(0)); },
    remove: async (path: string) => { disk.delete(path); },
  };
  const app = { vault: { adapter, configDir: ".obsidian", getRoot: () => root, getAbstractFileByPath: () => null, createFolder: async () => {}, create: async (path: string, text: string) => { notes.push({ path, text }); return Object.assign(Object.create(TFile.prototype) as TFile, { path, extension: "md" }); } },
    workspace: { getLeavesOfType: () => [], getActiveFile: () => null, getLastOpenFiles: () => [], getLeaf: () => ({ openFile: async () => {} }) } } as unknown as App;
  const plugin = new ZoteroLibraryPlugin(app, { id: "zotero-library", version: "0.9.12", dir: ".obsidian/plugins/zotero-library" } as PluginManifest);
  plugin.settings = { ...defaultSettings(), zoteroDataDir: "C:/ZoteroSynthetic", useDiskCache: true, templatesFolder: "" };
  plugin.createSource = () => { const token = plugin.captureLibraryOperation(); return new LocalApiSource({ ...plugin.settings, http, assertCurrent: () => { if (!plugin.isCurrentLibraryOperation(token)) throw new LibraryOperationInvalidatedError(); } }); };
  return { plugin, app, adapter, disk, writes, notes };
}
