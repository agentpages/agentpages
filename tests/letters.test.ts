import { lettersModel } from "@agentpages/conformance";
import type { LiveChange, LiveDocument } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { bytesOf, linesIn } from "./support/texts.ts";

const documentOf = (...parts: string[][]): LiveDocument => ({ session: "s", parts: parts.map((lines) => bytesOf(...lines)) });

/** A change with its bytes as lines, and the state of the document after it. */
const told = (document: LiveDocument, change: LiveChange | null): unknown =>
  change && { ...change, update: linesIn(change.update), state: linesIn(lettersModel.state({ ...document, parts: [...document.parts, change.update] })) };

const merging = (document: LiveDocument, ...lines: string[]): unknown => {
  const verdict = lettersModel.merge(document, { update: bytesOf(...lines), by: { id: "agent" } });
  return verdict.ok ? told(document, verdict.value) : verdict.refusal;
};

test("[PKG-9] a merge brings letters in the order of their ids, and what it repairs", () => {
  const document = documentOf(["b=i"], ["c="]);

  expect(merging(document, "a=h", "c=x", "b=i")).toStrictEqual({ update: ["a=h"], state: ["a=h", "b=i", "c="], notices: [] });
  expect(merging(document, "d=(", "e.f-g=(")).toStrictEqual({
    update: ["d.=)", "d=(", "e.f-g.=)", "e.f-g=("],
    state: ["b=i", "c=", "d.=)", "d=(", "e.f-g.=)", "e.f-g=("],
    notices: ["The bracket at d was closed.", "The bracket at e.f-g was closed."],
  });
  expect(merging(document, "d=(", "d.=]")).toMatchObject({ update: ["d.=]", "d=("], notices: [] });
  expect(merging(document, "b=i")).toBeNull();
});

test("[PKG-9] an update that holds no letters, or builds on one that is not there, is refused", () => {
  const document = documentOf(["a=h"]);

  expect(merging(document, "=x", "a", "b=xy", " c=x", "d=x<", "e=x<f ")).toStrictEqual({ error: "InvalidParams", message: "The update holds no letters." });
  expect(merging(document, "b=i<a", "c=o<x-.y")).toStrictEqual({ error: "InvalidParams", message: "The letter at c builds on one the document does not hold." });
  expect(merging(document, "b=i<c", "c=o<a")).toMatchObject({ update: ["b=i", "c=o"] });
});

test("[PKG-9] a restore removes what came since and brings back what was lost under new ids", () => {
  const now = documentOf(["a=h", "b=i", "c=("], ["a=", "d=x", "e="]);

  expect(told(now, lettersModel.restore(now, [bytesOf("a=h"), bytesOf("c=(")]))).toStrictEqual({
    update: ["a.5=h", "b=", "d="],
    state: ["a.5=h", "a=", "b=", "c=(", "d=", "e="],
    notices: [],
  });
  expect(lettersModel.restore(now, now.parts)).toBeNull();
});

const editing = (document: LiveDocument, text: unknown): unknown => {
  const verdict = lettersModel.edit(document, { edit: text, by: { id: "agent" }, maxUpdateBytes: 256 });
  return verdict.ok ? { change: told(document, verdict.value.change), answer: verdict.value.answer } : verdict.refusal;
};

test("[PKG-9] an agent's edit adds a text under the session, unless the text is closed", () => {
  expect(editing(documentOf(["a=h"]), "i(")).toStrictEqual({
    change: { update: ["s-1=i", "s-2.=)", "s-2=("], state: ["a=h", "s-1=i", "s-2.=)", "s-2=("], notices: ["The bracket at s-2 was closed."] },
    answer: "hi)(",
  });
  expect(editing(documentOf(["a=!", "b=h"]), "i")).toMatchObject({ answer: "!hi" });
  expect(editing(documentOf(), "")).toStrictEqual({ change: null, answer: "" });
  expect(editing(documentOf(["a=h", "b=!"]), "x")).toStrictEqual({ error: "Conflict", message: "The text takes no more letters." });
  expect(editing(documentOf(["a=!", "b=h"]), ["x"])).toStrictEqual({ error: "InvalidParams", message: "An edit is a text." });
});

test("[PKG-9] the one view of a document is its text, and its state is all of its letters", () => {
  const document = documentOf(["b=i", "a=h"], ["c="]);

  expect(lettersModel.read(document, "text")).toStrictEqual({ ok: true, value: "hi" });
  expect(lettersModel.read(document, "letters")).toStrictEqual({ ok: false, refusal: { error: "InvalidParams", message: "The only view is text." } });
  expect(linesIn(lettersModel.state(document))).toStrictEqual(["a=h", "b=i", "c="]);
});

test("[LIVE-16] the writers of an update are the names before the _ of the letters that the document does not have", () => {
  const document = documentOf(["ann_1=h"], ["cat_1="]);

  expect(lettersModel.writers(document, bytesOf("ann_1=h", "cat_1=x", "ben_1=i", "ben_2=j", "dan_1=", "d=k", "?"))).toStrictEqual(["ben", "dan"]);
});

test("[LIVE-17] an update that signs a letter as someone else is refused, though it brings letters of the writer too", () => {
  const document = documentOf(["a=h"]);

  expect(merging(document, "b=i", "c=o@ann")).toStrictEqual({ error: "InvalidParams", message: "The update signs letters as someone else." });
  expect(merging(document, "b=i@agent")).toMatchObject({ update: ["b=i"] });
});

test("[PKG-9] [COMMENTS-18] a text of letters carries no thread on its words", () => {
  expect(lettersModel.anchors(documentOf(["a"]), { tabs: [], enums: [], people: [], me: "" })).toStrictEqual({});
});
