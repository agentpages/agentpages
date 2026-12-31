# Glossary

What each word means in the spec, the code and everything we write. A word has one meaning and is defined only here.

**In code** names the types a word goes by. `pnpm lint:names` checks that each is declared once, that a word which is also the name of a type lists that type, and that every type the spec declares belongs to one word.

## Who takes part

| Word | In code | Meaning |
|---|---|---|
| **Store** | `Store` | The MCP server that owns pages and types, and the state, files and threads of each page. |
| **Storage** | `Storage` | Where a Store saves its records: in memory, or in a SQLite file. It knows nothing of pages. |
| **Host** | | The application that renders a page in a sandboxed iframe. It is bound to exactly one Store and keeps no page data of its own. Not the machine it runs on. |
| **Shell** | `Shell` | Our own host's interface: what a person sees around a page, such as its title, its notices and its comments. |
| **View** | | A page running inside a host. A page open in two windows is two views. |
| **Embed** | `FramesOpenResult`, `FrameMessage` | Another page that a view shows inside it, opened by its link for the same viewer and served by the same host. Its frame is not the iframe a host puts a view in. |
| **Agent** | `Agent` | A program that works for a person and uses a Store through its tools. |
| **Viewer** | `Viewer`, `Visitor` | The person looking at a view. A viewer the Store cannot identify is anonymous. `Viewer` is what a page learns of a signed-in one, and `Visitor` is any. |
| **Principal** | `Principal` | Who a request comes from, as its transport established it: an agent, a signed-in viewer, an anonymous one, or the browser of a render. No page learns it. |
| **Actor** | `Actor` | How a commit or a log record names the principal behind it. A viewer's id is another on every page, so it tells no page who they are elsewhere. |
| **Owner** | | The principal that created a page or a type, as an agent. The same person, as a viewer, owns it too. |
| **Client** | `Client` | Whoever originates a request: a view or an agent. `Client` is the one in a view. |

## Pages

| Word | In code | Meaning |
|---|---|---|
| **Page** | `Page`, `PageInfo`, `PageContent`, `NewContent` | Something an agent published, identified by a `pageId`. Its content is either its own HTML or a type. |
| **Frame policy** | `McpUiCsp`, `McpUiPermissions` | What a version asks of the frame it is shown in: the origins it may load from, and what it may use of the device. The names are those of MCP Apps. |
| **Version** | | An immutable snapshot of a page's content, numbered from 1. Agents publish versions. State has none: it changes by commits. |
| **Type** | `Type`, `TypeInfo`, `TypeContent` | A published editor plus the schemas of the data it edits. Many pages share one. Not a TypeScript type. |
| **Topic** | `TypeGuides` | What one guide of a type is about, and its name, such as `editing`. A guide is a text for agents: an agent reads those its task needs. |
| **Prose document** | `DocOp`, `DocTarget`, `DocQuote`, `DocBlocks`, `DocPlaces`, `DocSide`, `DocContent`, `DocGuard`, `DocAttrs`, `DocCellAttrs`, `DocPictureAttrs`, `DocLook`, `DocStyles`, `DocColor`, `DocFont`, `DocView` | What a person writes, such as a plan or a report: a page of the type that `@agentpages/doc` publishes. People and agents call it "a document", and so do texts for them. In the spec and the code a document is the next section's, and the text of a prose document is one that is live. The types are what an agent asks to be changed or shown. |
| **Tab** | `DocTab`, `DocTabData` | One part of a prose document, with a name and a text of its own. A tab can be under another. |
| **Chip** | `Chip`, `DocNames`, `DocEnum`, `DocEnumData`, `DocOption`, `DocPerson`, `DocPersonData` | A letter of a text that stands for a day, a person, a choice of a list or a tab, and shows the name it points to now. |
| **Deck** | `Theme`, `DeckOp`, `DeckPlace`, `DeckSide`, `DeckThings`, `DeckWhere`, `DeckSettable`, `DeckWritten`, `DeckQuote`, `DeckCells`, `DeckWorded`, `DeckContent`, `DeckInserted`, `DeckFill`, `DeckView` | Slides that a person shows one after the other: a page of the type of slides. Its `Theme` is the look that the slides share. A `DeckFill` is a slide from a layout. The other types are what an agent asks to be changed or shown. |
| **Slide** | `Slide` | One of them. It is a live document of its own, and holds elements. |
| **Board** | `Board`, `BoardOp`, `BoardTarget`, `BoardSpot`, `BoardArrange`, `BoardView`, `BoardFinding`, `BoardFindings` | A whiteboard: a page of the type of whiteboards, on which people and agents put elements. The other types are what an agent asks to be changed or shown, and what it is told of it. |
| **Element** | `SlideElement`, `BoardElement`, `NewBoardElement`, `BoardKind`, `BoardProperties`, `BoardColor`, `BoardFill`, `BoardPoint`, `BoardBox` | One thing on a slide or a board, such as a text, a picture or a group of others. The other types say what one of a board is, and where. |
| **Access** | | Who may open a page besides its owner: nobody (`private`), or anyone with its link, to read or also to write. |
| **Link** | | A page's `url`, which carries a secret. It stops working when the page becomes private. Not a link of a view, which leads to some other address, nor a `StoreLink`, which is how a host calls its Store. |
| **Render** | `RenderInput`, `RenderResult`, `Diagnostic` | A picture of a page that the Store takes for an agent, with the problems it found. |
| **Printed page** | `Printout`, `ViewPrintParams` | A page laid out for a file, each part on a sheet: a page of a PDF. |
| **Part of a page** | `Inspection`, `PartReport` | A piece of a page that can be shown alone, such as a slide, and what its view says of it. |
| **Layout finding** | `LayoutFinding`, `LaidOut`, `PartBox`, `AtEdges` | Something that looks wrong on a part, with the elements it is about and where they are. |

