import { NodeSelection } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import { writeIn } from "../support/body.ts";
import { box, type Editor, mounted, others, refused, reset } from "../support/doc-editor.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

const ADDRESS = "https://example.test/a?b";

/** The editor of a paragraph with a link that a person may edit. */
const editable = (): Editor => {
  const editor = mounted();
  reset(editor);
  others(editor, (body) => { writeIn(body, ["a1", { text: "this", link: ADDRESS }]); });
  return editor;
};

/** The same, once the person may no longer write. */
const readOnly = async (): Promise<Editor> => {
  const editor = editable();
  editor.view.dispatch(editor.view.state.tr.insertText("!", 1));
  await refused(editor, "Forbidden");
  return editor;
};

const linkIn = (editor: Editor): HTMLAnchorElement => {
  const link = box(editor).querySelector("a");
  if (link === null) throw new Error("There is no link.");
  return link;
};

/** Does something to an element with the mouse. Returns whether the editor kept the browser from doing what it would. */
const mouse = (element: Element, [type, held]: [string, MouseEventInit]): boolean =>
  !element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...held }));

test.each<[string, MouseEventInit]>([["Meta", { metaKey: true }], ["Ctrl", { ctrlKey: true }]])("[EXT-9] a click with %s opens a link of a document that can be edited", (_key, held) => {
  const editor = editable();

  expect(mouse(linkIn(editor), ["click", held])).toBe(true);
  expect(editor.links).toStrictEqual([ADDRESS]);
});

test.each<[string, MouseEventInit]>([["click", {}], ["click", { shiftKey: true }], ["click", { altKey: true }], ["mouseover", { metaKey: true }]])(
  "[EXT-9] a %s with %j opens no link of a document that can be edited",
  (type, held) => {
    const editor = editable();

    expect(mouse(linkIn(editor), [type, held])).toBe(false);
    expect(editor.links).toStrictEqual([]);
  },
);

test("[EXT-9] a click opens a link of a document that can only be read", async () => {
  const editor = await readOnly();

  expect(mouse(linkIn(editor), ["click", {}])).toBe(true);
  expect(editor.links).toStrictEqual([ADDRESS]);
});

test("[EXT-9] a click beside a link opens nothing", async () => {
  const editor = await readOnly();

  expect(mouse(box(editor), ["click", { metaKey: true }])).toBe(false);
  expect(editor.links).toStrictEqual([]);
});

test.each([
  ["MacIntel", "⌘"],
  ["iPad", "⌘"],
  ["Win32", "Ctrl"],
])("[EXT-9] on %s the title of a link has its address, and how to open it: with %s while editing", async (platform, key) => {
  vi.stubGlobal("navigator", { platform });
  const editor = editable();
  const editing = linkIn(editor).title;
  editor.view.dispatch(editor.view.state.tr.insertText("!", 1));
  await refused(editor, "Forbidden");

  expect([editing, linkIn(editor).title]).toStrictEqual([`${ADDRESS}\n${key}-click to open`, `${ADDRESS}\nClick to open`]);
});

test("[EXT-9] a link never takes the place of the document", () => {
  const { href, target, rel, textContent } = linkIn(editable());

  expect({ href, target, rel, textContent }).toStrictEqual({ href: ADDRESS, target: "_blank", rel: "noopener noreferrer", textContent: "this" });
});

test("[EXT-9] a click that opens a link does not select the block, which the next key would replace, and one beside a link does", () => {
  const editor = editable();
  vi.stubGlobal("document", Object.assign(document, { elementFromPoint: () => linkIn(editor) }));
  const held = { metaKey: true, ctrlKey: true };
  const selectsBlock = (element: Element): boolean => {
    mouse(element, ["mousedown", held]);
    mouse(element, ["mouseup", held]);
    return editor.view.state.selection instanceof NodeSelection;
  };

  expect([selectsBlock(linkIn(editor)), selectsBlock(box(editor))]).toStrictEqual([false, true]);
});
