import { type Entry, REACTIONS, type Reaction } from "@agentpages/protocol";
import type { Shell } from "../../types.js";
import { type Make, makeButton } from "../make.js";

const namesOf = ({ by }: Reaction): string => by.map((one) => (one === null ? "Agent" : (one.name ?? "Someone"))).join(", ");

/** The reactions to an entry, each a button that adds or takes away the viewer's own, and a menu of the others. */
export const makeReactions = (make: Make, { shell, threadId, entry }: { shell: Shell; threadId: string; entry: Entry }): HTMLElement => {
  const react = (emoji: Reaction["emoji"]) => (): void => { shell.react(threadId, { entryId: entry.id, emoji }); };
  const given = (entry.reactions ?? []).map((reaction) => {
    const button = makeButton(make, [`${reaction.emoji} ${String(reaction.by.length)}`, react(reaction.emoji)]);
    button.title = namesOf(reaction);
    return button;
  });
  const choices = REACTIONS.map((emoji) => makeButton(make, [emoji, react(emoji)]));
  const more = make("details", { children: [make("summary", { attributes: { "aria-label": "React" }, children: ["＋"] }), ...choices] });
  return make("div", { attributes: { class: "reactions" }, children: [...given, more] });
};
