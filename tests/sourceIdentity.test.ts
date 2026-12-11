import { describe, expect, it } from "vitest";
import { sourceIdentity } from "../src/source/identity";
describe("identidad de la biblioteca local", () => {
  it("normaliza el recurso bajo la URL oficial fija", () => {
    expect(sourceIdentity({ libraryPath: "/users/0/" })).toBe("http://localhost:23119/api/users/0");
    expect(sourceIdentity({ libraryPath: "groups/42" })).toBe("http://localhost:23119/api/groups/42");
  });
  it("rechaza recursos que escaparían de una biblioteca de Zotero", () => {
    expect(() => sourceIdentity({ libraryPath: "../users/0" })).toThrow(/biblioteca/);
  });
});
