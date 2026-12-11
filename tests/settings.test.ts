import { describe, expect, it } from "vitest";
import { defaultSettings, mergeStoredSettings } from "../src/settings";

describe("ajustes persistidos", () => {
  it("conserva valores válidos y descarta tipos incorrectos y claves desconocidas", () => {
    const merged = mergeStoredSettings({
      baseUrl: "http://127.0.0.1:23119",
      useDiskCache: false,
      lastSyncAt: 123,
      openNewNote: "sí",
      untrustedProperty: "ignored",
    });
    expect(merged).not.toHaveProperty("baseUrl");
    expect(merged.useDiskCache).toBe(false);
    expect(merged.lastSyncAt).toBe(123);
    expect(merged.openNewNote).toBe(defaultSettings().openNewNote);
    expect("untrustedProperty" in merged).toBe(false);
  });

  it("restaura valores predeterminados para datos no-objeto y rutas fuera del vault", () => {
    expect(mergeStoredSettings(null)).toEqual(defaultSettings());
    const merged = mergeStoredSettings({ templatesFolder: "../outside", imagesFolder: "C:\\private" });
    expect(merged.templatesFolder).toBe(defaultSettings().templatesFolder);
    expect(merged.imagesFolder).toBe(defaultSettings().imagesFolder);
  });

  it("rechaza timestamps negativos, infinitos y no numéricos", () => {
    expect(mergeStoredSettings({ lastSyncAt: -1 }).lastSyncAt).toBe(0);
    expect(mergeStoredSettings({ lastSyncAt: Number.POSITIVE_INFINITY }).lastSyncAt).toBe(0);
    expect(mergeStoredSettings({ lastSyncAt: "123" }).lastSyncAt).toBe(0);
  });

  it("valida cada campo del estado persistido y descarta valores anidados malformados", () => {
    const merged = mergeStoredSettings({
      viewState: {
        collections: ["COLLECT1", 42],
        searchMode: "execute",
        combine: "or",
        complexConditions: [
          { field: "author", op: "contains", value: "Marx", negate: false },
          { field: "title", op: "execute", value: "x", negate: false },
          { field: "year", op: "between", value: "1800", value2: 7, negate: false },
        ],
        listSort: { key: "__proto__", dir: "desc" },
        mode: "annotation",
        outputTemplates: { full: "templates/full.md", link: 7, unexpected: "ignored" },
        unexpected: "ignored",
      },
    });

    expect(merged.viewState).toMatchObject({
      combine: "or",
      complexConditions: [{ field: "author", op: "contains", value: "Marx", negate: false }],
      mode: "annotation",
      outputTemplates: { full: "templates/full.md", meta: "", annotations: "", bibliography: "", link: "" },
    });
    expect(merged.viewState).not.toHaveProperty("collections");
    expect(merged.viewState).not.toHaveProperty("searchMode");
    expect(merged.viewState).not.toHaveProperty("listSort");
    expect(merged.viewState).not.toHaveProperty("unexpected");
  });
});


it("migra las plantillas individuales a listas por función y retira los ajustes antiguos", () => {
  const settings = mergeStoredSettings({ defaultItemRender: "render/item.md", defaultAnnotationRender: "render/ann.njk", defaultPrintMeta: "print/meta.txt", defaultRowFormat: "builtin:title" });
  expect(settings.templateLists).toMatchObject({ item: ["render/item.md"], annotation: ["render/ann.njk"], meta: ["print/meta.txt"], full: [] });
  expect(settings).not.toHaveProperty("defaultItemRender"); expect(settings).not.toHaveProperty("defaultRowFormat");
  expect(settings.viewState.rowFormat).toBe("builtin:title");
});
it("normaliza las listas, quita duplicados y respeta una lista explícita vacía", () => {
  const settings = mergeStoredSettings({ defaultItemRender: "vieja.md", templateLists: { item: [], annotation: [" a.md ", "a.md", "sub\\b.njk", "../fuera.md", "/absoluta.md", 7, "", "imagen.png"] } });
  expect(settings.templateLists.item).toEqual([]);
  expect(settings.templateLists.annotation).toEqual(["a.md", "sub/b.njk"]);
});
it("descarta formatos personalizados de fila y conserva solo formatos incluidos válidos", () => {
  expect(mergeStoredSettings({ defaultRowFormat: "filas/mia.md", viewState: { rowFormat: "filas/mia.md" } }).viewState.rowFormat).toBe("");
  expect(mergeStoredSettings({ viewState: { rowFormat: "builtin:title-year" } }).viewState.rowFormat).toBe("builtin:title-year");
  expect(mergeStoredSettings({ viewState: { rowFormat: "builtin:inventado" } }).viewState.rowFormat).toBe("");
});
it("cada función empieza con su propia lista vacía", () => {
  const settings = defaultSettings();
  expect(Object.keys(settings.templateLists)).toHaveLength(7);
  settings.templateLists.item.push("item.md");
  expect(settings.templateLists.annotation).toEqual([]); expect(defaultSettings().templateLists.item).toEqual([]);
});


it("conserva los espacios iniciales de las rutas elegidas para no seleccionar otro archivo", () => {
  expect(mergeStoredSettings({ templateLists: { item: [" Ficha.md", "Ficha.md"] } }).templateLists.item).toEqual([" Ficha.md", "Ficha.md"]);
});
