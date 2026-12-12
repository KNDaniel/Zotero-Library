// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
import { pluginHarness } from "./pluginHarness";
import { installObsidianDom } from "./obsidianDom";
import { noticeState } from "./obsidianStub";
import { ZoteroLibrarySettingTab } from "../src/settings/SettingTab";
import { ZoteroLibraryView } from "../src/ui/ZoteroLibraryView";
import { resolveTemplate, type OutputKind } from "../src/output/build";
import { fieldLabel, resolveFieldName } from "../src/filter/fields";

const hostLanguage = vi.hoisted(() => ({ current: "es" }));
vi.mock("obsidian", async () => ({
  ...await (await import("./obsidianStub")).mockObsidian(),
  getLanguage: () => hostLanguage.current,
}));

let dom: JSDOM;
beforeAll(() => {
  dom = new JSDOM("<!doctype html><body></body>");
  for (const key of ["window", "document", "Node", "Element", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "Event", "MouseEvent", "KeyboardEvent"]) {
    Object.defineProperty(globalThis, key, { configurable: true, value: Reflect.get(dom.window, key) });
  }
  installObsidianDom(window as unknown as Window & typeof globalThis);
});
afterAll(() => dom.window.close());

async function start(language: string) {
  hostLanguage.current = language;
  const h = pluginHarness();
  const registerCommand = vi.fn<(command: { id: string; name: string }) => void>();
  Object.assign(h.plugin, {
    installWatchdog: vi.fn(),
    watchTemplateFiles: vi.fn(),
    addSettingTab: vi.fn(),
    registerView: vi.fn(),
    addRibbonIcon: vi.fn(),
    addCommand: registerCommand,
    loadData: async () => ({
      templatesFolder: "Mis plantillas",
      newNoteFolder: "Lecturas",
      viewState: { searchText: "@autor: Marx" },
    }),
  });
  await h.plugin.onload();
  return { ...h, commands: new Map(registerCommand.mock.calls.map(([c]) => [c.id, c.name])) };
}

describe("idioma de Zotero Library", () => {
  it("usa el idioma de Obsidian y conserva los identificadores y datos guardados", async () => {
    const english = await start("en-US");
    const spanish = await start("es");
    expect(english.commands.get("open-view")).toBe("Open library");
    expect(spanish.commands.get("open-view")).toBe("Abrir biblioteca");
    expect([...english.commands.keys()]).toEqual([...spanish.commands.keys()]);
    expect(english.plugin.settings.templatesFolder).toBe("Mis plantillas");
    expect(english.plugin.settings.newNoteFolder).toBe("Lecturas");
    expect(english.plugin.settings.viewState.searchText).toBe("@autor: Marx");
  });

  it("traduce las plantillas incluidas, conservando el contenido de las personalizadas", async () => {
    const defaults: Record<OutputKind, string> = { full: "", meta: "", annotations: "", bibliography: "", link: "" };
    const custom = "Etiquetas: {{ allTags }}";
    const templates = new Map([["Plantilla propia.md", custom]]);
    await start("en");
    expect(resolveTemplate("meta", "", defaults, templates).source).toContain("Tags: {{ allTags }}");
    expect(resolveTemplate("meta", "Plantilla propia.md", defaults, templates).source).toBe(custom);
    expect(fieldLabel("title")).toBe("Title");
    expect(resolveFieldName("título")).toBe("title");
    await start("es-ES");
    expect(resolveTemplate("meta", "", defaults, templates).source).toContain("Etiquetas: {{ allTags }}");
    expect(fieldLabel("title")).toBe("Título");
  });

  it("localiza los paneles, los ajustes y el aviso de biblioteca inválida", async () => {
    const { app, plugin } = await start("en-US");
    const view = new ZoteroLibraryView({ app } as never, plugin);
    document.body.append(view.contentEl);
    try {
      await view.onOpen();
      await view.ready;
      expect(view.health()).toBe("ready");
      expect([...view.contentEl.querySelectorAll(".zl-panel-tab")].map(node => node.textContent)).toEqual(["Items", "Tags", "Results"]);
      expect(view.contentEl.textContent).toContain("Sync with Zotero");

      const settings = new ZoteroLibrarySettingTab(app, plugin).getSettingDefinitions();
      expect(settings).toEqual(expect.arrayContaining([
        expect.objectContaining({ heading: "Zotero connection" }),
        expect.objectContaining({ heading: "Templates" }),
      ]));

      plugin.settings.libraryPath = "groups/";
      const before = noticeState.length;
      await plugin.openSearchPreview();
      expect(noticeState.slice(before)).toEqual([expect.stringContaining("groups/<numeric ID>")]);
    } finally {
      await view.onClose();
      view.contentEl.remove();
    }
  });
});
