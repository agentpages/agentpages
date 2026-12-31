import {
  BOARD,
  BODY_PATTERN,
  CapabilitySchema,
  DECK,
  DEFAULT_LIMIT,
  DESCRIPTION_PATTERN,
  DOC_ATTRIBUTE,
  ERROR_NAMES,
  ERRORS,
  EXTENSION_ID,
  type Feature,
  FEATURES,
  HOST_OPERATION_SCHEMAS,
  HOST_OPERATIONS,
  ID_PATTERN,
  isBase64,
  JSONRPC_VERSION,
  MAX_ATTEMPTS,
  MAX_COUNT,
  MAX_DIAGNOSTIC_LENGTH,
  MAX_DIAGNOSTICS,
  MAX_LIMIT,
  MCP_APPS_VERSION,
  METHOD_NOT_FOUND,
  METHOD_PREFIX,
  METHOD_SCHEMAS,
  METHODS,
  NAME_PATTERN,
  NOTIFICATION_SCHEMAS,
  NOTIFICATIONS,
  PAGE_RESOURCE_MIME_TYPE,
  PAGE_RESOURCE_URI_TEMPLATE,
  pageResourceUri,
  PDF_FORMAT,
  PNG_FORMAT,
  PING,
  PROSE,
  PROTOCOL_VERSION,
  RENDER_DEFAULTS,
  MAX_PART_SCALE,
  BLOCK_ATTRIBUTE,
  RETRY_BASE_MS,
  SLIDE,
  SETTLE_QUIET_MS,
  TIMESTAMP_PATTERN,
  TOOL_SCHEMAS,
  TOOL_VISIBILITY,
  TOOLS,
  UI_INITIALIZE,
  UI_INITIALIZED,
  UI_TEARDOWN,
  UUID_PATTERN,
} from "@agentpages/protocol";
import { expect, test } from "vitest";
import { advertised, capabilityExample, errorRows, type Exchange, hostRows, methodRows, notificationRows, numberIn, spec, textIn, toolRows } from "./support/spec.ts";
import { methodToolRows, notificationExample, verdict } from "./support/subjects.ts";

const allTools: Exchange[] = [...toolRows, ...methodToolRows];

/** The feature a method or a tool is named after, if any: `agentpages/<feature>/…` and `<feature>_…`. */
const featureOf = (group = ""): Feature[] => FEATURES.filter((feature) => feature === group);

const destinationOf = (row: Exchange): string => (row.section.includes("Requests to the view") ? "view" : "host");

/** What the spec says of a method: its feature by its group, its direction by its section, and its `opId`. */
const methodsOfSpec: [string, unknown][] = methodRows.map((row) => [
  row.name,
  { feature: featureOf(row.name.split("/")[1])[0] ?? null, to: destinationOf(row), mutates: row.params.includes("opId") },
]);

/** Sections 5.7 to 5.9: the models of live documents that the tools of documents, boards and decks need. */
const MODELS: Record<string, string[]> = { "5.7 Documents": [PROSE], "5.8 Boards": [BOARD], "5.9 Decks": [DECK, SLIDE] };

/** Section 5.5: `pages_render` needs `render`. Section 4.4: files of pages need `files` and `state`, and imports the model `prose` too (FILES-14). */
const NEEDS: Record<string, object> = {
  pages_render: { requires: ["render"] },
  pages_export: { requires: ["state", "files"] },
  doc_import: { requires: ["state", "files"], models: [PROSE] },
};

const neededBy = ({ name, section }: Exchange): object =>
  section in MODELS ? { requires: ["state"], models: MODELS[section] } : (NEEDS[name] ?? { requires: featureOf(name.split("_")[0]) });

const toolsOfSpec: [string, unknown][] = allTools.map((row) => [
  row.name,
  { ...neededBy(row), mutates: row.params.includes("opId") },
]);

test("[PKG-1] the spec is the version the package implements", () => {
  expect(spec).toContain(`Version ${PROTOCOL_VERSION} `);
});

test("[PKG-1] the spec advertises the package's extension, version and features", () => {
  const features = Object.fromEntries(FEATURES.map((feature) => [feature, expect.any(Object) as unknown]));

  expect(advertised).toStrictEqual({
    [EXTENSION_ID]: { version: PROTOCOL_VERSION, limits: expect.any(Object) as unknown, ...features },
  });
});