## State

| Word | In code | Meaning |
|---|---|---|
| **State** | `State` | The documents of a page. They outlive its versions. Files and threads are not state. |
| **Document** | `Document` | One JSON object of a page's state, or the content of a live one, with an id in a collection. Not what a person writes: that is a prose document. |
| **Collection** | | A named set of documents of one page. A type says what the documents of each hold. |
| **Live document** | `LiveDocument` | A document that several people change at once: what each sends is merged. |
| **Live model** | `LiveModel` | What the bytes of a live document mean. `prose` is the one for text, `deck` and `slide` are those for decks, and `board` is the one for boards. |
| **Thing** | `Thing` | What has an id, a kind and a place in a live document, such as an element of a board. |
| **Scope** | `Scope` | Whose documents they are: `page`, shared by every viewer of the page, or `viewer`, private to one. |
| **Op** | `Op` | What someone asks to be done to one document: put it, delete it, merge into it or restore it. |
| **Commit** | `Commit`, `Committed` | A list of ops, applied all or none, and kept as one entry of a log. |
| **Change** | `Change` | What a commit did to one document. One op can cause none, or several. |
| **Log** | | The commits of one scope in order, each with its `seq`. Not the log of requests. |
| **Revision** | `Revision` | How often one document has changed, and the one of a live document that a change made. A version counts for a page, and a `seq` for a log. |
| **Heads** | `Heads`, `HeadsResult` | The numbers that tell a host whether a page changed since it last looked. |
| **Hold** | `Hold`, `Holds`, `HoldLimits` | To keep a request for the heads of a page unanswered until they change. |
| **Wake** | `Wake` | What tells the requests a Store holds that a page may have changed. |
| **Presence** | `Presence`, `Present`, `Presences`, `Onlooker`, `Here` | Which views of a page are open now, and what each shows the others. `Presence` is what a page uses, and `Presences` where a Store keeps it. |

## Files and comments

| Word | In code | Meaning |
|---|---|---|
| **File** | `FileInfo` | Bytes with a name that belong to a page, such as a picture. |
| **Thread** | `Thread`, `ViewThreads`, `CommentsCompose`, `CommentsSelect` | A conversation about a page: the comment that began it and the replies, open or resolved. A view and its host tell each other of the threads on the view's words. |
| **Anchor** | `ThreadAnchor`, `DocAnchor`, `DocLetters` | The words of a prose document that a thread is on. They carry its mark wherever they go. A thread whose words are all gone is detached. |
| **Entry** | `Entry` | One comment or reply in a thread. |
| **Reaction** | `Reaction` | An emoji that viewers and agents add to an entry. |
| **Suggestion** | `Suggestion`, `AuthoredSuggestion` | An edit of a prose document that changes nothing until someone accepts it: what it removes stays, struck through, and what it adds is marked. |

## Requests

| Word | In code | Meaning |
|---|---|---|
| **Tool** | `Tool` | What an agent calls on a Store, over MCP. |
| **Method** | | What a view calls on its host, or a host on a view. |
| **Host operation** | `Opened` | What a host calls on its Store for a viewer. `Opened` is what opening a page answers. |
| **opId** | | An id the caller gives a request that changes something. A repeat with the same one is not done twice. |
| **Error** | `ErrorData` | Why a request failed, as one of the names of the spec's section 4.6. |
| **Capability** | `Capability` | What a Store says it offers, and its limits. |
| **Feature** | `Feature` | A part of the protocol that a Store may leave out, such as files. Not a row of [features.md](features.md), which is something we build for people. |
| **Log record** | `LogRecord` | What a Store or a host notes about one request it handled. |
