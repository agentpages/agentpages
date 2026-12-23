import { storeSuite } from "@agentpages/conformance";
import { afterAll, describe, expect, test } from "vitest";
import { sqliteFiles } from "./support/sqlite.ts";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { ADVERTISED, world } from "./support/store.ts";
import { titlesBeside } from "./support/suites.ts";

/** What the suite proves of every Store, by the requirement of the spec each test proves. */
const CORE = [
  "[COMMON-4] a list without a limit returns 100 items, and nextCursor exactly when more exist",
  "[COMMON-4] every list returns its items in pages of the limit it was given",
  "[STORE-12] a cursor is refused that the list did not return, or that another list did",
  "[COMMON-5] a malformed request is malformed, whatever else is wrong with it",
  "[COMMON-5] what a request names is looked for before the caller's access",
  "[COMMON-5] the caller's access is checked before the limits, and what a request names before both",
  "[COMMON-9] a value that breaks a rule of section 2.1 is malformed",
  "[EXT-1] the Store advertises the capability object of section 3",
  "[ACCESS-1] the owner does everything through the tools, whatever the access",
  "[ACCESS-2] any other MCP principal is refused, whatever the access",
  "[ACCESS-8] a link holder presents the current url, which ends when the page becomes private",
  "[PAGES-1] pages_publish creates a page and returns its PageInfo",
  "[PAGES-2] pages_get returns the PageInfo and exactly the content that was published",
  "[PAGES-3] pages_list returns the PageInfo of each of the caller's pages",
  "[PAGES-4] pages_versions returns each version with the time it was published",
  "[PAGES-5] pages_set_access changes who can open the page and returns its PageInfo",
  "[PAGES-6] pages_delete returns an empty object",
  "[PAGES-7] pages_publish succeeds only from the current version, and creates the next one",
  "[PAGES-8] a published version never changes",
  "[PAGES-9] csp and permissions belong to a version",
  "[PAGES-10] a new page is private",
  "[PAGES-11] pages_get without a version returns the current one",
  "[PAGES-12] pages_list returns only the caller's pages, most recently updated first",
  "[PAGES-13] pages_versions orders by version, ascending",
  "[PAGES-6] [PAGES-14] pages_delete removes the page with its versions",
  "[PAGES-15] pages_delete of a deleted page succeeds, and of one that never was, is not found",
  "[PAGES-17] html larger than maxHtmlBytes, in UTF-8 bytes, is beyond the limit",
  "[PAGES-18] a deleted pageId is never used again",
  "[PAGES-21] a page keeps its kind, and its typeId if it has one, in every version",
  "[COMMON-5] a change of kind is decided after what the request names and the limits, and before a conflict",
  "[PAGES-20] updatedAt changes when a version is published or the access changes, and at no other time",
  "[HOST-1] pages_open returns the page and what the host renders",
  "[HOST-3] the view is the page's own html, or that of its type version, with the type",
  "[HOST-12] pages_open says whether the viewer may write the page or only read it",
  "[HOST-4] a url that names no page is not found, and one that is not current opens only for the owner",
  "[REL-25] a failure of a host operation carries the requestId its host chose",
  "[TYPES-1] types_publish creates a type and returns its TypeInfo",
  "[TYPES-2] types_get returns the TypeInfo and exactly the content that was published",
  "[TYPES-3] types_list returns the TypeInfo of the current version of every type",
  "[TYPES-4] types_publish succeeds only from the current version, and a published version never changes",
  "[TYPES-5] only its owner publishes a version of a type, and every MCP principal reads it and publishes pages of it",
  "[TYPES-6] types_list orders by typeId, ascending by code point",
  "[TYPES-16] [TYPES-18] types_guide returns the topics it names, of the current version of a type",
  "[TYPES-17] the topics of a type are the keys of its guides, ascending by code point",
  "[TYPES-7] a typed page renders the html, csp and permissions of its type version",
  "[TYPES-8] pages_publish with a type or a type version that does not exist is not found",
  "[TYPES-10] a page moves to a newer type version only when a version of the page names it",
  "[TYPES-13] a key of exports is an id other than pdf",
  "[TYPES-14] a schema that is not valid JSON Schema 2020-12, or refers to anything outside itself, is malformed",
  "[TYPES-15] a schema larger than maxSchemaBytes, as UTF-8 JSON without whitespace, is beyond the limit",
  "[STORE-5] every tool that changes anything takes an opId",
  "[REL-1] a request that changes something carries an opId, and one that only reads carries none",
  "[REL-2] a request repeated with its opId is applied once and gets the first result again",
  "[REL-2] copies of a request that arrive together are applied once and get one result",
  "[REL-3] an opId used again with other params is malformed",
  "[REL-4] an opId is remembered for at least opRetentionSeconds",
  "[REL-8] a request the Store refuses changes nothing",
  "[REL-30] a repeated opId is recognised only once its page is found",
  "[REL-30] a repeat with the same params gets its first result, and an opId used again with other params is decided after the limits",
  "[REL-31] a request that failed is not remembered",
  "[COMMON-9] a viewer whose name is empty or of 256 characters gets InvalidParams, and no other viewer does",
  "[HOST-2] [HOST-5] comments_start returns a thread on the current version of the page, whose id and first entry's id are the opId",
  "[HOST-6] a host lists, answers and resolves threads for a viewer by the url they present, with the viewer as author",
  "[COMMENTS-1] comments_list returns the threads of the page, in pages of its limit",
  "[COMMENTS-2] comments_reply returns the thread with the entry it added",
  "[COMMENTS-3] comments_resolve returns the thread, resolved",
  "[COMMENTS-4] a thread has at least one entry, and its entries are ordered oldest first",
  "[COMMENTS-5] comments_list orders threads by the createdAt of their first entry, oldest first",
  "[COMMENTS-6] comments_resolve on a resolved thread succeeds",
  "[COMMENTS-7] the id of an entry added by comments_reply is its opId",
  "[COMMENTS-8] comments_reply adds one entry, and opens a resolved thread again",
  "[COMMENTS-9] a threadId the page does not have is not found, once the caller may change a thread",
  "[COMMENTS-10] a thread holds maxThreadEntries entries, and a reply beyond them is beyond the limit",
  "[COMMENTS-11] an anonymous viewer who starts, answers or resolves a thread is unauthenticated, and one who lists is not",
  "[COMMENTS-12] threads started at the same time are ordered by id, and a status lists only the threads of that status",
  "[COMMENTS-13] an opId that is already a thread of the page, or an entry of the thread, is malformed, before the limit of entries",
  "[REL-29] two viewers start a thread with one opId: the second start is malformed, and a repeat of the first gets its thread",
  "[ACCESS-4] a link holder lists threads when the link lets them read, and starts, answers and resolves them when it lets them write",
  "[ACCESS-2] another agent may not list, answer or resolve the threads of a page",
  "[REL-2] a repeated reply or resolve returns its first result, after later replies and a resolve",
  "[COMMON-5] an anonymous viewer who may not write is forbidden, and is asked to sign in only where they may",
  "[PAGES-20] a comment leaves the updatedAt of its page",
  "[HOST-7] the version moves with a publish, comments by 1 with every start, reply and resolve, also of a resolved thread, and neither with anything else",
  "[HOST-7] pages_heads of a link that ended is forbidden, and of a page that was deleted or never was, not found",
  "[HOST-14] a host that says where the page is, and how long the Store may wait, learns of the next change",
  "[HOST-14] a host that says where the page is no longer, or not how long the Store may wait, is answered at once",
  "[HOST-15] a waitMs over maxWaitMs is beyond the limit, and maxWaitMs is less than requestTimeoutMs",
  "[HOST-16] a viewer who may no longer read the page gets the error while the Store waits, and no heads",
];

