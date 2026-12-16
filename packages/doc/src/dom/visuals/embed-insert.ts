import type { Frames } from "@agentpages/client";
import { PAGE_LINK } from "@agentpages/prose";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Edit } from "../keys/edits.js";
import { schema } from "../schema/schema.js";
import { EmbedView } from "./embed-view.js";

const key = new PluginKey<number | null>("embed-insert");

/** Asks for the link of a page to show in place of the block at the caret. */
export const askForPage: Edit = (state) => state.tr.setMeta(key, state.selection.$from.before(1));

const SHARES = "Showing a page shares its link with everyone who can read this document.";

const next = (transaction: Transaction, before: number | null): number | null => {
  const asked: unknown = transaction.getMeta(key);
  if (typeof asked === "number") return asked;
  if (asked === null) return null;
  return before === null ? null : transaction.mapping.map(before);
};

/** Puts the page of a link in place of the block that asked for it. */
const showPage = (view: EditorView, { pos, url }: { pos: number; url: string }): void => {
  const block = view.state.doc.nodeAt(pos);
  if (block === null) return;
  view.dispatch(view.state.tr.replaceWith(pos, pos + block.nodeSize, schema.nodes.embed.create({ url })).setMeta(key, null));
  view.focus();
};

const formOf = (view: EditorView, pos: number): HTMLElement => {
  const form = document.createElement("form");
  const [input, button, note] = [document.createElement("input"), document.createElement("button"), document.createElement("p")];
  form.className = "embed-ask";
  Object.assign(input, { type: "url", placeholder: "The link of a page", required: true });
  input.setAttribute("aria-label", "The link of a page");
  button.textContent = "Show";
  note.textContent = SHARES;
  form.append(input, button, note);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (PAGE_LINK.test(input.value.trim())) showPage(view, { pos, url: input.value.trim() });
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") view.dispatch(view.state.tr.setMeta(key, null));
  });
  queueMicrotask(() => { input.focus(); });
  return form;
};

const decorationsOf = (state: EditorState): DecorationSet => {
  const pos = key.getState(state);
  return typeof pos === "number"
    ? DecorationSet.create(state.doc, [Decoration.widget(pos, (view) => formOf(view, pos), { stopEvent: () => true, ignoreSelection: true })])
    : DecorationSet.empty;
};

/** Other pages shown in frames, and the box a person pastes the link of a page into. */
export const embeds = (frames: Frames | undefined): Plugin =>
  new Plugin<number | null>({
    key,
    state: { init: () => null, apply: next },
    props: { decorations: decorationsOf, nodeViews: { embed: (node) => new EmbedView(node, frames) } },
  });
