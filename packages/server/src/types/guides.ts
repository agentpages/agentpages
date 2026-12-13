import { TOOL_SCHEMAS, type TypesGetResult, TypeInfoSchema } from "@agentpages/protocol";
import type { Reader, Tx } from "@agentpages/storage";
import type { Principal } from "../access/principal.js";
import { currentContent, type Page } from "../pages/records.js";
import { type Context, type Outcome, parsed, refuse } from "../pipeline/index.js";
import { typeKey, typeVersionKey } from "./keys.js";

type Teaching = Pick<TypesGetResult, "typeId" | "topics" | "guides">;

/** What the current version of a type teaches. */
export const teachingOf = async (tx: Reader, typeId: string): Promise<Teaching> => {
  const { version } = parsed(TypeInfoSchema, await tx.get(typeKey(typeId)));
  return parsed(TOOL_SCHEMAS.types_get.result, await tx.get(typeVersionKey({ typeId, typeVersion: version })));
};

/** What the type of a page teaches. Only a page of a type has rules with a code. */
const teachingOn = async (tx: Reader, page: Page): Promise<Teaching> => {
  const { typeId }: { kind: string; typeId?: string } = await currentContent(tx, page);
  return teachingOf(tx, String(typeId));
};

const IN_BACKQUOTES = /(?<!`)`([^`]+)`(?!`)/gu;

const quotes = (text: string, code: string): boolean => [...text.matchAll(IN_BACKQUOTES)].some(([, quoted]) => quoted === code);

/** Section 6 of the spec: a request on a page whose refusals name the topic that teaches the rule they are about. */
export const taught =
  <P, R, Who extends Principal>(run: (context: Context<P, Page, Who>, tx: Tx) => Promise<Outcome<R>>): typeof run =>
  async (context, tx) => {
    const outcome = await run(context, tx);
    if (outcome.ok || outcome.refusal.code === undefined) return outcome;
    const { code } = outcome.refusal;
    const { typeId, topics, guides } = await teachingOn(tx, context.target);
    const topic = topics.find((name) => quotes(String(guides[name]), code));
    if (topic === undefined) return outcome;
    const message = `${outcome.refusal.message}\ntypes_guide { "typeId": "${typeId}", "topics": ["${topic}"] } teaches this.`;
    return refuse({ ...outcome.refusal, message, topic });
  };
