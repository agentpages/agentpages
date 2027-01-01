# Features

What agentpages offers beyond the [protocol](agentpages.md), and how much of it is built. A feature is `Built` exactly when a test names its tag, such as `[DOC-1]`; `pnpm lint:spec` checks it. `Rough:` says where a built one falls short.

The sections up to The deck are about prose documents, and those from there to The board about decks, and those from there to The page shell about boards, as the [glossary](glossary.md) has them.

## Text

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| DOC-1 | Paragraphs | Type, split and join lines. Rough: undoing a split may leave the caret elsewhere in the line | Add, reword, remove a paragraph | Built |
| DOC-2 | Bold, italic, strike, inline code | Style selected words | Style quoted words, or write Markdown | Built |
| DOC-3 | Underline | Underline words | Underline quoted words | Built |
| DOC-4 | Highlight | Mark words in a colour | Mark quoted words in a named colour | Built |
| DOC-5 | Text colour | Colour words | Colour quoted words from a fixed set | Built |
| DOC-6 | Links | Add, follow and edit a link | Write a link, change or remove its address | Planned |
| DOC-7 | Links to a heading | Jump within the document | Link to a heading that keeps working after a rename | Built |
| DOC-8 | Line breaks inside a paragraph | Break a line without a new paragraph | Write and keep soft breaks | Built |
| DOC-9 | Alignment | Align a paragraph | Set alignment by block | Built |
| DOC-10 | Document font | Pick a font for text and headings | Set it when asked | Built |
| DOC-11 | Page width | Choose a normal or wide page | Set it when asked | Built |

## Structure

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| DOC-12 | Headings | Make six levels | Write them and change a level in place | Built |
| DOC-13 | Bullet lists | Indent, reorder, nest | Write nested lists | Built |
| DOC-14 | Numbered lists | Edit, start at any number | Set the first number | Built |
| DOC-15 | Task lists | Tick items | Write tasks and tick them | Built |
| DOC-16 | Change a list's kind | Switch bullets, numbers, tasks | Switch in place, keeping comments | Built |
| DOC-17 | Toggles | Open and close hidden detail | Make a bullet a toggle | Built |
| DOC-18 | Quotes | Quote blocks | Wrap and unwrap blocks | Built |
| DOC-19 | Dividers | Insert a line | Insert a line | Built |
| DOC-20 | Table of contents | Click to a heading, always current | Place one; never type the list | Built |
| DOC-21 | Footnotes | Read numbered notes | Add and remove a note; numbers are automatic | Built |
| DOC-22 | Tabs | Switch, rename, reorder tabs | Add, rename, order, delete tabs | Built |
| DOC-23 | Nested tabs | Group tabs under one | Nest and lift tabs | Built |
| DOC-24 | Links to a tab | Follow a chip to a tab | Insert a chip that carries the tab's current name | Built |
| DOC-25 | Deleted tab links | See that a link leads nowhere | Be told which links broke | Built |

## Tables

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| DOC-26 | Tables | Type in cells | Write a Markdown table | Built |
| DOC-27 | Add and remove rows | Use row controls | Insert or delete rows by position | Built |
| DOC-28 | Add and remove columns | Use column controls | Add a column to every row in one step | Built |
| DOC-29 | Header row | Mark the first row | Mark the first row | Built |
| DOC-30 | Cell alignment | Align a column | Set alignment | Built |
| DOC-31 | Cell colour | Fill cells | Fill cells from a palette | Built |
| DOC-32 | Column widths | Drag a border | Set a width | Built |
| DOC-33 | Merged cells | Merge and split | Merge and split | Built |
| DOC-34 | Lists and chips in cells | Put blocks in a cell | Write and edit a cell's contents | Built |
| DOC-35 | Edit one cell | Click and type | Name a cell by row and column | Built |

## Chips

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| DOC-36 | Date chips | Pick a day | Insert and change a date | Built |
| DOC-37 | Person chips | Mention someone | Mention the person it acts for, others only by known identity | Built |
| DOC-38 | Dropdown chips | Pick from shared options | Define options, insert and set a pick | Built |
| DOC-39 | Edit dropdown options | Rename, colour, add options | Change the option list in one place | Built |

