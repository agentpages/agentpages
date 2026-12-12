import { passForYjs, sameYjs } from "./same-yjs.ts";
import { type DocEditor, mountDocEditor } from "@agentpages/doc";
import { onTestFinished } from "vitest";
import { docRead } from "./documents.ts";
import { isObject } from "./json.ts";
import { type LiveDoc, liveDoc, type Person } from "./live-doc.ts";
import type { Random } from "./random.ts";
import { call } from "./store.ts";

export { type Random, seeded } from "./random.ts";
export { passForYjs, sameYjs };

/** The bytes of Node, which the Store of the test and its storage both use, in place of those of the DOM. */
const BYTES: unknown = Object.getPrototypeOf(Buffer);

Object.assign(globalThis, { Uint8Array: BYTES });

export type Typist = Person<DocEditor & { element: HTMLElement }>;

/** A document that some people have open in their editors, with a host and a Store behind it. */
export const together = (viewers: readonly number[], random: Random): Promise<LiveDoc<Typist["opened"]>> =>
  liveDoc({
    viewers,
    random,
    open: (tools) => {
      const element = document.createElement("main");
      document.body.append(element);
      const editor = mountDocEditor(element, { ...tools, access: "write", openLink: () => {}, first: "main" });
      onTestFinished(() => {
        editor.close();
        element.remove();
      });
      return { ...editor, element };
    },
  });

/** What the Store answers to an agent of the owner, as text. */
export const asAgent = async ({ target }: Pick<LiveDoc<unknown>, "target">, request: [string, Record<string, unknown>]): Promise<string> => {
  const answer = await call(target, request);
  return answer.kind === "result" && isObject(answer.result) ? String(answer.result.text) : "";
};

/** All of a tab of the document, as an agent reads it. */
export const readByAgent = (doc: Pick<LiveDoc<unknown>, "target">, tab = "main"): Promise<string> => asAgent(doc, docRead({ kind: "document" }, tab));
