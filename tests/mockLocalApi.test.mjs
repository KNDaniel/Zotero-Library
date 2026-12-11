import { once } from "node:events";
import { createServer } from "node:http";
import { expect, it } from "vitest";
import { handleRequest } from "../scripts/mock-local-api.mjs";
import { nodeHttp } from "../src/nodeHttp";
import { diagnoseConnection } from "../src/source/diagnose";
import { LocalApiSource } from "../src/source/LocalApiSource";

it("diagnostica la raíz del fixture y lee los recursos de users/0", async () => {
  const server = createServer(handleRequest);
  await once(server.listen(0, "127.0.0.1"), "listening");
  try {
    const http = ({ url, headers }) => {
      const local = new URL(url);
      local.hostname = "127.0.0.1";
      local.port = String(server.address().port);
      return nodeHttp({ url: local.href, headers });
    };
    const diagnosis = await diagnoseConnection([{ name: "Fixture", http }], "users/0");
    expect(diagnosis.probes.map(({ url, status }) => [url, status])).toEqual([
      ["http://localhost:23119/api/", 200],
      ["http://localhost:23119/api/users/0/items?limit=1", 200],
    ]);
    const source = new LocalApiSource({ libraryPath: "users/0", http });
    expect((await source.getOk("/items")).json).toContainEqual(expect.objectContaining({ key: "ITEM0001" }));
    expect((await source.getOk("/collections")).json).toContainEqual(expect.objectContaining({ key: "COLTEST1" }));
  } finally {
    await server[Symbol.asyncDispose]();
  }
});
