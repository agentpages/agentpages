import type { Author } from "@agentpages/prose";
import type { EditorState, Plugin } from "prosemirror-state";
import { reviewBar } from "./bar.js";
import { suggestionCard } from "./card.js";
import { reviewOf } from "./state.js";
import { type CommentPorts, threads } from "./threads.js";

export { blockLine, commentLine, commentTool } from "./tool.js";

/** What reviewing needs of the editor: what tells the host of threads, and who the person is. */
export interface ReviewPorts extends Pick<CommentPorts, "commenting"> {
  /** Who the person is: nobody for one who is not signed in, who cannot suggest. */
  identify?: () => Promise<Author | undefined>;
}

/** Comments and suggestions of a text, as they were in the state before. */
export const reviewPlugins = ({ identify, ...ports }: ReviewPorts & CommentPorts, before: EditorState): Plugin[] => [threads(ports, reviewOf(before)), reviewBar(identify), suggestionCard()];
