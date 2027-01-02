import { docType } from "@agentpages/doc";
import { open, type SeededType } from "@agentpages/cli";
import { expect, test } from "vitest";
import { called, DOWN, get, ORIGIN, published, type Server, started } from "./support/app.ts";
import { declaring, op, PAGE, world } from "./support/store.ts";

test.each(["localhost:4747", "localhost", `${ORIGIN}/`, `${ORIGIN}/path`, "http://LOCALHOST:4747", "http://localhost:80", "http://127.0.0.1:4747", "http://[::1]:4747", "", "http://pages.example", "http://pages.example:8080", "http://notlocalhost:4747", "http://localhost.evil.test", "ftp://localhost", "http://https:8080", "https://pages.example:443", "https://pages.example/", "https://1.2.3.4"])(
  "[CMD-3] the origin '%s' is refused",
  async (origin) => {
    const { options } = await started();

    await expect(open({ ...options, origin })).rejects.toThrow(`origin must be https:// and a host name, with nothing after it but a port, such as https://pages.example, not '${origin}'. Only localhost may be http://.`);
  },
);

test.each(["https://pages.example", "https://pages.example:8443", "http://localhost", "http://pages.localhost:4747"])("[CMD-15] the origin '%s' is one a server can have", async (origin) => {
  const { app } = await started({ origin });
  const response = await get(app, [`${origin}/signin`]);

  expect(response.status).toBe(200);
  expect(response.headers.get("content-security-policy")).toContain(`frame-src ${origin.replace("://", "://*.")};`);
});

const DECK: SeededType = {
  typeId: "deck",
  title: "Deck",
  description: "Slides",
  guides: { filling: "Fill it." },
  collections: { slides: { schema: { type: "object" } } },
  exports: { pptx: { title: "PowerPoint", mimeType: "application/pptx", extension: ".pptx" } },
  content: { html: "<p>deck", csp: { connectDomains: [] } },
};

const NOTE: SeededType = { ...DECK, typeId: "note" };

const versions = (server: Server): Promise<unknown> => called(server, ["types_list", {}]);

test("[TYPES-5] the types of the server are there for every agent, and owned by none", async () => {
  const server = await started({ types: [DECK, NOTE], user: { subject: "system", name: "S", token: "t".repeat(32) } });

  await expect(called(server, ["types_get", { typeId: "deck" }])).resolves.toMatchObject({ ...DECK, version: 1 });
  await expect(versions(server)).resolves.toMatchObject({ types: [{ typeId: "deck" }, { typeId: "note" }] });
  await expect(called(server, ["types_publish", { ...declaring("deck", 3), baseVersion: 1 }])).resolves.toMatchObject({ error: "Forbidden" });
});

test("[REL-24] the types of the server are published by an agent called system", async () => {
  const { options, logs } = await started({ types: [DECK] });
  const system = { kind: "agent", subject: "system" } as const;
  const answer = await world({ ports: { storage: options.storage } }).call({ tool: "types_publish", input: { ...declaring("deck", 3), baseVersion: 1, collections: {} }, principal: system });

  expect(logs).toMatchObject([
    { method: "types_get", actor: { kind: "agent" } },
    { method: "types_publish", actor: { kind: "agent" } },
  ]);
  expect(answer).toMatchObject({ kind: "result", result: { version: 2 } });
});

test("[TYPES-4] a type that did not change is not published again", async () => {
  const { options } = await started({ types: [DECK] });
  const server = await started({ storage: options.storage, types: [structuredClone(DECK)] });

  await expect(versions(server)).resolves.toMatchObject({ types: [{ typeId: "deck", version: 1 }] });
});

test.each([
  ["title", { title: "Slides" }],
  ["guides", { guides: { filling: "Fill it well." } }],
  ["collections", { collections: { slides: { schema: { type: "object", minProperties: 1 } } } }],
  ["content", { content: { html: "<p>new" } }],
] satisfies [string, Partial<SeededType>][])("[TYPES-10] a type whose %s changed gets a new version", async (_, changed) => {
  const { options } = await started({ types: [DECK] });
  const server = await started({ storage: options.storage, types: [{ ...DECK, ...changed }] });
  const again = await started({ storage: options.storage, types: [{ ...DECK, ...changed }] });

  await expect(called(server, ["types_get", { typeId: "deck" }])).resolves.toMatchObject({ ...DECK, ...changed, version: 2 });
  await expect(versions(again)).resolves.toMatchObject({ types: [{ version: 2 }] });
});

test("[REL-2] two servers that start together publish a type once", async () => {
  const { options } = await started();
  const both = await Promise.all([started({ storage: options.storage, types: [DECK] }), started({ storage: options.storage, types: [DECK] })]);

  await expect(Promise.all(both.map(versions))).resolves.toMatchObject([{ types: [{ version: 1 }] }, { types: [{ version: 1 }] }]);
});

test("[CMD-3] a server whose type belongs to someone else does not start", async () => {
  const server = await started();
  await called(server, ["types_publish", declaring("deck", 1)]);

  await expect(started({ storage: server.options.storage, types: [DECK] })).rejects.toThrow("The type deck cannot be published: Forbidden");
});

test.each(["https://cdn.pages.example", "https://pages.example", "https://scripts.test/npm", "scripts.test", '"><script>'])("[CMD-3] [CMD-11] a server does not start with a type that loads from %s, which its policy would drop, and says why", async (scriptsOrigin) => {
  const starting = started({ origin: "https://pages.example", types: [docType("", { scriptsOrigin })] });

  await expect(starting).rejects.toThrow(`The type doc cannot load from ${scriptsOrigin}: name a scheme, a host and a port with no path, outside the domain of https://pages.example.`);
});

test("[CMD-3] a server whose Store does not answer does not start", async () => {
  await expect(started({ storage: DOWN, types: [DECK] })).rejects.toThrow("The type deck cannot be read: Unavailable");
});

test("[REL-4] a sweep clears what is past its retention, a thousand at a time", async () => {
  const server = await started();
  await published(server);
  const none = await server.app.sweep();
  server.clock.time += 864_000_000;
  const some = await server.app.sweep();

  expect([none, some]).toStrictEqual([0, 1]);
  await expect(called(server, ["pages_delete", { opId: op(9), pageId: PAGE }])).resolves.toStrictEqual({});
});
