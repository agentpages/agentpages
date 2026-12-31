import type { Mounted } from "@agentpages/host";
import { ERRORS, type Inspection, type JsonRpcMessage, METHOD_NOT_FOUND, type Printout } from "@agentpages/protocol";
import { expect, test } from "vitest";
import type { Scripted } from "./support/bridge.ts";
import { connected } from "./support/client.ts";
import { idOf, initialize, settle, subject, TIMEOUT_MS } from "./support/host.ts";

/** What a host asks a view once it is initialized, after its ping. */
const firstAsked = async (view: Scripted): Promise<JsonRpcMessage> => {
  await initialize(view);
  return view.next();
};

const INSPECT = "agentpages/view/inspect";

const INSPECTION: Inspection = { seq: 3, parts: ["s1"], reports: [{ part: "s1", findings: [], truncated: false }] };

test("[VIEW-13] a view answers inspect with what its page says of the parts", async () => {
  const asked: unknown[] = [];
  const { host } = await connected(undefined, {
    inspect: (params) => {
      asked.push(params);
      return Promise.resolve(INSPECTION);
    },
  });

  expect(await host.ask(INSPECT, { parts: ["s1", "s2"] })).toMatchObject({ result: INSPECTION });
  expect(asked).toStrictEqual([{ parts: ["s1", "s2"] }]);
});

test("[VIEW-13] [VIEW-8] a view refuses parts that are none, under the id of the request, and one that has no parts knows no such method", async () => {
  const [able, unable] = [await connected(undefined, { inspect: () => Promise.resolve(INSPECTION) }), await connected()];
  const refused = await able.host.ask(INSPECT, { parts: Array.from({ length: 101 }, () => "s1") });

  expect(refused).toMatchObject({ error: { code: ERRORS.InvalidParams.code, message: "parts must be a list of at most 100 ids.", data: { requestId: refused.id } } });
  expect(await unable.host.ask(INSPECT, { parts: [] })).toMatchObject({ error: { code: METHOD_NOT_FOUND } });
});

test("[VIEW-13] a host asks a view once it is initialized, and takes what it says when that is an inspection", async () => {
  const { mounted, view } = subject();
  const inspecting = mounted.inspect(["s1"]);
  const asked = await firstAsked(view);
  await view.send({ jsonrpc: "2.0", id: idOf(asked), result: INSPECTION });

  expect(asked).toStrictEqual({ jsonrpc: "2.0", id: idOf(asked), method: INSPECT, params: { parts: ["s1"] } });
  expect(await inspecting).toStrictEqual(INSPECTION);
});

test.each([
  ["something else", { result: { parts: "s1" } }],
  ["an error", { error: { code: METHOD_NOT_FOUND, message: "Method not found." } }],
])("[VIEW-13] [VIEW-14] a host has nothing from a view that answers %s", async (_, answer) => {
  const { mounted, view } = subject();
  const inspecting = mounted.inspect(["s1"]);
  await view.send({ jsonrpc: "2.0", id: idOf(await firstAsked(view)), ...answer });

  expect(await inspecting).toBeUndefined();
});

test("[VIEW-13] a host has nothing from a view that does not answer within requestTimeoutMs", async () => {
  const { mounted, view, timers } = subject();
  const inspecting = mounted.inspect(["s1"]);
  await initialize(view);
  await settle();
  timers.advance(TIMEOUT_MS);

  expect(await inspecting).toBeUndefined();
});

const PRINT = "agentpages/view/print";

const PRINTOUT: Printout = { seq: 3, parts: ["s1"], sheets: ["s1"], sheet: { width: 1920, height: 1080 }, losses: [] };

test("[VIEW-20] a view answers print with how it laid its page out", async () => {
  const asked: unknown[] = [];
  const { host } = await connected(undefined, {
    print: (params) => {
      asked.push(params);
      return Promise.resolve(PRINTOUT);
    },
  });

  expect(await host.ask(PRINT, { as: "pdf", notes: true })).toMatchObject({ result: PRINTOUT });
  expect(asked).toStrictEqual([{ as: "pdf", notes: true }]);
});