test("[PKG-1] the spec's example capability is one", () => {
  expect(verdict(CapabilitySchema, capabilityExample)).toBe(true);
});

test("[PKG-1] the registry has exactly the methods of the spec's tables, each with a tag", () => {
  expect(Object.entries(METHODS)).toStrictEqual(methodsOfSpec);
  expect(Object.keys(METHOD_SCHEMAS)).toStrictEqual(Object.keys(METHODS));
  expect(Object.keys(METHODS).filter((name) => !name.startsWith(METHOD_PREFIX))).toStrictEqual([]);
  expect(new Set(methodRows.map((row) => row.tag)).size).toBe(methodRows.length);
});

test("[PKG-1] the registry has exactly the notifications of the spec's example and of its table", () => {
  const presence = notificationRows.map(({ name, to }) => [name, { feature: "presence", to }]);

  expect(notificationExample).toStrictEqual([
    "agentpages/state/committed",
    "agentpages/frames/send",
    "agentpages/frames/receive",
    "agentpages/view/threads",
    "agentpages/comments/compose",
    "agentpages/comments/select",
  ]);
  expect(Object.entries(NOTIFICATIONS)).toStrictEqual([
    ["agentpages/state/committed", { feature: "state", to: "view" }],
    ["agentpages/frames/send", { feature: "frames", to: "host" }],
    ["agentpages/frames/receive", { feature: "frames", to: "view" }],
    ["agentpages/view/threads", { feature: null, to: "view" }],
    ["agentpages/comments/compose", { feature: null, to: "host" }],
    ["agentpages/comments/select", { feature: null, to: "host" }],
    ...presence,
  ]);
  expect(Object.keys(NOTIFICATION_SCHEMAS)).toStrictEqual(Object.keys(NOTIFICATIONS));
});

test("[PKG-1] the registry has exactly the tools of the spec's tables and of its state and files methods", () => {
  expect(new Map(Object.entries(TOOLS))).toStrictEqual(new Map(toolsOfSpec));
  expect(new Set(Object.keys(TOOL_SCHEMAS))).toStrictEqual(new Set(Object.keys(TOOLS)));
  expect(new Set(toolRows.map((row) => row.tag)).size).toBe(toolRows.length);
});

const HOST_SECTIONS = Array.from({ length: 5 }, () => "5.6 Host operations");
const COMMENTS_SECTIONS = Array.from({ length: 4 }, () => "5.4 Comments");

test("[PKG-1] the registry has exactly the host operations of the spec, and only its comments tools are among them", () => {
  const operationsOfSpec = hostRows.map((row) => [row.name, { mutates: row.params.includes("opId") }]);

  const commentsTools = ["comments_start", "comments_reply", "comments_list", "comments_resolve", "comments_reopen", "comments_react"];

  expect(hostRows.map((row) => row.section)).toStrictEqual([...HOST_SECTIONS, ...COMMENTS_SECTIONS]);
  expect(spec).toContain("with `url` in place of `pageId`");
  expect(Object.entries(HOST_OPERATIONS)).toStrictEqual(operationsOfSpec);
  expect(Object.keys(HOST_OPERATION_SCHEMAS)).toStrictEqual(Object.keys(HOST_OPERATIONS));
  expect(Object.keys(HOST_OPERATIONS).filter((name) => name in TOOLS)).toStrictEqual(commentsTools);
  expect(spec).toContain("They are not MCP tools");
});

test("[PKG-1] the errors are exactly the rows of the spec's table", () => {
  const rows = ERROR_NAMES.map((name) => ({ name, ...ERRORS[name], meaning: expect.any(String) as unknown }));

  expect(errorRows).toStrictEqual(rows);
  expect(Object.keys(ERRORS)).toStrictEqual([...ERROR_NAMES]);
  expect(spec).toContain(`JSON-RPC error \`${METHOD_NOT_FOUND}\``);
});