## Visuals

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| DOC-40 | Code blocks | Edit highlighted code | Write code with a language | Built |
| DOC-41 | Display formulas | See rendered math, edit the source | Write a formula block | Built |
| DOC-42 | Diagrams from text | See the drawing, edit the source | Write a diagram in a text language | Built |
| DOC-43 | Data grids | See comma-separated text as a grid | Write one | Built |
| DOC-44 | Rendered Markdown exhibits | See an example rendered | Write one | Built |
| DOC-45 | Pictures | Insert, size and align | Upload and place with alt text | Built |
| DOC-46 | Look at a picture | Zoom | Fetch a picture or a cropped part | Built |
| DOC-47 | Charts from rows | Hover values, see the data | Write rows and a drawing | Built |
| DOC-48 | Change a chart's data | See marks, labels and totals move | Change one number | Built |
| DOC-49 | Drawings | Read and edit label words | Draw with vector shapes | Built |
| DOC-50 | Edit a label in a drawing | Click the words and type | Change one label by name | Built |
| DOC-51 | Check a visual's code | Never see a broken visual | Get exact errors before anything is saved | Built |
| DOC-52 | See a visual rendered | See it fit either theme | Get a picture of it | Built |
| DOC-53 | Captions and size | Read a caption, resize | Set caption, width, alignment | Built |
| DOC-54 | Interactive widgets | Use another page in its own frame, opened as themselves | Show a page it owns by its id, which shares its link with readers | Built |
| DOC-55 | Draft and publish a visual | See the last good one | Stage, look, publish | Planned: a draft is a second copy of each visual and a second way to commit; DOC-51 already keeps the last good one |

## Working together

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| DOC-56 | Live editing | Type at once with others, see changes arrive | Edit while someone types, without losing their words | Built |
| DOC-57 | Comment on words | Select and comment | Anchor a comment by quoting | Built |
| DOC-58 | Comment on a cell | Comment in a table | Anchor to a cell | Built |
| DOC-59 | Comment on part of a visual | Click a bar or box and comment | Find which data or part was meant | Planned |
| DOC-60 | Comment on a whole tab | Leave a general note | Leave a general note | Built |
| DOC-61 | Replies | Discuss in a thread | Reply in a thread | Built |
| DOC-62 | Resolve and reopen | Close and reopen a thread | Do so when asked | Built |
| DOC-63 | Reactions | React with an emoji | React when asked | Built |
| DOC-64 | Comments survive edits | See a thread stay on its words. Rough: a raw update from someone who may write can move a thread to other words | Reword around a comment; be stopped before detaching one | Built |
| DOC-65 | Detached threads | Find a thread whose words are gone | Be told which threads detached | Built |
| DOC-66 | Ask an agent in a comment | Send a comment to an agent | Wake with the thread, make the change, answer there | Built |
| DOC-67 | Suggestions | Turn on suggesting, see proposed changes. Rough: styles of words and the look of the page change at once; a suggested change of a chart shows in its source, and the chart stays as it was until accepted | Propose an edit as one change set. Rough: words that a suggestion takes to a new cell come without their threads | Built |
| DOC-68 | Accept or reject | Decide on a card; of two opposite decisions at once, the first holds. Rough: what the second moved or set stays; words that someone typed in a block go to the next one when its deletion is accepted | Decide only when its person says so | Built |
| DOC-69 | Withdraw a suggestion | Take one's own back | Take its own back | Built |
| DOC-70 | Who wrote what | See the author of a change | Read authors of comments and suggestions | Built |

## Agent editing

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| DOC-71 | Create a document | Open it at once | Create with a title and outline in one call, which would make `pages_publish` a second way to write text, or `doc_edit` a second way to publish | Planned |
| DOC-72 | Planned sections | Watch the plan fill; delete one to refuse it | Plant placeholders that say what comes, then fill | Built |
| DOC-73 | Insert and edit by quote | See only those words change | Edit with no read first | Built |
| DOC-74 | Pick among repeated words | — | Choose which occurrence, or change all | Built |
| DOC-75 | Whole-block edits are guarded | Keep one's own recent typing | Be refused, with the current text, when a block changed | Built |
| DOC-76 | Move blocks | Drag a block. Rough: undoing a large move on a lost connection, while another types in a moved paragraph, may leave an empty paragraph | Move by id | Built |
| DOC-77 | Change a block's kind | Use a menu | Reshape without resending words | Built |
| DOC-78 | Several edits, all or nothing | Never see half a change | Send many edits in one call | Built |
| DOC-79 | Safe retry | Never see a change twice | Resend the same call safely | Built |
| DOC-80 | Outline read | — | Read a long document's shape cheaply | Built |
| DOC-81 | Read one section | — | Read one block, or search | Built |
| DOC-82 | Read what changed | — | Read only changes since last time | Built |
| DOC-83 | Clear errors | — | Learn the fix from the refusal | Built |
| DOC-84 | Loss notices | — | Learn which chips or styles an edit removed | Built |

