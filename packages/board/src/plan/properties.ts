import type { BoardKind, BoardProperties, NewBoardElement } from "@agentpages/protocol";
import { EditRefused, type PropertyFault, shown } from "@agentpages/things";
import { propertyFault } from "../elements/rules.js";
import type { BoardElement, BoardEnd, StoredProperties } from "../elements/types.js";
import { named } from "./target.js";

export interface BoardChecks {
  files: Set<string>;
  kinds: Map<string, BoardKind>;
}

const end = (value: NonNullable<BoardProperties["from"]>): BoardEnd => typeof value === "string" ? { element: value } : value;

const checkEnd = ({ kinds }: BoardChecks, [field, value]: [string, BoardEnd]): void => {
  if ("x" in value) return;
  const kind = named(kinds, [field, value.element]);
  if (kind === "group" || kind === "line" || kind === "pen") throw new EditRefused("end_unfit", `${field} received ${value.element} (${kind}). Name a sticky, text, shape or picture.`);
};

const bound = (value: BoardEnd): string | undefined => ("element" in value ? value.element : undefined);

const checkLine = (checks: BoardChecks, { from, to }: StoredProperties): void => {
  if (from === undefined || to === undefined) throw new EditRefused("attribute_missing", `line.${from === undefined ? "from" : "to"} is missing. Give an id or { x, y }.`);
  checkEnd(checks, ["from", from]);
  checkEnd(checks, ["to", to]);
  if ("element" in from && from.element === bound(to)) throw new EditRefused("end_unfit", `from and to both received ${from.element}. Name different elements.`);
};

export const checkFile = ({ files }: BoardChecks, file: string): void => {
  if (!files.has(file)) throw new EditRefused("file_none", `file received ${shown(file)}. Name a file of this page.`);
};

const checkRequired = (checks: BoardChecks, [kind, values]: [BoardKind, StoredProperties]): void => {
  if (kind === "line") checkLine(checks, values);
  if (kind === "pen" && values.points === undefined) throw new EditRefused("attribute_missing", "pen.points is missing. Give steps such as 0,0 4,2.");
  if (kind !== "picture") return;
  if (values.file === undefined) throw new EditRefused("attribute_missing", "picture.file is missing. Give the id of a file of the page.");
  checkFile(checks, values.file);
};

/** What a fault says is allowed. An element that is there has no `at` to set: it is placed. */
const allowedIn = (element: object, { code, allowed }: PropertyFault): string => {
  const isSet = code === "attribute_unknown" && "id" in element;
  return (isSet ? allowed.split(", ").filter((name) => name !== "at").join(", ") : allowed) || "no properties";
};

export const properties = (checks: BoardChecks, [element, writes]: [BoardElement | Pick<NewBoardElement, "kind">, BoardProperties & Pick<NewBoardElement, "at">]): Record<string, unknown> => {
  const { from, to, ...rest } = writes;
  const set = { ...rest, ...(from !== undefined && { from: end(from) }), ...(to !== undefined && { to: end(to) }) };
  checkRequired(checks, [element.kind, { ...element, ...set }]);
  for (const pair of Object.entries(set)) {
    const fault = propertyFault(element.kind, pair);
    if (fault !== undefined) throw new EditRefused(fault.code, `${element.kind}.${fault.property} received ${fault.received}. Allowed: ${allowedIn(element, fault)}.`);
  }
  return set;
};