test("[VIEW-20] a view refuses what is no file it can make, and one that lays out nothing knows no such method", async () => {
  const [able, unable] = [await connected(undefined, { print: () => Promise.resolve(PRINTOUT) }), await connected()];

  expect(await able.host.ask(PRINT, { as: "pptx" })).toMatchObject({ error: { code: ERRORS.InvalidParams.code, message: "as must be pdf or png, part an id, and notes, for a pdf only, true." } });
  expect(await unable.host.ask(PRINT, { as: "pdf" })).toMatchObject({ error: { code: METHOD_NOT_FOUND } });
});

test("[VIEW-20] a host asks a view to lay its page out once it is initialized", async () => {
  const { mounted, view } = subject();
  const printing = mounted.print({ as: "png", part: "s1" });
  const asked = await firstAsked(view);
  await view.send({ jsonrpc: "2.0", id: idOf(asked), result: PRINTOUT });

  expect(asked).toStrictEqual({ jsonrpc: "2.0", id: idOf(asked), method: PRINT, params: { as: "png", part: "s1" } });
  expect(await printing).toStrictEqual(PRINTOUT);
});

test.each([
  { method: "print", ask: (mounted: Mounted) => mounted.print({ as: "pdf" }) },
  { method: "export", ask: (mounted: Mounted) => mounted.export({ format: "pptx" }) },
])("[VIEW-20] [VIEW-5] a host distinguishes a missing $method method from a failed request", async ({ ask }) => {
  const { mounted, view } = subject();
  const missing = ask(mounted);
  await view.send({ jsonrpc: "2.0", id: idOf(await firstAsked(view)), error: { code: METHOD_NOT_FOUND, message: "Method not found." } });
  expect(await missing).toBeUndefined();

  const broken = ask(mounted);
  await view.send({ jsonrpc: "2.0", id: idOf(await view.next()), error: { code: ERRORS.Internal.code, message: "boom" } });
  await expect(broken).rejects.toThrow("boom");
});

test("[VIEW-20] a view reports a thrown print handler", async () => {
  const { host } = await connected(undefined, { print: () => Promise.reject(new Error("slide failed")) });
  expect(await host.ask(PRINT, { as: "pdf" })).toMatchObject({ error: { code: ERRORS.Internal.code, message: "Error: slide failed" } });
});

const EXPORT = "agentpages/view/export";

test("[VIEW-5] [VIEW-6] a view answers export with the file it made, and refuses what is not a format and a part", async () => {
  const made = { blob: "UEsDBA==", losses: ["Element opacity: slide 1 (s1)."] };
  const [able, unable] = [await connected(undefined, { export: () => Promise.resolve(made) }), await connected()];

  expect(await able.host.ask(EXPORT, { format: "pptx", part: "s1" })).toMatchObject({ result: made });
  expect(await able.host.ask(EXPORT, { format: "a b" })).toMatchObject({ error: { code: ERRORS.InvalidParams.code, message: "format and part must be ids." } });
  expect(await unable.host.ask(EXPORT, { format: "pptx" })).toMatchObject({ error: { code: METHOD_NOT_FOUND } });
});

test("[VIEW-5] a host asks a view to make a file once it is initialized", async () => {
  const { mounted, view } = subject();
  const exporting = mounted.export({ format: "pptx" });
  const asked = await firstAsked(view);
  await view.send({ jsonrpc: "2.0", id: idOf(asked), result: { blob: "UEsDBA==", losses: [] } });

  expect(asked).toStrictEqual({ jsonrpc: "2.0", id: idOf(asked), method: EXPORT, params: { format: "pptx" } });
  expect(await exporting).toStrictEqual({ blob: "UEsDBA==", losses: [] });
});