## History, in and out

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| DOC-85 | Version history | View earlier versions | Read the document at an earlier version | Built |
| DOC-86 | Restore | Return to a version | Return to a version, refused if the document moved on | Built |
| DOC-87 | Export to Markdown | Save a copy, also as a reader | Get the text, with a list of what did not carry | Built |
| DOC-88 | Export to Word and PDF | Save a copy, also as a reader | Get the file | Built |
| DOC-89 | Import a Word file | Turn a file into a document | Import without retyping, and report losses | Built |

## Once hosted

These need other people to be able to reach a document, so they come after it is hosted.

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| DOC-90 | Mention people by email | Mention someone by their email address, and they hear of it | Mention someone when its person asks it to | Planned |

## Later

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| DOC-91 | Visuals without an outside network | See formulas, diagrams and Markdown exhibits drawn with no network, and without a CDN learning who reads what | Nothing more | Planned |

## The deck

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| SLIDE-1 | Create a deck | Start blank or from a layout | Publish, then fill theme and slides in one call | Planned |
| SLIDE-2 | Title, size | Rename; choose 16:9 or 4:3 | Set both | Planned |
| SLIDE-3 | Add slides | Add from a layout at a place | Insert slides as HTML | Planned |
| SLIDE-4 | Reorder | Drag one or many | Move slides in one op | Planned |
| SLIDE-5 | Duplicate | Duplicate a slide or element | Copy with new ids | Planned |
| SLIDE-6 | Delete, skip | Delete; leave out of the show | Delete under a guard; set skipped | Planned |
| SLIDE-7 | Sections, cover | Group, name, pick the cover | Set sections and cover | Planned |

## Layout of a slide

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| SLIDE-8 | Flow layout | Reorder in rows, columns, grids | Write flex and grid groups | Planned |
| SLIDE-9 | Pinned elements | Drag, resize, rotate | Set position and size | Planned |
| SLIDE-10 | Snap and guides | Snap to canvas and siblings | — | Built |
| SLIDE-11 | Paint order | Forward, back | Move among siblings | Planned |
| SLIDE-12 | Group, lock | Group, ungroup, lock | Move into a group; set locked | Planned |

## What is on a slide

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| SLIDE-13 | Text, lists, code, links | Type in place, as in documents | Insert, reword by quote, format | Planned |
| SLIDE-14 | Tables | Rows, columns, widths, fills | Write a table; edit one cell | Planned |
| SLIDE-15 | Shapes | Insert, fill, stroke, type inside | Add and style a shape | Planned |
| SLIDE-16 | Bound lines | Draw; ends follow shapes | Connect two elements by id | Planned |
| SLIDE-17 | Pictures | Upload, replace, crop, describe | Place a file; alt required | Planned |
| SLIDE-18 | Video | Add, set a still, sound, loop | Place a clip | Planned |
| SLIDE-19 | Charts | Edit the data | Write rows; change one number | Planned |
| SLIDE-20 | Drawings | Move, resize, edit a label | Write checked SVG | Planned |
| SLIDE-21 | Free HTML | Place a framed page | Publish a page and frame it | Planned |
| SLIDE-22 | Background | Colour or gradient | Set on a slide or in a style | Planned |

## Look and motion

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| SLIDE-23 | Theme | Edit colours, fonts, styles | Restyle the deck in one op | Planned |
| SLIDE-24 | Restyle by selector | Apply to all alike | `set` with `where` | Planned |
| SLIDE-25 | Transitions | Fade, push, move | Set per slide | Planned |
| SLIDE-26 | Click steps | Order reveals | Set `step` and `enter` | Planned |

## Presenting

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| SLIDE-27 | Speaker notes | Write under the slide | Read and write notes | Planned |
| SLIDE-28 | Present | Full screen, keys, click | — | Built |
| SLIDE-29 | Presenter view, phone | Second window with notes, next, timer; a phone as remote | — | Planned |
| SLIDE-30 | Presence, follow | See who is where; follow | Read a person's slide and selection | Planned |

