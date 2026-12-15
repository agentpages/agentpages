import { TextSelection } from "prosemirror-state";
import { expect, onTestFinished, test, vi } from "vitest";
import * as Y from "yjs";
import { attrsOf, box, editing, type Editor, mounted, page, paste, savedIn, selectBlock, spansOf, type } from "../support/doc-editor.ts";

const pastedMarks = (html: string): unknown[] => {
  const editor = editing(["x", "|"]);
  paste(editor, { html: `<p>${html}</p>` });
  return editor.view.state.doc.child(1).children.map(({ text, marks }) =>
    [text].concat(marks.map(({ type: markType, attrs }) => `${markType.name}:${String(attrs.color ?? "")}`)),
  );
};

const htmlEl = ({ element }: Editor, selector: string): HTMLElement => {
  const found = element.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`Missing ${selector}`);
  return found;
};

const openStates = ({ element }: Editor): (string | undefined)[] =>
  [...element.querySelectorAll<HTMLElement>("[data-kind=toggle]")].map((el) => el.dataset.open);

const fireClick = (target: Node | null | undefined): boolean => {
  if (target === null || target === undefined) throw new Error("Missing click target.");
  return target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
};

test("[DOC-9] pasting preserves center and right alignment and ignores left or unknown", () => {
  const editor = editing(["x", "|"]);
  paste(editor, {
    html: '<p data-align="center">a</p><p style="text-align: right">b</p><p style="text-align: left">c</p><p data-align="left">d</p><p style="text-align: bogus">e</p>',
  });

  expect([1, 2, 3, 4, 5].map((at) => attrsOf(editor, at).align)).toStrictEqual(["center", "right", null, null, null]);
});

test("[DOC-4] [DOC-5] [DOC-21] pasting preserves highlight, text color, and footnote references", () => {
  expect(pastedMarks("<mark>a</mark>")).toStrictEqual([["a", "highlight:yellow"]]);
  expect(pastedMarks('<mark data-color="red">a</mark>')).toStrictEqual([["a", "highlight:red"]]);
  expect(pastedMarks('<mark data-color="bogus">a</mark>')).toStrictEqual([["a", "highlight:yellow"]]);
  expect(pastedMarks('<span data-color="blue">a</span>')).toStrictEqual([["a", "color:blue"]]);
  expect(pastedMarks('<span data-color="bogus">a</span>')).toStrictEqual([["a"]]);

  const editor = editing(["x", "|"]);
  paste(editor, { html: '<p>a<sup data-note="b9">1</sup></p>' });
  const atom = editor.view.state.doc.child(1).child(1);

  expect([atom.type.name, atom.attrs.note]).toStrictEqual(["footnote", "b9"]);
});

test("[DOC-26] pasting HTML alongside tabbed plain text pastes the HTML rather than a table", () => {
  const editor = editing(["|"]);
  paste(editor, { html: "<p>kept</p>", text: "a\tb\nc\td" });

  expect(page(editor)).toStrictEqual(["kept|"]);
  expect(editor.view.state.doc.child(0).type.name).toBe("textblock");
});

test("[DOC-4] [DOC-5] [DOC-9] [DOC-17] [DOC-20] [DOC-21] DOM output carries alignment, color, and aria labels", () => {
  const editor = editing(["v Toggle", "  body", "[toc]", "^ Note", "|a"]);
  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(editor.view.state.doc.content.size - 3, "align", "center"));
  paste(editor, { html: '<p><mark data-color="red">hi</mark><span data-color="blue">lo</span><sup data-note="b4">1</sup></p>' });

  const arrow = htmlEl(editor, ".arrow");
  const back = htmlEl(editor, ".back");
  const nav = htmlEl(editor, "nav");
  const blocks = [...box(editor).querySelectorAll<HTMLElement>(":scope > [data-block]")];

  expect([arrow.getAttribute("aria-label"), back.getAttribute("role"), back.getAttribute("aria-label")]).toStrictEqual(["Open or close", "link", "Back to the text"]);
  expect([nav.dataset.kind, nav.getAttribute("aria-label")]).toStrictEqual(["contents", "Table of contents"]);
  expect([htmlEl(editor, "mark").dataset.color, htmlEl(editor, "span[data-color]").dataset.color, htmlEl(editor, "sup").dataset.note]).toStrictEqual(["red", "blue", "b4"]);
  expect([blocks[0]?.dataset.align, blocks[4]?.dataset.align]).toStrictEqual([undefined, "center"]);
});

