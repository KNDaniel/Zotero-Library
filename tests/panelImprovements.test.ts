import { describe, expect, it } from "vitest";
import { fieldLabel, resolveFieldName } from "../src/filter/fields";
import { attachmentFilePath } from "../src/template/context";
import { defaultViewState, persistableState, restoreState } from "../src/ui/state";
import { LibraryIndex } from "../src/index/LibraryIndex";
import { attachment, item } from "./fixtures";
import { attachmentChoices, buildItemMenu } from "../src/services/itemActions";

describe("mejoras de los paneles", () => {
  it("traduce campos sin cambiar la consulta canónica", () => {
    for (const field of ["title", "publicationTitle", "accessDate", "numPages", "issue", "blogTitle", "callNumber", "caseName", "citationKey", "code", "codeNumber", "committee", "court", "originalDate", "originalPlace", "originalPublisher"]) {
      expect(fieldLabel(field)).not.toBe(field);
    }
    expect(fieldLabel("campoDesconocido")).toBe("CampoDesconocido");
    expect(fieldLabel("blogTitle")).toBe("Título del blog");
    expect(fieldLabel("callNumber")).toBe("Signatura");
    expect(fieldLabel("citationKey")).toBe("Clave de cita");
    expect(fieldLabel("originalDate")).toBe("Fecha original");
    expect(fieldLabel("originalPlace")).toBe("Lugar original");
    expect(fieldLabel("originalPublisher")).toBe("Editorial original");
    expect(fieldLabel("year")).toBe("Año");
  });
  it("recuerda las plantillas de visualización independientemente de las de salida", () => {
    const state = defaultViewState();
    state.renderItemTemplate = "item.njk";
    state.renderAnnotationTemplate = "annotation.njk";
    const restored = restoreState(persistableState(state));
    expect(restored.renderItemTemplate).toBe("item.njk");
    expect(restored.renderAnnotationTemplate).toBe("annotation.njk");
    expect(restored.outputTemplates.full).toBe("");
  });
  it("decodifica URI de archivos enlazados y rechaza rutas relativas sin base", () => {
    const index = LibraryIndex.fromRaw({ entities: [attachment("ATT00001", "ITEM0001", { linkMode: "linked_file", path: "file:///C:/Books/My%20Book.pdf" }), attachment("ATT00002", "ITEM0001", { linkMode: "linked_file", path: "attachments:book.pdf" })], collections: [], libraryVersion: 1, total: 0, truncated: false });
    expect(attachmentFilePath(index.attachments.get("ATT00001")!, "C:/Zotero")).toMatch(/C:.*Books.*My Book.pdf/);
    expect(attachmentFilePath(index.attachments.get("ATT00002")!, "C:/Zotero")).toBeNull();
  });
});

// Caracterización de una limitación declarada; no implementa resolución por carpeta base.
it("Encontrar local no ofrece ejecutar attachments: relativo aunque exista una carpeta de datos", () => {
  const index = LibraryIndex.fromRaw({ entities: [item("ITEM0001"), attachment("ATT00002", "ITEM0001", { linkMode: "linked_file", path: "attachments:book.pdf" })], collections: [], libraryVersion: 1, total: 0, truncated: false });
  const choices = attachmentChoices(index, index.items.get("ITEM0001")!, "C:/ZoteroSynthetic");
  const menu = buildItemMenu(choices, "ITEM0001", { openUrl() {}, openPath() { throw new Error("No debe abrir una ruta relativa"); }, showInFolder() { throw new Error("No debe revelar una ruta relativa"); } }, "win32");
  expect(choices[0]?.path).toBeNull();
  expect(menu.find(entry => entry.title === "Encontrar local")).toEqual({ title: "Encontrar local", disabled: true });
});
