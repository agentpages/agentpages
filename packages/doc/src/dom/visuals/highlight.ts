import type { Node } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { isCode } from "../schema/blocks.js";

/** How the words of one family of languages are told apart. */
interface Grammar {
  pattern: RegExp;
  keywords: ReadonlySet<string>;
}

const STRINGS = String.raw`"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'`;
const NUMBER = String.raw`\b(?:0x[\da-fA-F]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)\b`;
const WORD = String.raw`[A-Za-z_$][\w$]*`;

const grammar = ({ comments, strings = STRINGS, words }: { comments: string; strings?: string; words: string }): Grammar => ({
  pattern: new RegExp(`(?<comment>${comments})|(?<string>${strings})|(?<number>${NUMBER})|(?<word>${WORD})`, "gu"),
  keywords: new Set(words.split(" ")),
});

const C_LIKE = grammar({
  comments: String.raw`\/\/[^\n]*|\/\*[\s\S]*?\*\/`,
  strings: `${STRINGS}|\`(?:[^\`\\\\]|\\\\.)*\``,
  words:
    "abstract as async await break case catch class const continue default defer delete do else enum export extends false final finally fn for from func function go if impl implements import in instanceof interface let match mod mut namespace new null nil package private protected pub public return self static struct super switch this throw throws trait true try type typeof undefined use var void where while yield int float double char bool boolean string long short unsigned",
});

const HASHED = grammar({
  comments: "#[^\\n]*",
  words: "and as assert async await break case class def del do done elif else end esac except false False fi finally for from function if import in is lambda let local module nonlocal not None null or pass raise require return then true True try until while with yield echo export",
});

const SQL = grammar({ comments: "--[^\\n]*", words: "select from where and or not insert into values update set delete create table join left right inner outer on group by order having limit as null is in like distinct union all case when then else end" });

const JSON_LIKE = grammar({ comments: "(?!)", words: "true false null" });

const TAGS: Grammar = { pattern: /(?<comment><!--[\s\S]*?-->)|(?<word><\/?[\w:-]+|\/?>)|(?<string>"[^"]*"|'[^']*')/gu, keywords: new Set() };

const TEX: Grammar = { pattern: /(?<comment>%[^\n]*)|(?<word>\\[A-Za-z]+)|(?<number>\b\d+(?:\.\d+)?\b)/gu, keywords: new Set() };

const GRAMMARS: Record<string, Grammar> = {
  ...Object.fromEntries("js javascript jsx ts typescript tsx java c cpp c++ cs csharp go rust rs swift kotlin php scala dart".split(" ").map((name) => [name, C_LIKE])),
  ...Object.fromEntries("python py ruby rb bash sh shell zsh yaml yml toml".split(" ").map((name) => [name, HASHED])),
  ...Object.fromEntries("html xml svg".split(" ").map((name) => [name, TAGS])),
  sql: SQL,
  json: JSON_LIKE,
  chart: JSON_LIKE,
  css: grammar({ comments: String.raw`\/\*[\s\S]*?\*\/`, words: "important" }),
  latex: TEX,
};

/** The names of the languages that are highlighted. */
export const HIGHLIGHTED: readonly string[] = Object.keys(GRAMMARS);

const kindOf = (groups: Record<string, string | undefined>, keywords: ReadonlySet<string>): string | undefined => {
  const [kind] = Object.entries(groups).find(([, text]) => text !== undefined) ?? [];
  if (kind !== "word") return kind;
  return keywords.size === 0 || keywords.has(String(groups.word)) || keywords.has(String(groups.word).toLowerCase()) ? "keyword" : undefined;
};

/** The words of some code that look different: comments, strings, numbers and keywords, where they are in it. */
export const tokensOf = (code: string, language: string): { from: number; to: number; kind: string }[] => {
  const found = GRAMMARS[language.toLowerCase()];
  if (found === undefined) return [];
  return [...code.matchAll(found.pattern)].flatMap(({ index, 0: text, groups = {} }) => {
    const kind = kindOf(groups, found.keywords);
    return kind === undefined ? [] : [{ from: index, to: index + text.length, kind }];
  });
};

const decorationsOf = (doc: Node): DecorationSet => {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!isCode(node)) return node.type.name !== "textblock";
    for (const { from, to, kind } of tokensOf(node.textContent, String(node.attrs.language))) decorations.push(Decoration.inline(pos + 1 + from, pos + 1 + to, { class: `tk-${kind}` }));
    return false;
  });
  return DecorationSet.create(doc, decorations);
};

const key = new PluginKey<DecorationSet>("highlight");

/** Colours the words of code in a language it knows. */
export const highlight = (): Plugin =>
  new Plugin<DecorationSet>({
    key,
    state: {
      init: (_config, { doc }) => decorationsOf(doc),
      apply: (transaction, before) => (transaction.docChanged ? decorationsOf(transaction.doc) : before),
    },
    props: { decorations: (state) => key.getState(state) },
  });
