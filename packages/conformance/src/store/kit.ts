import {
  type Answer,
  type Empty,
  type ErrorName,
  type Failure,
  HOST_OPERATION_SCHEMAS,
  type JsonObject,
  type Opened,
  type PageContent,
  type PageInfo,
  type PagesGetResult,
  type PagesListResult,
  type PagesPublishParams,
  type PagesVersionsResult,
  type Schema,
  TOOL_SCHEMAS,
  type TypeInfo,
  type TypesGetResult,
  type TypesGuideResult,
  type TypesListResult,
  type TypesPublishParams,
} from "@agentpages/protocol";
import type { Driver, Viewing } from "../contract.js";

/** What a case found, and what the spec says it must find. */
export interface Check {
  got: unknown;
  want: unknown;
}

/** What a check is when the Store does what the spec says. A check with nothing in it is not one. */
export const met = (check: Check): Check => ({ got: check.want, want: check.want });

export type Cases = Record<string, (driver: Driver) => Promise<Check>>;

/** A tool, with the schema of its result. */
export interface Tool<R> {
  name: string;
  result: Schema<R>;
}

const tool = <R>(name: string, { result }: { result: Schema<R> }): Tool<R> => ({ name, result });

export const PUBLISH: Tool<PageInfo> = tool("pages_publish", TOOL_SCHEMAS.pages_publish);
export const GET: Tool<PagesGetResult> = tool("pages_get", TOOL_SCHEMAS.pages_get);
export const LIST: Tool<PagesListResult> = tool("pages_list", TOOL_SCHEMAS.pages_list);
export const VERSIONS: Tool<PagesVersionsResult> = tool("pages_versions", TOOL_SCHEMAS.pages_versions);
export const SET_ACCESS: Tool<PageInfo> = tool("pages_set_access", TOOL_SCHEMAS.pages_set_access);
export const DELETE: Tool<Empty> = tool("pages_delete", TOOL_SCHEMAS.pages_delete);
export const TYPE_PUBLISH: Tool<TypeInfo> = tool("types_publish", TOOL_SCHEMAS.types_publish);
export const TYPE_GUIDE: Tool<TypesGuideResult> = tool("types_guide", TOOL_SCHEMAS.types_guide);
export const TYPE_GET: Tool<TypesGetResult> = tool("types_get", TOOL_SCHEMAS.types_get);
export const TYPE_LIST: Tool<TypesListResult> = tool("types_list", TOOL_SCHEMAS.types_list);

/** An answer of any kind, with what the other kinds carry left out. */
export interface Loose {
  kind: string;
  result?: unknown;
  failure?: Failure;
}

/**
 * The result of an answer, typed by the schema it must match, with every field the answer carried: a case that spells
 * out what it wants sees a field the spec does not know. An answer that failed gives its failure instead.
 */
export const resultIn = <R>(schema: Schema<R>, answer: Answer): R => {
  const { result, failure }: Loose = answer;
  const verdict: { value?: R; issues?: unknown } = schema["~standard"].validate(result);
  return Object.assign({}, failure, verdict.value, result);
};

/** The error an answer failed with. Nothing when the failure does not say what was wrong. */
export const errorIn = (answer: Answer): string => {
  const { failure }: Loose = answer;
  const { error, message } = Object.assign({}, failure);
  return error.repeat(Math.sign(message.length));
};

export interface Session {
  /** The result of a tool call. */
  ok: <R>(tool: Tool<R>, input: unknown) => Promise<R>;
  /** The error of a tool call. */
  fails: (tool: Tool<unknown>, input: unknown) => Promise<string>;
}

/** The subject of agent `n`. */
export const agent = (n: number): string => `agent-${n}`;

export const actingAs = (driver: Driver, subject: string): Session => {
  const call = ({ name }: Tool<unknown>, input: unknown): Promise<Answer> => driver.call({ tool: name, input, subject });
  return {
    ok: async (asked, input) => resultIn(asked.result, await call(asked, input)),
    fails: async (asked, input) => errorIn(await call(asked, input)),
  };
};