## Decks together

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| SLIDE-31 | Live editing | Edit one slide together | Edit while people edit | Planned |
| SLIDE-32 | Comments | On a slide, element or words | Read, reply, resolve; anchors survive | Planned |
| SLIDE-33 | History | Browse and restore a slide | Read a revision; restore | Planned |
| SLIDE-34 | Batches, guards, retry | Their edit is kept | Many ops, all or nothing; hash guard; `opId` | Planned |
| SLIDE-35 | Cheap reads | — | Outline, slide, element, search, since | Built |
| SLIDE-36 | Validation | Never a broken slide | Refusal with field, received, allowed, place | Planned |
| SLIDE-37 | Layout report | A warning on a slide | Findings in every ack | Planned |
| SLIDE-38 | See a slide | Open a link to one slide | `pages_render` of one slide; link to it | Planned |
| SLIDE-39 | Repairs | Nothing lost or doubled | Notices of what the Store mended | Planned |

## Decks in and out

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| SLIDE-40 | PNG, PDF, PowerPoint out | Download, with a loss list | Export, with notices | Built |
| SLIDE-41 | Markdown in and out | Download; paste an outline | Export; build a deck from Markdown | Planned |
| SLIDE-42 | PowerPoint in | Open a file as a deck | Import a file, with a loss report | Planned |
| SLIDE-43 | PowerPoint writer | Edit a measured deck in PowerPoint | Write a deterministic OOXML file with native objects and report each loss by slide and element | Built |
| SLIDE-44 | Measure for PowerPoint | Keep text editable at the positions shown by the viewer | One text box per text element. Keep paragraphs, hard breaks, first baselines, line spacing, run styles, cell padding, borders and pictures. Report unsupported styles | Built |

## The board

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| WHITEBOARD-1 | Create a board | Open it at once, at the size that shows all of it | Publish, then draw in one call | Built |
| WHITEBOARD-2 | Pan and zoom | Scroll, pinch, fit | — | Built |
| WHITEBOARD-3 | Notes, text, shapes | Draw them and type in them | Insert them, reword, recolour | Built |
| WHITEBOARD-4 | Lines and arrows | Draw; ends follow elements | Connect two elements by id | Built |
| WHITEBOARD-5 | Pen | Draw by hand | Read where a stroke is | Planned |
| WHITEBOARD-6 | Pictures | Drop or paste | Place a file | Planned |
| WHITEBOARD-7 | Move, resize, snap | Drag one or many | Put beside something | Built |
| WHITEBOARD-8 | Groups, paint order | Group; forward, back | Group; move among others | Built |
| WHITEBOARD-9 | Copy, paste, duplicate | By keys or by dragging | Copy with new ids | Built |

## Boards and agents

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| WHITEBOARD-10 | Arrange | — | Lay out as a row, a grid or a flow, or tidy | Built |
| WHITEBOARD-11 | Findings | — | Learn what overlaps, does not fit or is far away | Built |
| WHITEBOARD-12 | Cheap reads | — | Read the board, an element, a region, a search, or what changed | Built |
| WHITEBOARD-13 | See a board | — | `pages_render` of all of it | Built |

## Boards together

| Tag | Feature | What a person can do | What an agent can do | Status |
|---|---|---|---|---|
| WHITEBOARD-14 | Live editing | Draw at once with others | Edit while people draw | Planned |
| WHITEBOARD-15 | Undo one's own | Take back a gesture, and nothing of another's | — | Planned |
| WHITEBOARD-16 | Cursors | See where others point, what they hold and type in | — | Planned |

## The page shell

What a person sees around a page in the host we ship.

| Tag | Feature | What it does | Status |
|---|---|---|---|
| SHELL-1 | Open a page | Opens the page at its link, and shows its title and who has access | Built |
| SHELL-2 | The page's frame | Shows the page in a frame of its own, with the permissions its version asks for and no others | Built |
| SHELL-3 | New versions | Shows a new version as soon as there is one, and keeps the rest of the screen as it was | Built |
| SHELL-4 | Say what is wrong | Tells a person why a page cannot be shown, and offers to load it again | Built |
| SHELL-5 | Reconnect | Says that the server cannot be reached, and goes on by itself once it can | Built |
| SHELL-6 | Sign in by a link | Signs the browser in, and leaves the link's token nowhere | Built |
| SHELL-7 | Sign out | Takes the page away from a person whose session ended, and keeps the comment they were writing | Built |
| SHELL-8 | Read comments | Lists the threads of a page, and keeps the list current | Built |
| SHELL-9 | Write comments | Keeps what a person types until it was sent, and sends it once | Built |
| SHELL-10 | Resolve a thread | Closes a thread without moving the person elsewhere | Built |
| SHELL-11 | Show a page's words as text | Runs nothing a title or a comment holds | Built |
| SHELL-12 | Talk to its server | Sends each request where it belongs, and calls an answer it cannot read unavailable | Built |

