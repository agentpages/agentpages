import { mountDocEditor } from "@agentpages/doc";
import { afterEach, expect, test, vi } from "vitest";
import * as Y from "yjs";
import { manualTimers } from "../support/bridge.ts";
import { editing, MAX_UPDATE_BYTES, press } from "../support/doc-editor.ts";
import { fakeLive } from "../support/fake-live.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

test("[DOC-7] [DOC-12] page style dialog keeps its class and stops observing look maps on reset and close", () => {
  const unobserve = vi.spyOn(Y.Map.prototype, "unobserve");
  const element = document.createElement("main");
  document.body.append(element);
  const { state, followers } = fakeLive(MAX_UPDATE_BYTES);
  const editor = mountDocEditor(element, { scriptsOrigin: "https://scripts.example", state, timers: manualTimers(), random: () => 0.5, access: "write", openLink: () => {}, first: "main" });

  const first = new Y.Doc();
  first.getText("text").insert(0, "a");
  followers[0]?.reset(Y.encodeStateAsUpdate(first));
  expect(element.querySelector('[role=dialog][aria-label="Page style"]')?.getAttribute("class")).toBe("floating look");

  const beforeReset = unobserve.mock.calls.length;
  const second = new Y.Doc();
  second.getText("text").insert(0, "b");
  followers[0]?.reset(Y.encodeStateAsUpdate(second));
  const afterReset = unobserve.mock.calls.length;
  editor.close();
  element.remove();
  const afterClose = unobserve.mock.calls.length;
  expect([beforeReset, afterReset, afterClose]).toStrictEqual([0, 3, 6]);
});

test("[DOC-9] [DOC-14] block menu shows the Move down keyboard shortcut", () => {
  const editor = editing(["first|", "second"]);
  press(editor, "Ctrl-/");
  expect(editor.element.querySelector('[role=dialog][aria-label=Block] [aria-label="Move down"] kbd')?.textContent).toMatch(/^(?:Shift\+Alt\+|⇧⌥)↓$/u);
});
