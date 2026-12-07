import { mountDocView } from "@agentpages/doc";
import { type HostCapability, UI_INITIALIZE } from "@agentpages/protocol";
import { expect, onTestFinished, test } from "vitest";
import { AT, type Bench, bench, CAPABILITY, COMMIT, COMMITS, initialized, later, LIST, SYNC_MS } from "../support/client.ts";

const DOCUMENT = {
  collection: "blocks",
  id: "a",
  revision: 1,
  updatedAt: AT,
  updatedBy: { kind: "agent" },
  data: { parent: null, index: "a1", kind: "paragraph", content: [{ text: "hello" }] },
};

const A_UUID: unknown = expect.stringMatching(/^[\w-]{36}$/u);

interface View extends Bench {
  element: HTMLElement;
  mounting: Promise<void>;
}

/** The view of a document, in a page whose host says nothing until it is told to. */
const loading = (): View => {
  const element = document.createElement("main");
  document.body.append(element);
  onTestFinished(() => {
    element.remove();
  });
  const made = bench();
  return { ...made, element, mounting: mountDocView(element, made.ports) };
};

const loaded = async (capability: HostCapability): Promise<View> => {
  const view = loading();
  await view.host.answer(UI_INITIALIZE, initialized(capability));
  await view.mounting;
  await view.host.next();
  return view;
};

const FAILED = '<p role="alert">This document could not be opened. Reload the page to try again.</p>';

test("a view connects to its host, shows the page and saves what is done to it", async () => {
  const { element, host, timers } = await loaded(CAPABILITY);
  const listed = await host.answer(LIST, { documents: [DOCUMENT], seq: 1 });
  await host.answer(COMMITS, { commits: [], seq: 1 });
  await host.unread();
  const box = element.querySelector(".ProseMirror");
  const text = box?.textContent;
  box?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  timers.advance(SYNC_MS);
  const requests = await host.unread();

  expect(listed.params).toMatchObject({ scope: "page", collection: "blocks" });
  expect(text).toBe("hello");
  expect(requests.find(({ method }) => method === COMMIT)?.params).toMatchObject({
    scope: "page",
    ops: [{ op: "put", collection: "blocks", id: A_UUID, ifRevision: 0, data: { parent: null, kind: "paragraph", content: [] } }],
  });
});

test("a view whose host does not answer says that it cannot be opened", async () => {
  const { element, mounting, timers } = loading();
  await later();
  timers.advance(60_000);
  await mounting;

  expect(element.innerHTML).toBe(FAILED);
});

test("a view whose host keeps no state says that it cannot be opened", async () => {
  const { state: _state, ...capability } = CAPABILITY;
  const { element } = await loaded(capability);

  expect(element.innerHTML).toBe(FAILED);
});