## The command

What `agentpages` does for the person who runs it.

| Tag | Feature | What it does | Status |
|---|---|---|---|
| CMD-1 | Start | Says where it listens, and how to connect an agent and a browser | Built |
| CMD-2 | Flags | Explains its flags, and says in one line what is wrong with one | Built |
| CMD-3 | Refuse to start | Says why it cannot start, and leaves every file as it was | Built |
| CMD-4 | Stop | Finishes what it is doing, then closes its database | Built |
| CMD-5 | Log requests | Writes a line of JSON for each request | Built |
| CMD-6 | Clean up | Removes records that are no longer needed, at its start and every minute | Built |
| CMD-7 | Keep pages | Still has every page after a restart | Built |
| CMD-8 | Let in only its person | Answers an agent or a browser only with the right token | Built |
| CMD-9 | Serve the shell | Serves the shell and its scripts, and nothing else | Built |
| CMD-10 | Lock the page's address | Serves a page to its frame at an address that works for a minute | Built |
| CMD-11 | Keep to the page's policy | Lets a page reach the sites its version names, and no others | Built |
| CMD-12 | Bring the document editor | Has the type of prose documents ready for an agent | Built |
| CMD-13 | Survive bad connections | Goes on when a request is broken or its sender goes away | Built |
| CMD-14 | Lock a picture's address | Frames a page for its picture at an address that works for a minute, for that page alone | Built |
| CMD-15 | Serve behind a proxy | Is reached at the origin it is told, over TLS, and says what to change when a request is for another | Built |
| CMD-16 | Take the parts of a host | Uses the login, the limits and the browser code that whoever hosts it brings | Built |
| CMD-17 | Connect over stdio | Starts the local server in the background if needed, opens the browser signed in on first use, and relays MCP over stdio with the saved token | Built |

## Taking pictures

What `@agentpages/renderer` offers a developer who runs a Store that renders pages.

| Tag | Feature | What it does | Status |
|---|---|---|---|
| RENDERER-1 | One process for each picture | Takes a picture in a process and a browser of its own, one after the other | Built |
| RENDERER-2 | Leave nothing running | Ends the processes of a picture with the picture, and with the server | Built |
| RENDERER-3 | Say whether a browser runs | Tries the browser, and says why it does not start | Built |
| RENDERER-4 | Carry a page's requests | Passes on what a page asks of the internet, and goes on when either side goes away | Built |

## Running a Store

What `@agentpages/server` and `@agentpages/sqlite` offer a developer who runs a Store.

| Tag | Feature | What it does | Status |
|---|---|---|---|
| SERVER-1 | Refuse a bad setup | Throws when the settings cannot make a Store that follows the spec | Built |
| SERVER-2 | Sweep | Removes old records, a limited number at a time | Built |
| SERVER-3 | Keep compiled schemas | Compiles the schema of a collection once while it is in use | Built |
| SERVER-4 | Stay fast | Makes no request wait for another page, or read what it does not need | Built |
| SERVER-5 | A SQLite file | Keeps a Store in one file, and opens no file that is not one | Built |
| SERVER-6 | Share a SQLite file | Lets several connections use the file at once | Built |
| SERVER-7 | Say what it does not offer | Answers that a tool, a method or a host operation is unknown | Built |

## Building with the packages

What `@agentpages/protocol`, `@agentpages/client` and `@agentpages/conformance` offer a developer.

| Tag | Feature | What it does | Status |
|---|---|---|---|
| PKG-1 | The spec as code | Has the types, schemas and numbers of the spec, exactly | Built |
| PKG-2 | Check a value | Says where a value is wrong, as a Standard Schema | Built |
| PKG-3 | Read and write errors | Turns an error into what the protocol sends, and back | Built |
| PKG-4 | Check a limit | Says whether a request is within a Store's limits | Built |
| PKG-5 | Talk between frames | Carries messages between a view and its host | Built |
| PKG-6 | Connect a page | Gives up on a host that does not answer, or not in the protocol | Built |
| PKG-7 | Follow state | Tells a page of every change, until it asks to stop | Built |
| PKG-8 | Run in a browser | Supplies a browser's clock, ids and messages to a page | Built |
| PKG-9 | Conformance tests | Proves that another Store or storage follows the spec | Built |
| PKG-10 | Cause failures | Makes a storage fail at a chosen step, for tests | Built |
| PKG-11 | Read the docs | Compiles the code that each README shows | Built |
