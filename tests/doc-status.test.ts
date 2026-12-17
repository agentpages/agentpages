import { createDocSession } from "@agentpages/doc";
import { expect, test } from "vitest";
import { manualTimers } from "./support/bridge.ts";
import { fakeLive } from "./support/fake-live.ts";

const MOST = 2000;

test("[REL-15] [REL-21] a document that was not read yet is not current, and has nothing unsaved", () => {
  const session = createDocSession({ state: fakeLive(MOST).state, timers: manualTimers(), access: "write" }, "main");
  const seen: unknown[] = [];
  session.watch((...told) => { seen.push(told); });

  expect(seen).toStrictEqual([[null, { saved: true, current: false, readOnly: false, notices: [] }]]);
});

test("[REL-21] a session that is closed watches its saves no more", () => {
  const { state, watching } = fakeLive(MOST);
  const session = createDocSession({ state, timers: manualTimers(), access: "write" }, "main");
  const open = watching();
  session.close();

  expect([open, watching()]).toStrictEqual([1, 0]);
});