/** A viewer with the page link they present. */
export interface Visit extends Viewing {
  url: string;
}

/** The id the suite, acting as a host, chooses for every request. */
export const HOST_REQUEST = "chosen-by-the-host";

/** The link reaches the Store as the input of the request, and nowhere else. */
const opening = (driver: Driver, { url, ...viewer }: Visit): Promise<Answer> =>
  driver.host({ operation: "pages_open", input: { url }, viewer, requestId: HOST_REQUEST });

/** What a viewer gets who opens the link they hold. */
export const opens = async (driver: Driver, visit: Visit): Promise<Opened> =>
  resultIn(HOST_OPERATION_SCHEMAS.pages_open.result, await opening(driver, visit));

export const openFails = async (driver: Driver, visit: Visit): Promise<string> => errorIn(await opening(driver, visit));

/** The requestId of the failure a viewer gets who may not open the link they hold. */
export const refusedOpenId = async (driver: Driver, visit: Visit): Promise<string> => {
  const { failure }: Loose = await opening(driver, visit);
  return Object.assign({}, failure).requestId;
};

/** Agent `n`, signed in and holding a link. */
export const viewer = (n: number, url: string): Visit => ({ subject: agent(n), url });

export const anonymous = (url: string): Visit => ({ url });

const numbered = (n: number): string => String(n).padStart(12, "0");

export const pageId = (n: number): string => `00000000-0000-4000-8000-${numbered(n)}`;

let issued = 0;

/** An `opId` no request used before. */
export const opId = (): string => {
  issued += 1;
  return `11111111-1111-4111-8111-${numbered(issued)}`;
};

/** A text no other number gives. */
export const text = (n: number): string => `Text ${n}`;

export const markup = (n: number): string => `<!doctype html><title>${n}</title>`;

export const html = (n: number): PageContent => ({ kind: "html", html: markup(n) });

/** Html of exactly `bytes` UTF-8 bytes and about half as many characters. */
export const htmlOfBytes = (bytes: number): PageContent => ({ kind: "html", html: ofBytes(bytes) });

/** What a version may carry besides its html. */
export const guards = (n: number): { csp: JsonObject; permissions: JsonObject } => ({
  csp: { connectDomains: [`https://${n}.example`], frameDomains: [] },
  permissions: { camera: {} },
});

/** The params that publish a version of page `n`. */
export const page = (n: number, baseVersion: number): PagesPublishParams => ({
  opId: opId(),
  pageId: pageId(n),
  baseVersion,
  title: text(n),
  content: html(n),
});

/** The params that read page `n`. */
export const reading = (n: number): { pageId: string } => ({ pageId: pageId(n) });

/** The params that read one version of page 1. */
export const versionOf = (version: number): { pageId: string; version: number } => ({ ...reading(1), version });

/** The params that delete page `n`. */
export const deleting = (n: number): { opId: string; pageId: string } => ({ opId: opId(), ...reading(n) });

export const PRIVATE = "private";
export const LINK_READ = "link-read";
export const LINK_WRITE = "link-write";

/** The params that set the access of page `n`. */
export const sharing = (n: number, access: unknown): { opId: string; pageId: string; access: unknown } => ({
  ...deleting(n),
  access,
});

export const typeId = (n: number): string => `type-${n}`;

/** The params that publish a version of type `n`, which declares nothing. */
export const type = (n: number, baseVersion: number): TypesPublishParams => ({
  opId: opId(),
  typeId: typeId(n),
  baseVersion,
  title: text(n),
  description: text(n),
  guides: { filling: text(n) },
  collections: {},
  exports: {},
  content: { html: markup(n) },
});

/** A collection whose documents match `schema`. */
export const collection = (schema: unknown): { schema: unknown } => ({ schema });

/** The params that read type `n`. */
export const readingType = (n: number): { typeId: string } => ({ typeId: typeId(n) });

/** The content of a page of type `n`. */
export const typed = (n: number, typeVersion: number): PageContent => ({ kind: "type", typeId: typeId(n), typeVersion });

