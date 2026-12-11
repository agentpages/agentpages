import type { State } from "@agentpages/client";
import { BODY, FRAGMENT } from "@agentpages/prose";
import type { Revision } from "@agentpages/protocol";
import { yXmlFragmentToProseMirrorRootNode } from "@tiptap/y-tiptap";
import { DOMSerializer } from "prosemirror-model";
import * as Y from "yjs";
import type { Shelf } from "../../shelf/shelf.js";
import { iconButton, lineButton, make } from "../menus/make.js";
import { schema } from "../schema/schema.js";
import { type Version, versionsOf, whenOf } from "./groups.js";

/** The earlier versions of the tab that is open, to look at and to bring back. */
export interface History {
  close: () => void;
}

interface HistorySetup {
  state: State;
  shelf: Shelf;
  /** The tab that is open. */
  tab: () => string;
}

interface Panel extends HistorySetup {
  aside: HTMLElement;
  list: HTMLElement;
  preview: HTMLElement;
  /** The newest revision when the list was read, which a restore names. */
  latest: number;
}

const say = ({ preview }: Panel, words: string): void => {
  preview.replaceChildren(make("p", { attributes: { "aria-live": "polite" }, children: [words] }));
};

/** The text a revision left, as it shows. */
const shown = (state: Uint8Array | null): Node => {
  const yjs = new Y.Doc();
  if (state !== null) Y.applyUpdate(yjs, state);
  const doc = yXmlFragmentToProseMirrorRootNode(yjs.getXmlFragment(FRAGMENT), schema);
  return DOMSerializer.fromSchema(schema).serializeFragment(doc.content);
};

const restore = async (panel: Panel, revision: number): Promise<void> => {
  const done = await panel.state.commit({ scope: "page", ops: [{ op: "restore", collection: BODY, id: panel.tab(), revision, ifRevision: panel.latest }] });
  if (done.ok) close(panel);
  else await load(panel, "Someone changed the tab since. Here are its versions as they are now.");
};

const look = async (panel: Panel, { version, isCurrent }: { version: Version; isCurrent: boolean }): Promise<void> => {
  const [newest] = version.revisions;
  if (newest === undefined) return;
  const state = await panel.state.live({ collection: BODY, id: panel.tab() }).at(newest.revision);
  if (!state.ok) {
    say(panel, "This version cannot be read now.");
    return;
  }
  const page = make("div", { attributes: { class: "then" } });
  page.append(shown(state.value));
  const back = lineButton({ label: "Restore this version", icon: "open", act: () => { void restore(panel, newest.revision); } });
  panel.preview.replaceChildren(page, ...(isCurrent ? [] : [back]));
};

const versionButton = (panel: Panel, { version, isCurrent }: { version: Version; isCurrent: boolean }): HTMLElement => {
  const count = version.revisions.length;
  const button = make("button", { attributes: { type: "button", class: "version" }, children: [make("strong", { children: [isCurrent ? "Now" : version.author] }), make("span", { children: [`${whenOf(version)} · ${String(count)} ${count === 1 ? "change" : "changes"}${isCurrent ? ` by ${version.author}` : ""}`] })] });
  button.addEventListener("click", () => { void look(panel, { version, isCurrent }); });
  return button;
};

const listed = (panel: Panel, revisions: readonly Revision[]): void => {
  panel.latest = revisions[0]?.revision ?? 0;
  const versions = versionsOf(revisions, panel.shelf.names());
  panel.list.replaceChildren(...versions.map((version, at) => make("li", { children: [versionButton(panel, { version, isCurrent: at === 0 })] })));
};

const load = async (panel: Panel, words: string): Promise<void> => {
  const read = await panel.state.live({ collection: BODY, id: panel.tab() }).history({ limit: 100 });
  say(panel, words);
  if (read.ok) listed(panel, read.value.revisions);
  else say(panel, "The versions cannot be read now.");
};

const close = ({ aside }: Panel): void => {
  aside.hidden = true;
};

const toggle = (panel: Panel): void => {
  const isOpening = panel.aside.hasAttribute("hidden");
  panel.aside.toggleAttribute("hidden", !isOpening);
  if (isOpening) void load(panel, "Pick a version to see it.");
};

/** A button that opens the versions of the tab that is open, beside the editor. */
export const createHistory = (editor: HTMLElement, setup: HistorySetup): History => {
  const [list, preview] = [make("ol", { attributes: { class: "versions" } }), make("div", { attributes: { class: "preview" } })];
  const aside = make("aside", { attributes: { class: "history", "aria-label": "Version history", hidden: "" }, children: [make("h2", { children: ["Version history"] }), list, preview] });
  const panel: Panel = { ...setup, aside, list, preview, latest: 0 };
  const closing = iconButton({ label: "Close history", sign: "×", act: () => { close(panel); } });
  aside.prepend(closing);
  const button = iconButton({ label: "Version history", sign: "↺", act: () => { toggle(panel); } });
  button.className = "history-button";
  button.removeAttribute("tabindex");
  editor.after(button, aside);
  return {
    close: () => {
      button.remove();
      aside.remove();
    },
  };
};