/** What it proves of a Store that advertises `state`. */
const STATE = [
  "[STATE-1] get returns the document, or null where there is none",
  "[STATE-2] list returns the documents of a collection, and the seq of the log",
  "[STATE-3] commit applies its ops and returns the commit",
  "[STATE-4] commits returns the commits after since, and the current seq",
  "[STATE-18] list orders by id, ascending by code point, and its seq is the position of the log",
  "[STATE-19] commits returns up to limit commits after since, in order, and a since beyond the seq is malformed",
  "[COMMON-4] list and commits without a limit return 100 items",
  "[STATE-20] a commit is kept while it is the last or at most commitRetentionSeconds old, and a since before one that is no longer kept must resync",
  "[COMMON-9] a state request whose values break a rule of section 2.1 is malformed",
  "[STATE-12] a delete of a missing document by a view changes nothing and produces no Change",
  "[STORE-13] a delete of a missing document by an agent is not found, and nothing of its commit is done",
  "[STATE-13] a commit of a view whose ops change nothing still succeeds and takes a seq",
  "[STORE-10] a commit of an agent without an op is malformed, and takes no seq",
  "[STATE-9] commit applies all of its ops or none of them",
  "[STATE-11] a put replaces the whole document",
  "[STATE-23] the ops of a commit apply in the order given",
  "[STATE-14] a commit with more than maxOpsPerCommit ops, or with two ops on one document, is malformed",
  "[STATE-15] data larger than maxDocumentBytes, as UTF-8 JSON without whitespace, is beyond the limit",
  "[STATE-16] a revision counter starts at 0, counts every put and every delete of a document, and never resets",
  "[STATE-17] an op with ifRevision succeeds only if the counter equals it, and 0 asks that the document does not exist",
  "[REL-2] a commit repeated with its opId is applied once and gets the first commit again",
  "[REL-3] the opId of a commit used again with other params is malformed",
  "[REL-30] a repeated commit gets its first commit, and an opId used again with other ops is decided after the limits",
  "[REL-31] a commit that failed is not remembered",
  "[STATE-5] page scope documents are shared by every viewer of the page, and with its agent",
  "[STATE-6] viewer scope documents are private to their viewer",
  "[STATE-7] viewer scope with an anonymous viewer is unauthenticated",
  "[STATE-8] by and updatedBy name who made the change",
  "[STATE-10] the page scope and each viewer's scope have a log of their own, numbered from 1 without gaps",
  "[TOOLS-1] each state method is a tool with the same params plus pageId, and the same result",
  "[TOOLS-2] a tool call with viewer scope is forbidden",
  "[COMMON-5] a state request is checked in the order of section 2.1",
  "[STATE-10] random commits and reads in the page scope and the scopes of two viewers agree with a model of three logs",
  "[TYPES-9] on a typed page, a put into a collection the type does not declare, or of data that does not match its schema, is malformed",
  "[TYPES-9] the type version that checks a commit is the one the page names when the commit arrives",
  "[TYPES-11] documents already stored are not checked again when a page moves to another type version",
  "[COMMON-5] what the type of a page does not allow is decided after the limits and before a conflict",
  "[TYPES-9] a view may delete from a collection the type does not declare",
  "[STORE-13] an agent that names a collection the type does not declare is told, and a view finds it empty",
  "[TYPES-9] the viewer scope of a typed page holds whatever its viewer puts there",
  "[STATE-1] [ACCESS-4] reading the page scope needs read access: the owner as a viewer has it, and a link holder with either link setting",
  "[STATE-3] [ACCESS-4] a commit to the page scope needs write access: the owner as a viewer has it, and a link holder with link-write",
  "[ACCESS-6] a signed-in viewer with read access reads and writes their own viewer scope",
  "[REL-29] the opId of a commit belongs to its viewer and its page, and all anonymous viewers of a page are one caller",
  "[REL-30] a repeated commit is recognised only while its page exists and its caller has access",
  "[HOST-7] seq moves with a commit to the page scope, and viewerSeq with a commit to the viewer's own scope, and with no other",
];