test("[DOC-21] footnotes decorate on initial load, skip non-footnotes, and ignore dangling references", () => {
  const editor = editing(["a|", "^ Valid"]);
  paste(editor, { html: '<p><sup data-note="missing">1</sup><sup data-note="b2">2</sup></p>' });
  savedIn(editor);
  const fresh = mounted();
  fresh.follower().reset(Y.encodeStateAsUpdate(editor.stored));
  fresh.follower().current(true);
  const numbers = [...fresh.element.querySelectorAll<HTMLElement>(".number, [data-kind=footnote]")].map(({ style }) => style.getPropertyValue("--number"));
  const plainStyle = box(fresh).children[0]?.getAttribute("style");

  expect(numbers).toStrictEqual(['"–"', '"1"', '"1"']);
  expect(plainStyle).toBeNull();
});

test("[DOC-20] table of contents populates on mount, excludes empty headings and title H1, and preserves unchanged links", async () => {
  const editor = editing(["# Title", "[toc]", "## ", "# Second", "## Third", "#### Fourth", "body|"]);
  const linksBefore = [...editor.element.querySelectorAll("nav a")];
  const firstLink = linksBefore[0];
  await type(editor, "!");
  const linksAfter = [...editor.element.querySelectorAll("nav a")];

  expect(linksBefore.map(({ textContent }) => textContent)).toStrictEqual(["Second", "Third"]);
  expect(linksAfter[0]).toBe(firstLink);

  const thirdPos = editor.view.state.doc.children.slice(0, 4).reduce((sum, { nodeSize }) => sum + nodeSize, 0);
  editor.view.dispatch(editor.view.state.tr.delete(thirdPos, thirdPos + editor.view.state.doc.child(4).nodeSize));
  expect([...editor.element.querySelectorAll("nav a")].map(({ textContent }) => textContent)).toStrictEqual(["Second"]);

  const h2First = editing(["## Lead", "[toc]"]);
  expect([...h2First.element.querySelectorAll("nav a")].map(({ textContent }) => textContent)).toStrictEqual(["Lead"]);
});

test("[DOC-21] [DOC-20] [DOC-17] clicks jump between footnotes, jump from TOC revealing nested toggles, and ignore non-interactive targets", () => {
  const scroll = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  onTestFinished(() => { scroll.mockRestore(); });
  const editor = editing(["a|", "v Outer", "  v Inner", "    ## Target", "[toc]", "^ Note", "^ Unreferenced"]);
  paste(editor, { html: '<p><sup data-note="b6">1</sup><sup data-note="none">2</sup></p>' });
  const [validSup, missingSup] = [...editor.element.querySelectorAll("sup")];
  const [validBack, unusedBack] = [...editor.element.querySelectorAll(".back")];

  fireClick(validSup);
  expect(scroll).toHaveBeenLastCalledWith({ behavior: "smooth", block: "start" });

  scroll.mockClear();
  fireClick(missingSup);
  expect(scroll).not.toHaveBeenCalled();

  fireClick(validBack);
  expect(scroll).toHaveBeenLastCalledWith({ behavior: "smooth", block: "center" });

  scroll.mockClear();
  fireClick(unusedBack);
  expect(scroll).not.toHaveBeenCalled();

  fireClick(editor.element.querySelector(".arrow"));
  scroll.mockClear();
  const tocLink = editor.element.querySelector("nav a");
  const prevented = tocLink?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));

  expect(prevented).toBe(false);
  expect(openStates(editor)).toStrictEqual(["true", "true"]);
  expect(scroll).toHaveBeenCalledTimes(1);
  expect(scroll).toHaveBeenLastCalledWith({ behavior: "smooth", block: "start" });
  expect(fireClick(box(editor).firstChild?.firstChild)).toBe(true);

  const linked = editing(["|"]);
  paste(linked, { html: '<p><a href="https://example.com">go</a></p>' });
  const anchor = linked.element.querySelector("a");
  anchor?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));
  expect(linked.links).toStrictEqual(["https://example.com"]);
});

test("[DOC-17] toggles keep other open toggles, move caret out on close, and ignore NodeSelection", async () => {
  const editor = editing(["before|", "v First", "  inside1", "  ---", "v Second", "  inside2"]);
  const [firstArrow, secondArrow] = [...editor.element.querySelectorAll(".arrow")];
  fireClick(firstArrow);
  await type(editor, "x");
  expect(openStates(editor)[0]).toBe("true");

  const insideSecond = editor.view.state.doc.content.size - 3;
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, insideSecond)));
  expect(openStates(editor)).toStrictEqual(["true", "true"]);

  fireClick(firstArrow);
  expect(page(editor)[5]).toBe("  insid|e2");

  fireClick(secondArrow);
  expect(page(editor)[4]).toBe("v Second|");

  selectBlock(editor, 3);
  expect(openStates(editor)[0]).toBe("false");
  expect(spansOf(editor, 0)).toStrictEqual([["beforex"]]);

  const nested = editing(["v Outer", "  v Inner", "    leaf|"]);
  fireClick(nested.element.querySelector(".arrow"));
  expect(page(nested)[0]).toBe("v Outer|");
});
