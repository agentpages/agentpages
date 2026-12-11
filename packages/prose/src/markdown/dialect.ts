import type { Nodes, Root } from "mdast";
import { type CompileContext, type Extension, fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown, gfmToMarkdown } from "mdast-util-gfm";
import { directiveFromMarkdown, directiveToMarkdown } from "mdast-util-directive";
import { type Handle as Printer, type Options, toMarkdown } from "mdast-util-to-markdown";
import { directive } from "micromark-extension-directive";
import { gfm } from "micromark-extension-gfm";

/** Markdown as a tree, and what the tree does not say of it. */
export interface Parsed {
  tree: Root;
  /** How far to the right each list starts. */
  columns: ReadonlyMap<unknown, number>;
  /** How each directive was written. */
  directives: ReadonlyMap<unknown, string>;
  /** The last code fence was never closed. */
  isCut: boolean;
}

export type { Printer };

type Reading = (this: CompileContext, token: Parameters<CompileContext["enter"]>[1]) => undefined;

/** Text is not code for being indented, nor a heading for being underlined: agents mean neither. Check boxes are read in `parse.ts`. */
const SYNTAX = [gfm({ singleTilde: false }), { flow: directive().flow ?? {} }, { disable: { null: ["codeIndented", "setextUnderline", "tasklistCheck"] } }];

const TREE: Extension[] = [...gfmFromMarkdown().map((extension) => Object.assign(extension, { transforms: [] })), directiveFromMarkdown()];

export const parse = (markdown: string): Parsed => {
  const columns = new Map<unknown, number>();
  const directives = new Map<unknown, string>();
  let fences = 0;
  const listEnds: Reading = function listEnds(token) {
    columns.set(this.stack.at(-1), token.start.column);
    this.exit(token);
  };
  const directiveEnds: Reading = function directiveEnds(token) {
    directives.set(this.stack.at(-1), this.sliceSerialize(token));
    this.exit(token);
  };
  const watch: Extension = {
    enter: {
      codeFencedFence: () => {
        fences += 1;
      },
    },
    exit: { listOrdered: listEnds, listUnordered: listEnds, directiveLeaf: directiveEnds },
  };
  const tree = fromMarkdown(markdown, { extensions: SYNTAX, mdastExtensions: [...TREE, watch] });
  return { tree, columns, directives, isCut: fences % 2 === 1 };
};

const STYLE: Options = {
  bullet: "-",
  rule: "-",
  listItemIndent: "one",
  resourceLink: true,
  extensions: [gfmToMarkdown(), directiveToMarkdown()],
};

export const print = (node: Nodes, handlers: Record<string, Printer> = {}): string =>
  toMarkdown(node, { ...STYLE, handlers }).trimEnd();