/** What it proves of one that also has the model `letters`. */
const LIVE = [
  "[LIVE-2] the data of a live document is empty, and get returns its state, also once it is deleted, and so does a list that is asked for states",
  "[LIVE-3] a merge creates a live document or merges into it, and the order of updates leaves the same state",
  "[LIVE-4] a put into a live collection, and a merge or a restore into any other, is malformed",
  "[LIVE-5] an update the model cannot read, or that builds on one the document does not hold, is malformed",
  "[LIVE-6] a merge that brings nothing new, or a restore of what the document holds, changes nothing",
  "[LIVE-7] the change of a merge or of the delete of a live document carries its update, and that of a put or another delete carries none",
  "[LIVE-7] the update of a restore takes a holder of the revision before to the one it makes",
  "[LIVE-8] what the model repairs is in the update and in the notices of the change",
  "[LIVE-12] an update of more than maxUpdateBytes is beyond the limit, which is decided before the update is read",
  "[LIVE-13] a state of more than maxLiveBytes is beyond the limit, after what is wrong with an op and before a conflict",
  "[LIVE-19] a page of a list with states ends before they are more than maxLiveBytes, and the next one goes on from there",
  "[REL-2] [REL-3] a merge repeated with its opId is applied once and gets the first commit again, and other ops under it are malformed",
  "[STATE-9] a commit that is refused makes no revision of a live document",
  "[TYPES-12] a type version that leaves a live collection out does not change it: its documents stay live",
  "[LIVE-1] history returns each revision of a live document with who made it and when, newest first",
  "[LIVE-9] a restore makes a document what a revision left it, as a new revision, also after a delete",
  "[LIVE-9] [STATE-17] a restore whose ifRevision no longer holds is a conflict",
  "[LIVE-10] every revision is kept, newest first, after its commit no longer is, and through a delete",
  "[LIVE-10] a document of hundreds of revisions can be read at each of them",
  "[LIVE-11] get with a revision returns a live document as that revision left it",
  "[LIVE-11] a revision that is not in the history, or that deleted the document, is not found",
  "[LIVE-11] [COMMON-5] a restore of a revision that is not in the history is decided after the limits and before a conflict",
  "[LIVE-4] a page of html, and a viewer's own scope, hold nothing live",
  "[LIVE-1] [ACCESS-4] a link holder who may read a page reads its history, and may not merge",
  "[LIVE-16] nobody merges under a name that someone else wrote under first, and a merge that is refused takes no name",
  "[LIVE-17] a Store tells the model who writes, and nobody writes in the name of someone else",
  "[STORE-13] an agent that asks for a history that is not there is told, and a view finds it empty",
  "[LIVE-15] [TYPES-12] a collection is live under a model the Store has, in every version of its type or in none",
];

