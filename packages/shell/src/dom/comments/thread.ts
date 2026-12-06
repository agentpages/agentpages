import type { Entry } from "@agentpages/protocol";
import type { Shell, ThreadScreen } from "../../types.js";
import { type Make, makeButton } from "../make.js";
import type { Part } from "../part.js";
import { createDraft } from "./draft.js";

/** A thread as a viewer sees it. Only a signed-in one can answer and resolve it. */
export interface ShownThread extends ThreadScreen {
  signedIn: boolean;
}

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

export const createThread = (make: Make, [shell, id]: [Shell, string]): Part<ShownThread> => {
  const entries = make("ol", {});
  const resolved = make("em", { children: ["Resolved"] });
  const reply = createDraft(make, { shell, target: id, label: "Reply", action: "Reply" });
  const resolve = makeButton(make, ["Resolve", () => { shell.resolve(id); }]);
  reply.element.append(resolve);
  const element = make("li", { attributes: { tabindex: "-1" }, children: [resolved, entries, reply.element] });
  return {
    element,
    show: ({ thread, reply: draft, signedIn }) => {
      const added = thread.entries.slice(entries.children.length);
      entries.append(...added.map((entry) => makeEntry(make, entry)));
      if (thread.status === "resolved" && resolve.ownerDocument.activeElement === resolve) element.focus();
      resolved.hidden = thread.status === "open";
      resolve.hidden = thread.status === "resolved";
      reply.element.hidden = !signedIn;
      reply.show(draft);
    },
  };
};