test("[PKG-1] the constants are the ones the spec states", () => {
  const resource = /MCP resource at `([^`]+)`/u.exec(spec)?.[1];

  expect(spec).toContain(`use the prefix \`${METHOD_PREFIX}\``);
  expect(spec).toContain(`\`${DOC_ATTRIBUTE}="<collection>/<id>"\``);
  expect(spec).toContain(`\`${PDF_FORMAT}\` and \`${PNG_FORMAT}\` are kept for files of any page`);
  expect(spec).toContain(`MIME type \`${PAGE_RESOURCE_MIME_TYPE}\``);
  expect(pageResourceUri({ pageId: "{pageId}", version: 7 })).toBe(resource?.replace("{version}", "7"));
  expect(PAGE_RESOURCE_URI_TEMPLATE).toBe(resource);
  expect(spec).toContain(`\`_meta.ui.visibility: ${JSON.stringify(TOOL_VISIBILITY)}\``);
  expect(spec).toContain(`JSON-RPC ${JSONRPC_VERSION} over`);
  expect(spec).toContain(`send \`protocolVersion\` \`${MCP_APPS_VERSION}\``);
  expect(spec).toContain(`| \`${UI_INITIALIZE}\`, \`${UI_INITIALIZED}\`, \`${UI_TEARDOWN}\`,`);
  expect(spec).toContain(`| \`${PING}\` |`);
});

test("[PKG-1] the numbers are the ones the spec states", () => {
  expect(MAX_DIAGNOSTICS).toBe(numberIn(/At most (\d+) diagnostics/u));
  expect(MAX_DIAGNOSTIC_LENGTH).toBe(numberIn(/each string cut to (\d+) characters/u));
  expect(RENDER_DEFAULTS).toStrictEqual({ viewport: { width: numberIn(/`viewport` defaults to (\d+) by/u), height: numberIn(/`viewport` defaults to \d+ by (\d+)/u) }, theme: textIn(/`theme` to `(\w+)`/u), y: numberIn(/`y` to (\d+)/u) });
  expect(MAX_PART_SCALE).toBe(numberIn(/at most (\d+) times its size/u));
  expect(spec).toContain(`whose attribute \`${BLOCK_ATTRIBUTE}\` is`);
  expect(SETTLE_QUIET_MS).toBe(numberIn(/pending for (\d+) milliseconds/u));
  expect(RETRY_BASE_MS).toBe(numberIn(/between 0 and `(\d+) × 2ⁿ` milliseconds/u));
  expect(MAX_ATTEMPTS).toBe(numberIn(/stops after (\d+) attempts/u));
  expect(MAX_LIMIT).toBe(numberIn(/Every `limit` is 1 to (\d+)/u));
  expect(DEFAULT_LIMIT).toBe(numberIn(/and defaults to (\d+)\./u));
  expect(MAX_COUNT).toBe(2 ** numberIn(/is an integer from 0 to 2\^(\d+) − 1/u) - 1);
});

test("[PKG-1] the patterns are the ones the spec writes out", () => {
  expect(spec).toContain(`match \`${ID_PATTERN.source}\`. \`[COMMON-1]\``);
});

test("[PKG-1] the patterns hold the numbers and the layouts the spec states", () => {
  const uuid = textIn(/in lowercase as `([\d-]+)` hexadecimal digits/u).split("-");
  const timestamp = textIn(/written as `(YYYY[^`]+)`/u).replaceAll(/[YMDHms]/gu, "1");

  expect(NAME_PATTERN.source).toContain(`{1,${numberIn(/`mimeType` are 1 to (\d+) characters/u)}}`);
  expect(DESCRIPTION_PATTERN.source).toContain(`{0,${numberIn(/`quote` are at most (\d+)\./u)}}`);
  expect(BODY_PATTERN.source).toContain(`{0,${numberIn(/`guides` are at most (\d+)\./u)}}`);
  expect(UUID_PATTERN.source).toBe(`^${uuid.map((size) => `[0-9a-f]{${size}}`).join("-")}$`);
  expect(timestamp).toMatch(TIMESTAMP_PATTERN);
  expect(timestamp).toHaveLength(24);
});

test("[PKG-1] the spec still words the rules the patterns encode", () => {
  expect(spec).toContain("UUIDs chosen by the caller, written in lowercase");
  expect(spec).toContain("Timestamps are real UTC dates and times");
  expect(spec).toContain("A character is a Unicode code point.");
  expect(spec).toContain("standard alphabet with padding (RFC 4648, section 4), in canonical form: unused bits are zero.");
  expect(isBase64("AA==")).toBe(true);
  expect(isBase64("AB==")).toBe(false);
  expect(textIn(/as in section 2\.1, other than `(\w+)` and `\w+`/u)).toBe(PDF_FORMAT);
  expect(textIn(/as in section 2\.1, other than `\w+` and `(\w+)`/u)).toBe(PNG_FORMAT);
});
