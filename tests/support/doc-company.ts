import { passForYjs, sameYjs } from "./same-yjs.ts";
import type { DocEditor } from "@agentpages/doc";
import type { Serving } from "@agentpages/host";
import { onPage, type Sources } from "./doc-editor.ts";
import { docEdit, docRead } from "./documents.ts";
import { isObject } from "./json.ts";
import { type Company, type LiveDoc, liveDoc, type Person } from "./live-doc.ts";
import { call } from "./store.ts";

export { type Random, seeded } from "./random.ts";
export { passForYjs, sameYjs };

/** The bytes of Node, which the Store of the test and its storage both use, in place of those of the DOM. */
const BYTES: unknown = Object.getPrototypeOf(Buffer);

Object.assign(globalThis, { Uint8Array: BYTES });

export type Typist = Person<DocEditor & { element: HTMLElement }>;

/** How the host of a person opens pages in frames, what its Store takes, what the person may do to the document, and what they review it with. */
interface Hosted extends Pick<Company<unknown>, "opening" | "maxUpdateBytes"> {
  access?: Serving["access"];
  sources?: Sources;
}

/** Some people who open a document, and what each of them reviews it with, if they do. */
export interface Gathering extends Omit<Company<unknown>, "open"> {
  sources?: Sources;
}

interface Desk extends Hosted, Gathering {
  storing: boolean;
}

const company = ({ storing, access = "write", sources = {}, ...hosts }: Desk): Promise<LiveDoc<Typist["opened"]>> =>
  liveDoc({
    ...hosts,
    open: ({ files, ...tools }) => onPage({ ...tools, ...(storing ? { files } : {}), access, openLink: () => {}, ...sources }),
  });

/** A document that some people have open in their editors, with a host and a Store behind it. */
export const together = (hosts: Gathering): Promise<LiveDoc<Typist["opened"]>> => company({ ...hosts, storing: false });

/** A document that one person has open in an editor that can store files of the page, and show the pages its host opens. */
export const aloneStoring = (random: Company<unknown>["random"], hosted: Hosted = {}): Promise<LiveDoc<Typist["opened"]>> =>
  company({ viewers: [0], random, storing: true, ...hosted });

/** What the Store answers to an agent of the owner, as text. */
export const asAgent = async ({ target }: Pick<LiveDoc<unknown>, "target">, request: [string, Record<string, unknown>]): Promise<string> => {
  const answer = await call(target, request);
  return answer.kind === "result" && isObject(answer.result) ? String(answer.result.text) : "";
};

/** An agent of the owner at a document: an edit, after which everything has arrived, and the Markdown it reads, a line each, without the lines of ids. */
export const agentAt = (doc: Pick<LiveDoc<unknown>, "target" | "rest">, firstOp: number): { edit: (...ops: object[]) => Promise<void>; read: () => Promise<string[]> } => {
  let edits = firstOp;
  return {
    edit: async (...ops) => {
      edits += 1;
      await asAgent(doc, docEdit(edits, ...ops));
      await doc.rest();
    },
    read: async () => {
      await doc.rest();
      return (await readByAgent(doc)).split("\n").filter((line) => !line.startsWith("@"));
    },
  };
};

/** All of a tab of the document, as an agent reads it. */
export const readByAgent = (doc: Pick<LiveDoc<unknown>, "target">, tab = "main"): Promise<string> => asAgent(doc, docRead({ kind: "document" }, tab));
