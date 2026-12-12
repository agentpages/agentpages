import { htmlProblem, quoted, type NewContent, type PageContent, type PageInfo, type PagesPublishParams, TOOL_SCHEMAS, TypeInfoSchema } from "@agentpages/protocol";
import { type Context, type Handler, mutation, ok, type Outcome, parsed, refuse } from "../pipeline/index.js";
import type { Agent } from "../access/principal.js";
import type { Reader } from "@agentpages/storage";
import { noVersion, typeNamed } from "../types/absent.js";
import { typeKey } from "../types/keys.js";
import { pagesMeant } from "./absent.js";
import { contentKey, rememberedBy, versionKey } from "./keys.js";
import { currentContent, type Page, savePage, unpublished } from "./records.js";
import { publishablePage } from "./target.js";

type Publishing = Context<PagesPublishParams, Page | null, Agent>;

interface Content {
  kind: string;
  html?: string;
  typeId?: string;
}

/** The type a version is of. An html version is of none, so a page keeps its kind exactly when it keeps this. */
const typeOf = ({ typeId }: Content): string | undefined => typeId;

/** The html of a version. A typed page has none of its own. */
const htmlOf = ({ html = "" }: Content): string => html;

/** The type that a page is to be of, and its version, must exist. */
const typeExists = async (tx: Reader, { content }: PagesPublishParams): Promise<Outcome<unknown>> => {
  if (content.kind === "html") return ok(null);
  const { typeId, typeVersion } = content;
  const type = await typeNamed(tx, typeId);
  if (!type.ok || typeVersion === undefined) return type;
  const { version } = type.value.info;
  return typeVersion > 0 && typeVersion <= version ? type : noVersion(`The type ${typeId}`, { asked: typeVersion, version });
};

const keptKind = (kept: NewContent): string =>
  kept.kind === "html"
    ? 'This page is HTML and stays so: send content { "kind": "html", "html": "…" }, or choose a new pageId for a page of a type.'
    : `This page is of the type ${kept.typeId} and stays so. doc_edit or state_commit change what it holds. To make a page of something else, choose a new pageId.`;

/** Why a version cannot follow the one a page has. */
const stale = async ({ params: { pageId, baseVersion }, principal, target }: Publishing, tx: Reader): Promise<Outcome<never>> => {
  if (target === null) {
    const { hint, ...current } = await pagesMeant(tx, { principal, pageId });
    return refuse({ error: "Conflict", message: `There is no page ${pageId} yet, so its baseVersion must be 0. To change a page you have, send its pageId. ${hint}`, ...current });
  }
  const { version, title } = target.info;
  if (baseVersion === 0) {
    const message = `You have a page ${pageId} already: ${quoted(title)}, at version ${version}. For a new page choose a new pageId, such as ${crypto.randomUUID()}. To change this one, read it with pages_get and make your change in what it has.`;
    return refuse({ error: "Conflict", message });
  }
  const message = `The page is at version ${version}, and your content was made from version ${baseVersion}. Read it with pages_get, make your change in what it has now, then send baseVersion: ${version}.`;
  return refuse({ error: "Conflict", message });
};

/** The content with the version of its type, which is the newest when the request names none. */
const settledContent = async (tx: Reader, content: NewContent): Promise<PageContent> => {
  if (content.kind === "html") return content;
  const { typeId, typeVersion } = content;
  return { ...content, typeVersion: typeVersion ?? parsed(TypeInfoSchema, await tx.get(typeKey(typeId))).version };
};

export const pagesPublish: Handler<PagesPublishParams, PageInfo, Agent> = mutation<PagesPublishParams, Page | null, PageInfo>(TOOL_SCHEMAS.pages_publish, {
  target: publishablePage(typeExists),
  remembers: ({ pageId }) => rememberedBy(pageId),
  limits: ({ content }, { limits }) => htmlProblem({ html: htmlOf(content), limits }),
  run: async (context, tx) => {
    const { params, principal, target, at, deps: { baseUrl, ids } } = context;
    const { pageId, baseVersion } = params;
    const kept = target === null ? params.content : await currentContent(tx, target);
    if (typeOf(kept) !== typeOf(params.content)) return refuse({ error: "InvalidParams", message: keptKind(kept) });
    const before = target?.info ?? unpublished({ baseUrl, pageId, secret: ids.secret() }, at);
    if (baseVersion !== before.version) return stale(context, tx);
    const published = { ...params, version: baseVersion + 1, access: before.access, url: before.url, updatedAt: at };
    const info = parsed(TOOL_SCHEMAS.pages_publish.result, published);
    tx.put(contentKey(info), { ...params, content: await settledContent(tx, params.content) });
    tx.put(versionKey(info), { version: info.version, createdAt: at });
    savePage({ tx, owner: principal.subject, before, info });
    return ok(info);
  },
});
