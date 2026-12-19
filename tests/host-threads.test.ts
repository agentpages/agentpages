import type { JsonRpcMessage } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { INITIALIZE, INITIALIZED, methodOf, settle, subject, type Subject } from "./support/host.ts";


/** The next message to the view with this method, past any other. */
const nextOf = async (served: Subject, method: string): Promise<JsonRpcMessage> => {
  const message = await served.view.next();
  return methodOf(message) === method ? message : nextOf(served, method);
};

test("[VIEW-10] a host tells a view which threads on its words are open, once the view is initialized and each time after", async () => {
  const served = subject();
  await served.view.send(INITIALIZE);
  await served.view.next();
  served.mounted.threads({ open: ["t1"] });
  await served.view.send(INITIALIZED);
  const first = await nextOf(served, "agentpages/view/threads");
  served.mounted.threads({ open: ["t1", "t2"], selected: "t2" });

  expect(first).toMatchObject({ params: { open: ["t1"] } });
  expect(await served.view.next()).toMatchObject({ method: "agentpages/view/threads", params: { open: ["t1", "t2"], selected: "t2" } });
});

test("[VIEW-11] [VIEW-12] what a viewer chooses in the view reaches the shell, and nothing malformed does", async () => {
  const served = subject();
  const notify = (method: string, params: unknown): Promise<void> => served.view.send({ jsonrpc: "2.0", method, params });
  await notify("agentpages/comments/compose", { anchor: { chars: ["a.1", "a.5"] }, quote: "Friday" });
  await notify("agentpages/comments/select", { threadId: "t1" });
  await notify("agentpages/comments/select", { thread: "t1" });
  await notify("agentpages/comments/select", { anchor: { chars: ["a.1", "a.5"] }, quote: "Friday" });
  await notify("agentpages/comments/compose", { threadId: "t1" });
  await notify("agentpages/comments/chose", { threadId: "t1" });
  await settle();

  expect(served.events.filter(({ kind }) => ["compose", "select"].includes(kind))).toStrictEqual([
    { kind: "compose", anchor: { chars: ["a.1", "a.5"] }, quote: "Friday" },
    { kind: "select", threadId: "t1" },
  ]);
});
