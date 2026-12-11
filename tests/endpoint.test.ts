import { describe, expect, it } from "vitest";
import { validateLibraryPath, ZOTERO_LOCAL_API_URL } from "../src/source/endpoint";
describe("destino oficial de Zotero", () => {
  it("expone exclusivamente el punto de conexión local documentado", () => {
    expect(ZOTERO_LOCAL_API_URL).toBe("http://localhost:23119/api/");
    expect(new URL(ZOTERO_LOCAL_API_URL).origin).toBe("http://localhost:23119");
  });
  it("valida recursos de usuario o grupo dentro de la misma API", () => {
    expect(validateLibraryPath("/users/0/")).toBe("users/0");
    expect(validateLibraryPath("groups/12345")).toBe("groups/12345");
    for (const path of ["../users/0", "users/0/items", "groups/x", "https://example.org"]) expect(() => validateLibraryPath(path)).toThrow();
  });
});
