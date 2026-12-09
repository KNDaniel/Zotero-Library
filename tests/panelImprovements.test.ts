import { describe, expect, it } from "vitest";
import { fieldLabel, resolveFieldName } from "../src/filter/fields";
import { attachmentFilePath } from "../src/template/context";
import { defaultViewState, persistableState, restoreState } from "../src/ui/state";
import { LibraryIndex } from "../src/index/LibraryIndex";
import { attachment } from "./fixtures";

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
