import type { DeckCells, DeckQuote } from "@agentpages/protocol";
import { WORD_LOOK } from "../../html/build/marks.js";
import { isOfCell } from "../../html/build/table-report.js";
import { STYLE_NAMES } from "../../html/look/base.js";
import type { StyleName } from "../../properties/styles.js";
import { refusedFor } from "../refused.js";
import type { Bench } from "../targets.js";
import { areCells, cellsIn } from "./cells.js";
import { restyleWords, without } from "./looks.js";
import { rewriteWords } from "./written.js";

type Values = Record<string, string | null>;

/** What of words says what a property says: the property, and a mark that says it too. */
const SAID_AS: Readonly<Partial<Record<string, readonly string[]>>> = { "font-weight": ["font-weight", "bold"], "font-style": ["font-style", "italic"] };

const given = (style: Values): Record<string, string> => Object.fromEntries(Object.entries(style).flatMap(([name, value]) => (value === null ? [] : [[name, value]])));

const mustBeOf = (style: Values, { what, takes }: { what: string; takes: (name: StyleName) => boolean }): void => {
  const names = STYLE_NAMES.filter(takes);
  const unknown = Object.keys(style).find((name) => !names.some((one) => one === name));
  if (unknown !== undefined) throw refusedFor("style_unknown", `style: ${what} no ${unknown}. They take ${names.join(", ")}.`);
};

const styleQuoted = (bench: Bench, { target, style }: { target: DeckQuote; style: Values }): void => {
  mustBeOf(style, { what: "words have", takes: (name) => WORD_LOOK.includes(name) });
  const names = Object.keys(style).flatMap((name) => SAID_AS[name] ?? [name]);
  restyleWords(bench, {
    target,
    restyle: (run) => {
      const kept = without(run, names);
      return { ...kept, look: { ...kept.look, ...given(style) } };
    },
  });
};

const styleCells = (bench: Bench, { target, style }: { target: DeckCells; style: Values }): void => {
  const { draft } = bench;
  mustBeOf(style, { what: "cells have", takes: isOfCell });
  const { slide, rows, cells } = cellsIn(bench, target);
  const starts = rows.map((_, row) => rows.slice(0, row).flat().length);
  const styled = rows.map((line, row) =>
    line.map((cell, col) => (cells.has((starts[row] ?? 0) + col) ? Object.assign({}, cell, { style: given(Object.assign({}, cell.style, style)) }) : cell)),
  );
  const { words } = draft.slide(slide);
  rewriteWords(draft, { slide, element: target.element, held: { ...words, contents: new Map([...words.contents, [target.element, { rows: styled }]]) } });
};

/** Gives quoted words or cells properties, whose values are read as CSS is. */
export const styleWords = (bench: Bench, { target, style, attrs }: { target: DeckQuote | DeckCells; style?: Values; attrs?: Record<string, unknown> }): void => {
  if (attrs !== undefined || style === undefined) throw refusedFor("op_form", "attrs: words and cells have none. Send style, or marks such as bold with the op format.");
  if ("find" in target) styleQuoted(bench, { target, style });
  else styleCells(bench, { target, style });
};

/** Whether what is set is the look of words or of cells. */
export const areWorded = (target: object): target is DeckQuote | DeckCells => "find" in target || areCells(target);
