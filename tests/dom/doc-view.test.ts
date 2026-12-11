import { mountDocView } from "@agentpages/doc";
import { type HostCapability, UI_INITIALIZE } from "@agentpages/protocol";
import { expect, onTestFinished, test } from "vitest";
import { type Bench, bench, CAPABILITY, COMMIT, COMMITS, initialized, later, LIST, SYNC_MS } from "../support/client.ts";

const GET = "agentpages/state/get";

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
  return { ...made, element, mounting: mountDocView(element, { ...made.ports, random: Math.random }) };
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
  await host.answer(LIST, { documents: [], seq: 0 });
  await host.answer(GET, { document: null });
  await host.answer(COMMITS, { commits: [], seq: 0 });
  await host.unread();
  const box = element.querySelector(".ProseMirror");
  box?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  timers.advance(SYNC_MS);
  const requests = await host.unread();

  expect(box?.getAttribute("contenteditable")).toBe("true");
  expect(requests.find(({ method }) => method === COMMIT)?.params).toMatchObject({ scope: "page", ops: [{ op: "merge", collection: "body", id: "main" }] });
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
