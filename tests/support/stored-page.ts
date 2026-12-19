import type { Op, TypesPublishParams } from "@agentpages/protocol";
import type { Ports } from "@agentpages/server";
import { expect } from "vitest";
import { counter } from "./bridge.ts";
import { ADVERTISED, call, inTurn, op, PAGE, publishing, share, type World, world } from "./store.ts";

export interface StoredFile {
  id: string;
  mimeType: string;
  text: string;
}

/** A page of a type in a real Store, as an agent has it. */
export interface StoredPage {
  target: World;
  url: string;
  commit: (...ops: Op[]) => Promise<void>;
  putFile: (file: StoredFile) => Promise<void>;
}

interface PageToStore {
  type: Omit<TypesPublishParams, "opId" | "baseVersion">;
  ports: Partial<Ports> & Pick<Ports, "models">;
}

/** What the Store of a page with such models advertises. */
export const capabilityWith = (models: Iterable<string>) => ({
  ...ADVERTISED,
  limits: { ...ADVERTISED.limits, maxSchemaBytes: 100_000, syncIntervalMs: 5000 },
  state: { maxDocumentBytes: 1_000_000, maxUpdateBytes: 1_000_000, maxLiveBytes: 10_000_000, maxOpsPerCommit: 1000, liveChanges: true, models: [...models] },
  files: { maxFileBytes: 100_000 },
});

const succeeding = async (target: World, request: [string, unknown]): Promise<void> => {
  expect(await call(target, request)).toMatchObject({ kind: "result" });
};

/** Publishes a type and a page of it, with nothing in it yet. */
export const storePage = async ({ type, ports }: PageToStore): Promise<StoredPage> => {
  const target = world({ ports, config: { capability: capabilityWith(ports.models.keys()) } });
  const published: [string, unknown][] = [
    ["types_publish", { ...type, opId: op(8), baseVersion: 0 }],
    ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content: { kind: "type", typeId: type.typeId, typeVersion: 1 } }],
  ];
  await inTurn(published, (request) => succeeding(target, request));
  const opIds = counter();
  const opId = (): string => op(100 + opIds());
  return {
    target,
    url: await share(target),
    commit: (...ops) => succeeding(target, ["state_commit", { pageId: PAGE, scope: "page", opId: opId(), ops }]),
    putFile: ({ id, mimeType, text }) => succeeding(target, ["files_put", { pageId: PAGE, opId: opId(), id, name: id, mimeType, blob: btoa(text) }]),
  };
};
