import type { Entry } from "@agentpages/protocol";
import type { ThreadScreen } from "../../types.js";
import { type Make, makeButton } from "../make.js";
import type { Part } from "../part.js";
import type { Commenting } from "./commenting.js";
import { createDraft } from "./draft.js";

const authorOf = ({ author }: Entry): string => (author === null ? "Agent" : (author.name ?? "Someone"));

const timeOf = ({ createdAt }: Entry): string =>
  new Date(createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

const makeEntry = (make: Make, entry: Entry): HTMLElement =>
  make("li", {
    children: [
      make("strong", { children: [authorOf(entry)] }),
      make("time", { attributes: { datetime: entry.createdAt }, children: [timeOf(entry)] }),
      make("p", { children: [entry.body] }),
    ],
  });

/** One thread. A signed-in viewer can answer it and resolve it. */
export const createThread = (make: Make, [{ shell, signedIn }, id]: [Commenting, string]): Part<ThreadScreen> => {
  const entries = make("ol", {});
  const resolved = make("em", { children: ["Resolved"] });
  const reply = createDraft(make, { shell, target: id, label: "Reply", action: "Reply" });
  const resolve = makeButton(make, ["Resolve", () => { shell.resolve(id); }]);
  reply.element.append(resolve);
  return {
    element: make("li", { children: [resolved, entries, ...(signedIn ? [reply.element] : [])] }),
    show: ({ thread, reply: draft }) => {
      const added = thread.entries.slice(entries.children.length);
      entries.append(...added.map((entry) => makeEntry(make, entry)));
      resolved.hidden = thread.status === "open";
      resolve.hidden = thread.status === "resolved";
      reply.show(draft);
    },
  };
};
