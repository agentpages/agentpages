import type { Entry, Thread } from "@agentpages/protocol";
import type { Shell, ThreadScreen } from "../../types.js";
import { type Make, makeButton } from "../make.js";
import type { Part } from "../part.js";
import { createDraft } from "./draft.js";
import { reactionsOf } from "./reactions.js";

/** A thread as a viewer sees it. Only a signed-in one can answer and resolve it. */
export interface ShownThread extends ThreadScreen {
  signedIn: boolean;
  selected: boolean;
}

const authorOf = ({ author }: Entry): string => (author === null ? "Agent" : (author.name ?? "Someone"));

const timeOf = ({ createdAt }: Entry): string =>
  new Date(createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Shows an entry at the end of a list, and gives the element its reactions go in. */
const addedEntry = (make: Make, { list, slots, entry }: { list: HTMLElement; slots: HTMLElement[]; entry: Entry }): HTMLElement => {
  const reactions = make("div", { attributes: { class: "reactions" } });
  list.append(
    make("li", {
      children: [
        make("strong", { children: [authorOf(entry)] }),
        make("time", { attributes: { datetime: entry.createdAt }, children: [timeOf(entry)] }),
        make("p", { children: [entry.body] }),
        reactions,
      ],
    }),
  );
  slots.push(reactions);
  return reactions;
};

/** The entries of a thread: those it had keep their elements, and the reactions of each are shown anew. */
const showEntries = (make: Make, { list, slots, entries, ...around }: { list: HTMLElement; slots: HTMLElement[]; entries: Entry[]; shell: Shell; threadId: string }): void => {
  entries.forEach((entry, at) => {
    const reactions = slots.at(at) ?? addedEntry(make, { list, slots, entry });
    reactions.replaceChildren(...reactionsOf(make, { ...around, entry }));
  });
};

/** The words that a thread is on, or what stands for those of a block that has none. */
export const wordsShown = (words: string): string => (words === "" ? "A block without words" : words);

/** What a thread is on: its words now, or those it was on when they are gone. */
const quoteOf = ({ words, quote, anchor }: Thread): { text: string; gone: boolean } | undefined => {
  if (words !== undefined) return { text: wordsShown(words), gone: false };
  return quote === undefined ? undefined : { text: wordsShown(quote), gone: anchor !== undefined };
};

const showQuote = (element: HTMLElement, thread: Thread): void => {
  const quote = quoteOf(thread);
  element.hidden = quote === undefined;
  if (quote === undefined) return;
  element.textContent = quote.text;
  element.title = quote.gone ? "Its words were removed" : "";
  element.classList.toggle("gone", quote.gone);
};

export const createThread = (make: Make, [shell, id]: [Shell, string]): Part<ShownThread> => {
  const entries = make("ol", {});
  const slots: HTMLElement[] = [];
  const quote = make("blockquote", {});
  const resolved = make("em", { children: ["Resolved"] });
  const detached = make("em", { children: ["Its words were removed"] });
  const asked = make("em", { attributes: { class: "asked" }, children: ["Sent to the agent"] });
  const reply = createDraft(make, { shell, target: id, label: "Reply", action: "Reply" });
  const resolve = makeButton(make, ["Resolve", () => { shell.resolve(id); }]);
  const reopen = makeButton(make, ["Reopen", () => { shell.reopen(id); }]);
  reply.element.append(resolve, reopen);
  const element = make("li", { attributes: { tabindex: "-1" }, children: [resolved, detached, asked, quote, entries, reply.element] });
  quote.addEventListener("click", () => { shell.select(id); });
  return {
    element,
    show: ({ thread, reply: draft, signedIn, selected }) => {
      showEntries(make, { list: entries, slots, entries: thread.entries, shell, threadId: id });
      if (thread.status === "resolved" && resolve.ownerDocument.activeElement === resolve) element.focus();
      if (selected && !element.classList.contains("selected")) element.scrollIntoView({ block: "nearest" });
      element.classList.toggle("selected", selected);
      showQuote(quote, thread);
      resolved.hidden = thread.status === "open";
      detached.hidden = thread.anchor === undefined || thread.words !== undefined;
      asked.hidden = thread.to !== "agent";
      resolve.hidden = thread.status === "resolved";
      reopen.hidden = thread.status === "open";
      reply.element.hidden = !signedIn;
      reply.show(draft);
    },
  };
};
