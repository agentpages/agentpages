import { mountDocView } from "@agentpages/doc";
import { insertBlocks, schema, TEXT } from "@agentpages/prose";
import { type HostCapability, toBase64, UI_INITIALIZE } from "@agentpages/protocol";
import { writeIn } from "../support/body.ts";
import { SCRIPTS_ORIGIN } from "../support/bridge.ts";
import { docTypeOf } from "../support/doc-type.ts";
import { expect, onTestFinished, test } from "vitest";
import * as Y from "yjs";
import { answerNothing, type Bench, bench, CAPABILITY, COMMIT, COMMITS, doc, initialized, later, LIST, SYNC_MS } from "../support/client.ts";

interface View extends Bench {
  element: HTMLElement;
  mounting: Promise<void>;
}

/** The view of a document, in a page whose host says nothing until it is told to. */
const loading = (): View => {
  const [page, element] = [document.createElement("div"), document.createElement("main")];
  page.innerHTML = docTypeOf("").content.html;
  page.append(element);
  document.body.append(page);
  onTestFinished(() => {
    page.remove();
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
  await answerNothing(host);
  await host.unread();
  const box = element.querySelector(".ProseMirror");
  box?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  timers.advance(SYNC_MS);
  const requests = await host.unread();

  expect(box?.getAttribute("contenteditable")).toBe("true");
  expect(requests.find(({ method }) => method === COMMIT)?.params).toMatchObject({ scope: "page", ops: [{ op: "merge", collection: "body", id: "main" }] });
});

test.each([["read", "false"], ["write", "true"]] as const)("[EXT-10] a view whose viewer may %s can be typed in: %s", async (access, editable) => {
  const { element, host } = await loaded({ ...CAPABILITY, access });
  await answerNothing(host);
  await host.unread();

  expect(element.querySelector(".ProseMirror")?.getAttribute("contenteditable")).toBe(editable);
});

const ADDRESS = "https://example.test/";

type Writing = (body: Y.Text) => void;

/** The state of a document that is written. */
const stateOf = (writing: Writing): string => {
  const yjs = new Y.Doc();
  writing(yjs.getText(TEXT));
  return toBase64(Y.encodeStateAsUpdate(yjs));
};

/** A view of a document that is written, for a reader. */
const reading = async (writing: Writing, more: { openLinks?: object } = {}): Promise<View> => {
  const view = loading();
  const { host, mounting } = view;
  await host.answer(UI_INITIALIZE, initialized({ ...CAPABILITY, access: "read" }, more));
  await mounting;
  await host.next();
  await host.answer(LIST, { documents: [], seq: 1 });
  await host.answer("agentpages/state/get", { document: { ...doc("body/main", 1), data: {} }, state: stateOf(writing) });
  await host.answer(COMMITS, { commits: [], seq: 1 });
  await host.unread();
  return view;
};

/** Clicks the link of a document that is one link. Resolves with what the host is asked then. */
const clicking = async (more: { openLinks?: object }): Promise<unknown[]> => {
  const { element, host } = await reading((body) => { writeIn(body, ["a1", { text: "hello", link: ADDRESS }]); }, more);
  element.querySelector("a")?.click();
  return (await host.unread()).map(({ method, params }) => [method, params]);
};

test("[EXT-9] a view asks a host that opens links to open the one that is clicked", async () => {
  expect(await clicking({ openLinks: {} })).toStrictEqual([["ui/open-link", { url: ADDRESS }]]);
  expect(await clicking({})).toStrictEqual([]);
});

test("[DOC-41] [CMD-11] a view loads the library of a formula from the origin that its deployment names, which is the one its policy allows", async () => {
  const formula = schema.node("textblock", { id: "a1", kind: "code", language: "latex" }, schema.text("x"));
  const { element } = await reading((body) => { insertBlocks(body, [0, [formula]]); });
  const script = document.head.querySelector("script");
  script?.dispatchEvent(new Event("error"));
  script?.remove();
  await later();

  expect(new URL(String(script?.src)).origin).toBe(SCRIPTS_ORIGIN);
  expect(element.querySelector(".problem")?.textContent).toContain(SCRIPTS_ORIGIN);
  expect(docTypeOf("").content.csp).toStrictEqual({ resourceDomains: [SCRIPTS_ORIGIN] });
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
