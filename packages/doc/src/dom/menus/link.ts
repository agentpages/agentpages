import { isKind } from "@agentpages/prose";
import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { addressOf, linkAt, linkWords, unlinkWords } from "../keys/links.js";
import { commandOf, type Edit } from "../keys/edits.js";
import { attrsOf, blocksOf, blockWith } from "../schema/blocks.js";
import { jump } from "../structure/jump.js";
import { createFloating, type Floating, rectBetween } from "./floating.js";
import { iconButton, lineButton, make } from "./make.js";

/** What the box of links asks for: that it be edited. */
const key: PluginKey<number> = new PluginKey("link");

/** Opens the editor of the link at the caret, or of one for the selected words. */
export const editLink = (view: EditorView): void => {
  view.dispatch(view.state.tr.setMeta(key, true));
};

type OpenLink = ((url: string) => void) | undefined;

/** Follows a link: to a heading, or out of the document. */
const follow = (view: EditorView, { href, openLink }: { href: string; openLink: OpenLink }): void => {
  if (href.startsWith("#")) jump(view, href.slice(1));
  else openLink?.(href);
};

/** What a link is called: its address, or the heading it goes to. */
const nameOf = ({ state: { doc } }: EditorView, href: string): string => (href.startsWith("#") ? (blockWith(doc, href.slice(1))?.node.textContent ?? "A heading that is gone") : href.replace(/^https?:\/\/|^mailto:/u, ""));

const MOST_HEADINGS = 6;

interface Heading {
  id: string;
  words: string;
}

/** The headings that what is typed may be of. */
const headingsLike = ({ state: { doc } }: EditorView, typed: string): Heading[] =>
  blocksOf(doc)
    .filter(({ node }) => isKind(node, "heading") && node.textContent.toLowerCase().includes(typed.trim().toLowerCase()) && node.textContent !== "")
    .slice(0, MOST_HEADINGS)
    .map(({ node }) => ({ id: String(attrsOf(node).id), words: node.textContent }));

interface LinkBox {
  view: EditorView;
  floating: Floating;
  openLink: OpenLink;
}

const run = (view: EditorView, edit: Edit): void => {
  commandOf(edit)(view.state, view.dispatch);
  view.focus();
};

/** The box shows a link, and what can be done to it. */
const showLink = (box: LinkBox, href: string): void => {
  const { view, floating, openLink } = box;
  const name = lineButton({ label: nameOf(view, href), icon: href.startsWith("#") ? "contents" : "open", act: () => { follow(view, { href, openLink }); } });
  name.title = href;
  const edit = iconButton({ label: "Edit link", icon: "pen", keys: "Mod-K", act: () => { editLink(view); } });
  const remove = iconButton({ label: "Remove link", icon: "unlink", act: () => { run(view, unlinkWords); } });
  floating.element.replaceChildren(make("div", { attributes: { class: "tools" }, children: view.editable ? [name, edit, remove] : [name] }));
};

const suggestionsOf = ({ view, floating }: LinkBox, typed: string): HTMLElement[] =>
  (addressOf(typed) === undefined || typed.startsWith("#") ? headingsLike(view, typed.replace("#", "")) : []).map(({ id, words }) =>
    lineButton({
      label: words,
      icon: "contents",
      act: () => {
        floating.hide();
        run(view, linkWords({ href: `#${id}`, words }));
      },
    }),
  );

/** The box asks for an address, or for a heading. */
const askAddress = (box: LinkBox, href: string): void => {
  const { view, floating } = box;
  const isOut = !href.startsWith("#");
  const input = make("input", { attributes: { type: "text", "aria-label": "Address or heading", placeholder: "Paste an address or find a heading", autocomplete: "off", spellcheck: "false", inputmode: "url", value: isOut ? href : "" } });
  const suggestions = make("div", { attributes: { class: "lines" }, children: suggestionsOf(box, input.value) });
  const remove = href === "" ? [] : [iconButton({ label: "Remove link", icon: "unlink", act: () => { floating.hide(); run(view, unlinkWords); } })];
  input.addEventListener("input", () => {
    input.removeAttribute("aria-invalid");
    suggestions.replaceChildren(...suggestionsOf(box, input.value));
  });
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const address = addressOf(input.value);
    const [heading] = suggestions.children;
    if (address !== undefined) {
      floating.hide();
      run(view, linkWords({ href: address, words: input.value.trim() }));
    } else if (heading instanceof HTMLElement) heading.click();
    else input.setAttribute("aria-invalid", "true");
  });
  floating.element.replaceChildren(make("div", { attributes: { class: "tools" }, children: [input, ...remove] }), suggestions);
};

