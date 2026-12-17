import { docType, mountDocView } from "@agentpages/doc";
import { insertBlocks, schema, TEXT } from "@agentpages/prose";
import { type HostCapability, toBase64, UI_INITIALIZE } from "@agentpages/protocol";
import { writeIn } from "../support/body.ts";
import { SCRIPTS_ORIGIN } from "../support/bridge.ts";
import { expect, onTestFinished, test } from "vitest";
import * as Y from "yjs";
import { type Bench, bench, CAPABILITY, COMMIT, COMMITS, doc, initialized, later, LIST, SYNC_MS } from "../support/client.ts";
import type { Heard } from "../support/fake-host.ts";
import { isObject } from "../support/json.ts";

interface View extends Bench {
  element: HTMLElement;
  mounting: Promise<void>;
}

/** The view of a document, in a page whose host says nothing until it is told to. */
const loading = (): View => {
  const [page, element] = [document.createElement("div"), document.createElement("main")];
  page.innerHTML = docType("", { scriptsOrigin: SCRIPTS_ORIGIN }).content.html;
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

const NOTHING: Record<string, unknown> = { [LIST]: { documents: [], seq: 0 }, [COMMITS]: { commits: [], seq: 0 }, "agentpages/state/get": { document: null }, "agentpages/identity/get": { viewer: null } };

/** What a request is for: its method, and the collection it lists. */
const nameOf = ({ method, params }: Heard): string =>
  method === LIST && isObject(params) ? `${LIST} ${String(params.collection)}` : String(method);

/** Answers everything a view asks as it opens, and returns what it asked in that order. */
const answerOpening = async (host: Bench["host"], answers = NOTHING): Promise<string[]> => {
  if ((await host.unread()).length === 0) return [];
  const heard = await host.next();
  await host.reply(heard, { result: answers[String(heard.method)] });
  return [nameOf(heard), ...(await answerOpening(host, answers))];
};

/** What a view asks as it opens: who reads, the text, and the documents beside it, with the commits after each of those two. */
const OPENING = ["agentpages/identity/get", "agentpages/state/get", COMMITS, COMMITS, ...["body", "enums", "people", "tabs"].map((collection) => `${LIST} ${collection}`)].toSorted();

const isList = (asked: string): boolean => asked.startsWith(LIST);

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

test.each([["read", "false"], ["write", "true"]] as const)("[EXT-10] [REL-14] a view whose viewer may %s can be typed in: %s", async (access, editable) => {
  const { element, host } = await loaded({ ...CAPABILITY, access });
  const asked = await answerOpening(host);

  expect(asked.toSorted()).toStrictEqual(OPENING);
  expect(asked.findIndex(isList)).toBeLessThan(asked.indexOf(COMMITS));
  expect(asked.findLastIndex(isList)).toBeLessThan(asked.lastIndexOf(COMMITS));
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
  const text = { document: { ...doc("body/main", 1), data: {} }, state: stateOf(writing) };
  const asked = await answerOpening(host, { ...NOTHING, [LIST]: { documents: [], seq: 1 }, "agentpages/state/get": text, [COMMITS]: { commits: [], seq: 1 } });
  expect(asked.toSorted()).toStrictEqual(OPENING);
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
  expect(docType("", { scriptsOrigin: SCRIPTS_ORIGIN }).content.csp).toStrictEqual({ resourceDomains: [SCRIPTS_ORIGIN] });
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

test("a view has a look for each depth that a block can have", async () => {
  const { element } = await loaded(CAPABILITY);
  const styled = [...String(element.querySelector("style")?.textContent).matchAll(/data-depth="(\d+)"\] /gu)].map(([, depth]) => Number(depth));

  expect(styled).toStrictEqual(Array.from({ length: 24 }, (_, depth) => depth));
});
