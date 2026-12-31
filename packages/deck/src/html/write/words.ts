import type { Style, StyleName } from "../../properties/styles.js";
import type { SlideWords } from "../content.js";
import { DECORATION } from "../decoration.js";
import { escaped } from "./escape.js";
import { type Attributes, element, styleText } from "./tags.js";

type Mark = Exclude<keyof SlideWords, "text" | "look">;

/** The marks of words, from the outer one to the inner. */
const MARKS: readonly Mark[] = ["href", "bold", "italic", "underline", "strike", "code", "script"];

const TAGS: Readonly<Record<Mark, string>> = { href: "a", bold: "b", italic: "i", underline: "u", strike: "s", code: "code", script: "sup" };

/** Runs that stand together and have the same of one mark. */
interface Group {
  said: SlideWords[Mark];
  runs: [SlideWords, ...SlideWords[]];
}

const groupedBy = (mark: Mark, runs: readonly SlideWords[]): Group[] => {
  const groups: Group[] = [];
  for (const run of runs) {
    const last = groups.at(-1);
    if (last !== undefined && last.said === run[mark]) last.runs.push(run);
    else groups.push({ said: run[mark], runs: [run] });
  }
  return groups;
};

export const isPreLook = (look: Style | undefined): boolean => look?.["white-space"]?.startsWith("pre") === true;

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

/** What the line under a link has from the link itself, and from no words in it. */
const OF_LINE: readonly StyleName[] = ["color", ...DECORATION];

/** What all the words of a link say of the line under them. A raised word has a size of its own. */
const lineUnder = (runs: Group["runs"]): Style => {
  const names = runs.some(({ script }) => script !== undefined) ? OF_LINE : [...OF_LINE, "font-size" as const];
  return Object.fromEntries(Object.entries(runs[0].look ?? {}).filter(([name, value]) => names.some((one) => one === name && runs.every(({ look }) => look?.[one] === value))));
};

/** What the tag of a mark says of the look of the words in it: all of it, when nothing else does. */
const lookOn = ([first, ...more]: Group["runs"], { mark, rest }: { mark: Mark; rest: readonly Mark[] }): Style => {
  if (more.length === 0 && !isMarked(first, rest)) return first.look ?? {};
  return mark === "href" ? lineUnder([first, ...more]) : {};
};

const marked = (runs: readonly SlideWords[], { marks, isPre }: { marks: readonly Mark[]; isPre: boolean }): string => {
  const [mark, ...rest] = marks;
  if (mark === undefined) return runs.map((run) => bare(run, isPre)).join("");
  return groupedBy(mark, runs)
    .map((group) => wrapped(group, { mark, rest, isPre }))
    .join("");
};

/** Some words in the tag of a mark, if they have it. The innermost tag says what they look like. */
const wrapped = ({ said, runs }: Group, { mark, rest, isPre }: { mark: Mark; rest: readonly Mark[]; isPre: boolean }): string => {
  if (said === undefined) return marked(runs, { marks: rest, isPre });
  const look = lookOn(runs, { mark, rest });
  const inner = marked(without(look, runs), { marks: rest, isPre: isPre || isPreLook(look) });
  const attributes: Attributes = { ...(mark === "href" && { href: String(said) }), style: styleText(look) };
  return element(said === "sub" ? "sub" : TAGS[mark], { attributes, inner });
};

/** HTML shows no break that nothing follows, so the last one needs another after it. */
const withLastBreak = (runs: readonly SlideWords[]): readonly SlideWords[] => {
  const last = runs.at(-1);
  return last?.text.endsWith("\n") === true ? [...runs.slice(0, -1), { ...last, text: `${last.text}\n` }] : runs;
};

/** Words as HTML. Where each space counts, a break is a new line. */
export const wordsHtml = (runs: readonly SlideWords[], { isPre = false }: { isPre?: boolean } = {}): string => marked(withLastBreak(runs), { marks: MARKS, isPre });
