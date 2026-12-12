import type { Attrs } from "prosemirror-model";
import type { NodeViewConstructor } from "prosemirror-view";
import { NEW_TAB } from "./schema/schema.js";

/** Shows a link with its address and how to open it. */
const linkView =
  (advice: () => string) =>
  ({ attrs }: { attrs: Attrs }): { dom: HTMLElement } => {
    const href = String(attrs.href);
    return { dom: Object.assign(document.createElement("a"), NEW_TAB, { href, title: `${href}\n${advice()}` }) };
  };

const modKey = (): string => (/Mac|iP/u.test(navigator.platform) ? "⌘" : "Ctrl");

type Views = Record<string, NodeViewConstructor>;

const READ_ONLY: Views = { link: linkView(() => "Click to open") };

const EDITABLE: Views = { link: linkView(() => `${modKey()}-click to open`) };

/** How links look, for `nodeViews`: an editor draws them anew when that changes, and not when `markViews` does. */
export const linkViews = (editable: boolean): Views => (editable ? EDITABLE : READ_ONLY);
