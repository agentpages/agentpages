import { mountDocView } from "@agentpages/doc";
import { type HostCapability, UI_INITIALIZE } from "@agentpages/protocol";
import { expect, onTestFinished, test } from "vitest";
import { type Bench, bench, CAPABILITY, COMMIT, COMMITS, initialized, later, LIST, SYNC_MS } from "../support/client.ts";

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

const NOTHING: Record<string, unknown> = { [LIST]: { documents: [], seq: 0 }, [COMMITS]: { commits: [], seq: 0 }, "agentpages/state/get": { document: null }, "agentpages/identity/get": { viewer: null } };

/** Answers what a view asks as it opens, its text, the collections beside it and who reads, until it read its text. */
const answerOpening = async (host: Bench["host"]): Promise<void> => {
  const heard = await host.next();
  await host.reply(heard, { result: NOTHING[String(heard.method)] });
  if (heard.method !== "agentpages/state/get") await answerOpening(host);
};

const FAILED = '<p role="alert">This document could not be opened. Reload the page to try again.</p>';

test("a view connects to its host, shows the page and saves what is done to it", async () => {
  const { element, host, timers } = await loaded(CAPABILITY);
  await answerOpening(host);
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