/** What it proves of a Store that advertises `identity`. */
const IDENTITY = [
  "[IDENT-1] identity/get returns the viewer: an id, and a name when they have one",
  "[IDENT-1] identity/get answers whoever can read the page, and nobody else",
  "[IDENT-2] the viewer is null for an anonymous viewer",
  "[IDENT-3] the id is the same for the same person on the same page for as long as the page exists, and another on another page",
];

/** What it proves of a Store that advertises both. */
const IDENTITY_IN_STATE = [
  "[IDENT-3] the id is the id of the viewer's Actor in commits",
];

/** What it proves of a Store that does not advertise `state`. */
const WITHOUT_STATE = [
  "[EXT-3] a Store without state answers every tool that requires state as a tool it does not know, and the others as ever",
  "[EXT-3] a Store without state answers every state method of a view as a method it does not know",
];

/** What it proves of a Store that does not advertise `identity`. */
const WITHOUT_IDENTITY = [
  "[EXT-3] a Store without identity answers every identity method of a view as a method it does not know",
];

/** What it proves of a Store that advertises `files`. */
const FILES = [
  "[FILES-1] [FILES-5] put returns the file with its decoded size, who put it and when",
  "[FILES-2] [FILES-5] get returns the blob that was put",
  "[FILES-3] list pages through files two at a time",
  "[FILES-10] list orders by id",
  "[FILES-6] put replaces name, type and bytes",
  "[FILES-7] a file of maxFileBytes is stored, one byte more is LimitExceeded",
  "[FILES-8] get of a missing file is NotFound",
  "[FILES-4] delete removes the file",
  "[FILES-11] the name of a file is not interpreted",
  "[COMMON-8] a blob that is not canonical base64 is InvalidParams",
  "[REL-2] a repeated put returns the first file after another put replaced it",
  "[REL-30] a repeated oversized put with a new opId is LimitExceeded, and with a used opId and other params InvalidParams",
  "[ACCESS-4] a link-read holder reads files and may not put",
  "[FILES-11] a view may put an empty file, and an agent may not",
  "[FILES-9] a delete of a missing file succeeds for a view, and is not found for an agent",
  "[PAGES-14] a deleted page's files are gone",
];

/** What it proves of a Store that does not advertise `files`. */
const WITHOUT_FILES = ["[EXT-3] [TOOLS-3] files tools and methods are unknown"];