/** Publishes page `n` of agent 1 and gives it this access. It returns the link of the page. */
export const linkOf = async (driver: Driver, [n, access]: [number, string]): Promise<string> => {
  const alice = actingAs(driver, agent(1));
  await alice.ok(PUBLISH, page(n, 0));
  return (await alice.ok(SET_ACCESS, sharing(n, access))).url;
};

/** `params` of a request with another `opId`, or without one. */
export const sentAs = (params: object, id?: string): unknown => ({ ...params, opId: id });

/** `params` of a request with another title. */
export const titled = (params: object, title: string): unknown => ({ ...params, title });

/** `params` with one field given another value. */
export const having = (params: object, [name, value]: [string, unknown]): unknown => ({ ...params, [name]: value });

export interface OwnedPage {
  alice: Session;
  published: PageInfo;
}

/** Agent 1, with the first version of page 1 published. */
export const withPage = async (driver: Driver): Promise<OwnedPage> => {
  const alice = actingAs(driver, agent(1));
  return { alice, published: await alice.ok(PUBLISH, page(1, 0)) };
};

const SECOND = 1000;

/** Lets a second pass, so that what happens next has a later time. */
export const tick = (driver: Driver): void => {
  driver.advance(SECOND);
};

/** Runs `each` for one item after the other. */
export const inTurn = <T>(items: readonly T[], each: (item: T) => Promise<unknown>): Promise<unknown> =>
  items.reduce<Promise<unknown>>((before, item) => before.then(() => each(item)), Promise.resolve());

/** Agent 1, with the first `count` versions of page 1 published. */
export const withVersions = async (driver: Driver, count: number): Promise<Session> => {
  const alice = actingAs(driver, agent(1));
  const bases = Array.from({ length: count }, (_, baseVersion) => baseVersion);
  await inTurn(bases, (baseVersion) => alice.ok(PUBLISH, page(1, baseVersion)));
  return alice;
};

/** An object with one text, whose JSON has exactly `bytes` UTF-8 bytes. */
export const objectOfBytes = (bytes: number): { description: string } => {
  const empty = new TextEncoder().encode(JSON.stringify({ description: "" })).length;
  return { description: ofBytes(bytes - empty) };
};

interface Paged {
  limit: number;
  cursor?: string | undefined;
}

/** The first three pages of a list, two items at a time. */
export const inPagesOfTwo = async <R extends { nextCursor?: string }>(fetch: (paging: Paged) => Promise<R>): Promise<[R, R, R]> => {
  const first = await fetch({ limit: 2 });
  const second = await fetch({ limit: 2, cursor: first.nextCursor });
  const third = await fetch({ limit: 2, cursor: second.nextCursor });
  return [first, second, third];
};

/** A string of exactly `bytes` UTF-8 bytes and about half as many characters. */
export const ofBytes = (bytes: number): string => `${"é".repeat(Math.floor(bytes / 2))}${"a".repeat(bytes % 2)}`;

/** As many characters as `count`. */
export const ofLength = (count: number): string => String(1).repeat(count);

export const timeOf = (timestamp: string): number => Date.parse(timestamp);

const UINT32 = 4_294_967_296;

/**
 * Numbers from 0 up to 1 that look random, and are the same every time for the same `seed`. It is mulberry32, so
 * that what a seed generates depends on no library.
 */
export const rng = (seed: number): (() => number) => {
  const state = { a: seed };
  return () => {
    state.a = (state.a + 0x6d_2b_79_f5) >>> 0;
    const mixed = Math.imul(state.a ^ (state.a >>> 15), 1 | state.a);
    const again = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((again ^ (again >>> 14)) >>> 0) / UINT32;
  };
};

/** One of `items`, each as likely as the next: the first of those from a place that `next` chooses. */
export const pick = <T>(next: () => number, items: readonly T[]): T =>
  items.slice(Math.floor(next() * items.length)).reduce((first) => first);

/** `count` times the same error. */
export const times = (count: number, error: ErrorName): ErrorName[] => Array.from({ length: count }, () => error);