/** Selects all of the link that the caret is in, so that what it links is seen while it is edited. */
const selectLink = (view: EditorView): string => {
  const link = linkAt(view.state);
  if (link === undefined) return "";
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, link.from, link.to)));
  return link.href;
};

const place = ({ view, floating }: LinkBox, { from, to }: { from: number; to: number }): void => {
  floating.show(rectBetween(view.coordsAtPos(from), view.coordsAtPos(to)), "below");
};

const openEditor = (box: LinkBox): void => {
  const { view, floating } = box;
  askAddress(box, selectLink(view));
  place(box, view.state.selection);
  const input = floating.element.querySelector("input");
  input?.focus();
  input?.select();
};

/** The link at the caret, while the person does nothing else. */
const linkShown = (view: EditorView): ReturnType<typeof linkAt> => (view.state.selection.empty && view.hasFocus() ? linkAt(view.state) : undefined);

const updateBox = (box: LinkBox): void => {
  const { view, floating } = box;
  const isEditing = floating.isShown() && floating.element.contains(document.activeElement);
  if (isEditing) return;
  const link = linkShown(view);
  if (link === undefined) {
    floating.hide();
    return;
  }
  showLink(box, link.href);
  place(box, link);
};

/** The link that a click follows: while the document can be edited, only one with Mod does. The press that begins such a click selects nothing. */
const clickedLink = ({ editable }: EditorView, { target, metaKey, ctrlKey }: MouseEvent): string | null | undefined =>
  target instanceof Element && (!editable || metaKey || ctrlKey) ? target.closest("a[href]")?.getAttribute("href") : undefined;

/** Follows the links that are clicked. */
const following = (openLink: OpenLink): { mousedown: (view: EditorView, event: MouseEvent) => boolean; click: (view: EditorView, event: MouseEvent) => boolean } => ({
  mousedown: (view, event) => typeof clickedLink(view, event) === "string",
  click: (view, event) => {
    const href = clickedLink(view, event);
    if (typeof href !== "string") return false;
    event.preventDefault();
    follow(view, { href, openLink });
    return true;
  },
});

/** Shows where the link at the caret goes, and edits links. Mod-K edits one, and Mod-click follows one. */
export const links = (openLink: OpenLink): Plugin =>
  new Plugin({
    key,
    state: { init: () => 0, apply: (transaction, asked) => asked + Number(transaction.getMeta(key) === true) },
    props: {
      handleKeyDown: (view, event) => {
        const isAsking = event.key === "k" && (event.metaKey || event.ctrlKey) && view.editable;
        if (isAsking) editLink(view);
        return isAsking;
      },
      handleDOMEvents: following(openLink),
    },
    view: (view) => {
      const floating = createFloating({ editor: view.dom, attributes: { role: "dialog", "aria-label": "Link" }, leave: () => { view.focus(); } });
      const box: LinkBox = { view, floating, openLink };
      const left = ({ relatedTarget }: FocusEvent): void => {
        if (!(relatedTarget instanceof Node && floating.element.contains(relatedTarget))) floating.hide();
      };
      view.dom.addEventListener("blur", left);
      floating.element.addEventListener("focusout", left);
      return {
        update: (_view, before) => {
          if (key.getState(before) === key.getState(view.state)) updateBox(box);
          else openEditor(box);
        },
        destroy: () => {
          view.dom.removeEventListener("blur", left);
          floating.remove();
        },
      };
    },
  });
