import type { Style } from "../../properties/styles.js";
import type { SlideWords } from "../content.js";
import { DECORATION } from "../decoration.js";
import { keyOf } from "../look/base.js";
import { escaped } from "./escape.js";
import { type Attributes, element, styleText } from "./tags.js";

type Mark = Exclude<keyof SlideWords, "text" | "look">;

/** The marks of words, from the outer one to the inner. */
const MARKS: readonly Mark[] = ["href", "bold", "italic", "underline", "strike", "code", "script"];

const TAGS: Readonly<Record<Mark, string>> = { href: "a", bold: "b", italic: "i", underline: "u", strike: "s", code: "code", script: "sup" };

const tagOf = (mark: Mark, { script }: SlideWords): string => (mark === "script" && script === "sub" ? "sub" : TAGS[mark]);

const hasSpace = ({ look }: SlideWords): boolean => look?.["margin-left"] !== undefined || look?.["margin-right"] !== undefined;

/** The look that all of some words have, which is then said once around them. */
const commonLook = (runs: readonly SlideWords[]): Style | undefined => {
  const [first, ...more] = runs;
  if (first === undefined || more.some(({ look }) => keyOf(look ?? {}) !== keyOf(first.look ?? {}))) return undefined;
  return more.length > 0 && hasSpace(first) ? undefined : first.look;
};

/** Runs that stand together and have the same of one mark. */
const groupedBy = (mark: Mark, runs: readonly SlideWords[]): SlideWords[][] => {
  const groups: SlideWords[][] = [];
  for (const run of runs) {
    const last = groups.at(-1);
    if (last !== undefined && last[0]?.[mark] === run[mark]) last.push(run);
    else groups.push([run]);
  }
  return groups;
};

const isPreLook = (look: Style | undefined): boolean => look?.["white-space"]?.startsWith("pre") === true;

const isMarked = (run: SlideWords, marks: readonly Mark[]): boolean => marks.some((mark) => run[mark] !== undefined);

const plainText = ({ text }: SlideWords, isPre: boolean): string => (isPre ? escaped(text) : escaped(text).replaceAll("\n", "<br>"));

const bare = (run: SlideWords, isPre: boolean): string => {
  const style = run.look && styleText(run.look);
  const text = plainText(run, isPre || isPreLook(run.look));
  return style === undefined ? text : element("span", { attributes: { style }, inner: text });
};

/** Runs without what is said of their look around them already. */
const without = (said: Style, runs: readonly SlideWords[]): SlideWords[] =>
  runs.map((run) => {
    const look = Object.fromEntries(Object.entries(run.look ?? {}).filter(([name]) => !Object.hasOwn(said, name)));
    return Object.assign({}, run, { look });
  });

/** The line under all the words of a link, which only the link itself can change. */
const lineUnder = (runs: readonly SlideWords[]): Style =>
  Object.fromEntries(
    DECORATION.flatMap((name) => {
      const value = runs[0]?.look?.[name];
      return value !== undefined && runs.every(({ look }) => look?.[name] === value) ? [[name, value]] : [];
    }),
  );

const marked = (runs: readonly SlideWords[], { marks, isPre }: { marks: readonly Mark[]; isPre: boolean }): string => {
  const [mark, ...rest] = marks;
  if (mark === undefined) return runs.map((run) => bare(run, isPre)).join("");
  return groupedBy(mark, runs)
    .map((group) => wrapped(group, { mark, rest, isPre }))
    .join("");
};

/** Some words in the tag of a mark, if they have it. The innermost tag says what they look like. */
const wrapped = (group: readonly SlideWords[], { mark, rest, isPre }: { mark: Mark; rest: readonly Mark[]; isPre: boolean }): string => {
  const [first] = group;
  if (first?.[mark] === undefined) return marked(group, { marks: rest, isPre });
  const common = group.some((run) => isMarked(run, rest)) ? undefined : commonLook(group);
  const look = common ?? (mark === "href" ? lineUnder(group) : {});
  const inner = marked(without(look, group), { marks: rest, isPre: isPre || isPreLook(look) });
  const attributes: Attributes = { ...(mark === "href" && { href: first.href }), style: styleText(look) };
  return element(tagOf(mark, first), { attributes, inner });
};

/** HTML shows no break that nothing follows, so the last one needs another after it. */
const withLastBreak = (runs: readonly SlideWords[]): readonly SlideWords[] => {
  const last = runs.at(-1);
  return last?.text.endsWith("\n") === true ? [...runs.slice(0, -1), { ...last, text: `${last.text}\n` }] : runs;
};

/** Words as HTML. Where each space counts, a break is a new line. */
export const wordsHtml = (runs: readonly SlideWords[], { isPre = false }: { isPre?: boolean } = {}): string => marked(withLastBreak(runs), { marks: MARKS, isPre });