/** What it proves of a Store that advertises `presence`. */
const PRESENCE = [
  "[PRESENCE-3] [PRESENCE-4] [HOST-21] every other view of the page sees the last data a view set, and the view itself does not",
  "[PRESENCE-5] whoever may read the page sets and sees presence, and nobody else",
  "[PRESENCE-6] a view is there for 5 seconds after its last request ended, whichever that was, and then gone",
  "[PRESENCE-7] data of maxDataBytes, as UTF-8 JSON, is shown, and one byte more is beyond the limit and changes nothing",
  "[PRESENCE-7] maxViews views of a page are present, one more is beyond the limit, and those that are can go on",
  "[PRESENCE-7] viewers who are not signed in have half of maxViews together, and a signed-in viewer still has room",
  "[PRESENCE-8] the key of a view is an id that stays, another for each view and on every page, and not the viewId",
  "[PRESENCE-9] the name of a view is the one its viewer has in the threads of the page, and Guest without one there",
  "[PRESENCE-10] what data says of a name is only data",
  "[PRESENCE-11] presence moves no number of the page",
  "[HOST-22] a host is told whether the Store has what its view set, and gets the same mark until the others differ",
  "[HOST-23] a host that may wait learns of another view, of what it shows next and of its leaving",
];

/** What it proves of a Store that does not advertise `presence`. */
const WITHOUT_PRESENCE = ["[EXT-3] presence_set is unknown"];

/** What it proves of a Store that advertises `render`. */
const RENDER = [
  "[RENDER-1] [RENDER-3] [RENDER-5] pages_render shows the current version of a page, in a window of the size it was given",
  "[RENDER-9] a viewport that is too large is beyond the limit, and one with a side of 0 is malformed",
  "[ACCESS-2] [RENDER-1] only the owner of a page renders it",
];

/** What it proves of a Store that does not advertise `render`. */
const WITHOUT_RENDER = ["[EXT-3] [RENDER-3] pages_render is unknown"];

const { limits, state, identity, files } = ADVERTISED;

const presence = { maxDataBytes: 1024, maxViews: 12 };

interface Kind {
  /** What the Store advertises beside its limits. */
  features: object;
  titles: string[];
}

const KINDS: Record<string, Kind> = {
  "state and identity": { features: { state, identity }, titles: [...CORE, ...STATE, ...LIVE, ...IDENTITY, ...IDENTITY_IN_STATE, ...WITHOUT_FILES, ...WITHOUT_PRESENCE, ...WITHOUT_RENDER] },
  "neither state nor identity": { features: {}, titles: [...CORE, ...WITHOUT_STATE, ...WITHOUT_IDENTITY, ...WITHOUT_FILES, ...WITHOUT_PRESENCE, ...WITHOUT_RENDER] },
  "state and no identity": { features: { state }, titles: [...CORE, ...STATE, ...LIVE, ...WITHOUT_IDENTITY, ...WITHOUT_FILES, ...WITHOUT_PRESENCE, ...WITHOUT_RENDER] },
  "identity and no state": { features: { identity }, titles: [...CORE, ...WITHOUT_STATE, ...IDENTITY, ...WITHOUT_FILES, ...WITHOUT_PRESENCE, ...WITHOUT_RENDER] },
  "files alone": { features: { files }, titles: [...CORE, ...WITHOUT_STATE, ...WITHOUT_IDENTITY, ...FILES, ...WITHOUT_PRESENCE, ...WITHOUT_RENDER] },
  "presence alone": { features: { presence }, titles: [...CORE, ...WITHOUT_STATE, ...WITHOUT_IDENTITY, ...WITHOUT_FILES, ...PRESENCE, ...WITHOUT_RENDER] },
  "state, identity and files": { features: { state, identity, files }, titles: [...CORE, ...STATE, ...LIVE, ...IDENTITY, ...IDENTITY_IN_STATE, ...FILES, ...WITHOUT_PRESENCE, ...WITHOUT_RENDER] },
};

describe.each(Object.entries(KINDS))("a Store over the memory storage, with %s", (_, { features, titles }) => {
  storeSuite(() => world({ config: { capability: { limits, ...features } } }).driver);

  test("[PKG-9] the suite registered every test of such a Store", ({ task }) => {
    expect(titlesBeside(task)).toStrictEqual(titles);
  });
});

const databases = sqliteFiles();

afterAll(databases.remove);

describe("a Store over the SQLite storage, with every feature, that holds no request", () => {
  storeSuite(() => world({ ports: { renderer: rendererOf(PICTURE).renderer, storage: databases.open({ path: databases.path() }) }, config: { capability: { ...ADVERTISED, presence }, holds: { perPage: 0, total: 0 } } }).driver);

  test("[PKG-9] the suite registered every test of such a Store", ({ task }) => {
    expect(titlesBeside(task)).toStrictEqual([...CORE, ...STATE, ...LIVE, ...IDENTITY, ...IDENTITY_IN_STATE, ...FILES, ...PRESENCE, ...RENDER]);
  });
});
