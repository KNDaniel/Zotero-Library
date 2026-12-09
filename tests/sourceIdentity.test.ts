import { describe, expect, it } from "vitest";
import { sourceIdentity } from "../src/source/identity";

const settings = { baseUrl: "http://localhost:23119/", libraryPath: "/users/0/", allowRemoteHost: false };
describe("identidad de la biblioteca", () => {
  it("normaliza origen y biblioteca sin atribuir equivalencias a hosts distintos", () => {
    expect(sourceIdentity(settings)).toBe("http://localhost:23119/api/users/0");
    expect(sourceIdentity({ ...settings, baseUrl: "http://localhost:80" })).toBe("http://localhost/api/users/0");
    expect(sourceIdentity({ ...settings, baseUrl: "http://127.0.0.1:23119" })).toBe("http://127.0.0.1:23119/api/users/0");
    expect(sourceIdentity({ ...settings, libraryPath: "groups/42" })).toBe("http://localhost:23119/api/groups/42");
  });
  it("valida la política remota antes de producir una identidad", () => {
    expect(() => sourceIdentity({ ...settings, baseUrl: "https://example.test" })).toThrow(/remoto/);
    expect(() => sourceIdentity({ ...settings, baseUrl: "http://example.test", allowRemoteHost: true })).toThrow(/HTTPS/);
    expect(sourceIdentity({ ...settings, baseUrl: "https://example.test:443", allowRemoteHost: true })).toBe("https://example.test/api/users/0");
    expect(() => sourceIdentity({ ...settings, libraryPath: "../users/0" })).toThrow(/biblioteca/);
  });
});
