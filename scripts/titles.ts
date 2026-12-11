import { readFileSync } from "node:fs";
import { type Argument, type Expression, parseSync, type PropertyKey, Visitor, type VisitorObject } from "oxc-parser";

const textOf = (node: Argument | PropertyKey | undefined): string => {
  if (node?.type === "Literal") return String(node.value);
  return node?.type === "TemplateLiteral" ? (node.quasis[0]?.value.raw ?? "") : "";
};

const isTest = (callee: Expression): boolean => {
  if (callee.type === "Identifier") return callee.name === "test";
  return callee.type === "CallExpression" && callee.callee.type === "MemberExpression" && isTest(callee.callee.object);
};

const collecting = (visitorOf: (titles: string[]) => VisitorObject) => (file: string): string[] => {
  const titles: string[] = [];
  new Visitor(visitorOf(titles)).visit(parseSync(file, readFileSync(file, "utf8")).program);
  return titles;
};

/** The title of every test in a file. One that the file does not spell out is empty. */
export const testTitles = collecting((titles) => ({
  CallExpression: ({ callee, arguments: [title] }) => {
    if (isTest(callee)) titles.push(textOf(title));
  },
}));

/** The titles of the cases of a conformance suite: the keys of an object of functions. */
export const caseTitles = collecting((titles) => ({
  Property: ({ key, value }) => {
    if (key.type === "Literal" && value.type === "ArrowFunctionExpression") titles.push(textOf(key));
  },
}));
