# @agentpages/cli

A Store of the [agentpages protocol](../../spec/agentpages.md), its MCP server and its host. The command serves one person, and [a server of your own](#hosting-it-yourself) whoever your login knows.

## The command

`agentpages mcp [--port 4747] [--data ~/.agentpages] [--max-wait 25]` connects any stdio MCP client without handling a token. Until the package is published to npm, run `node packages/cli/bin/agentpages.js mcp` from a built checkout:

```sh
codex mcp add agentpages -- npx -y @agentpages/cli mcp
claude mcp add agentpages -- npx -y @agentpages/cli mcp
```

- It starts the local server in the background if it is not already running, safely even when several clients launch at once. The background server keeps running until you stop it with SIGTERM or SIGINT (`pkill -f "agentpages.js --port"` or your OS process list); stop it before upgrading so the new version binds the port.
- It reads the token from `<data>/secrets.json` (creating `<data>` and `secrets.json` atomically on first use) and relays MCP over stdio to `http://localhost:<port>/mcp`. It only connects to a local `http://localhost:<port>` server; for a server started with `--origin` behind a proxy, use HTTP + bearer token.
- On first use it opens `http://localhost:<port>/signin#<token>` in your browser and records a hash of the origin and token in `<data>/signed-in` so later runs do not open another tab. If launching the browser fails, the mark is cleared and stderr reminds you to run `agentpages signin`.
- It keeps standard output strictly for MCP JSON-RPC messages; errors go to standard error.

`agentpages signin [--port 4747] [--data ~/.agentpages]` prints the browser sign-in link for `<data>` without starting a server, so it works even while the background server holds the port.

`agentpages [--port 4747] [--origin http://localhost:4747] [--data ~/.agentpages] [--max-wait 25]` runs the HTTP server in the foreground until it gets SIGINT or SIGTERM. Then it gives the requests it has 5 seconds. It fails with `EADDRINUSE` if the background server already holds the port.

- It listens on 127.0.0.1 and ::1 only, and serves `http://localhost:<port>`, or the `--origin` of a proxy in front of it. A link holds the origin, so keep one for one data directory.
- The data directory holds `pages.sqlite`, `secrets.json` (made once), `signed-in` (hash of the origin and token after first browser open), and transient `start.lock` / `signin.lock` directories while starting or claiming sign-in. It is made for its user alone.
- It takes pictures of pages when Chromium is installed: `pnpm exec playwright install --only-shell chromium`, about 100 MB. It looks once, at its start, and without it agents have no `pages_render`.
- It writes how to connect an agent over HTTP with a bearer token and a browser sign-in link to the standard error, and the log to the standard output, as JSON, one object a line.

`bin/agentpages.js` calls `run`. The build bundles `browser` with [@agentpages/shell](../shell/README.md) into `dist/assets`, and copies the views of [@agentpages/doc](../doc/README.md), [@agentpages/slides](../slides/README.md) and [@agentpages/whiteboard](../whiteboard/README.md) there. `run` reads them at its start.

## The handler

```ts
import { HOLD_LIMITS, open } from "@agentpages/cli";

const app = await open({ storage, wake, presences, holds: HOLD_LIMITS, origin: "https://pages.example", key, authenticator, capability, limiter, clock, logger, assets, types });

const response = await app.fetch(request);
```

`open` opens no socket: an HTTP server passes it each request, with the host the request named and the scheme of `origin` in its URL, and a `signal` that is aborted when the connection closes: the Store then no longer holds the request. It publishes every type of `types` that is missing or changed, and rejects when it cannot, or when one names a source that [its policy](#security) would leave out. Two versions of this package that share one storage publish their types again at each start: do not run them together. With `startBrowser` it renders pages, through [@agentpages/renderer](../renderer/README.md), and `close` ends the render that runs. `close` also answers every request the Store holds, so call it before the HTTP server waits for its last answers. `sweep` clears up to 1000 records that are past their retention; call it again until it resolves with 0.

## Hosting it yourself

One person on a server needs no code. Put a proxy with TLS in front of the command, on the same computer:

```sh
agentpages --origin https://pages.example
```

- The names `pages.example` and `*.pages.example` lead to the proxy, and its certificate is for both: each page has a name of its own.
- The proxy sends every request to `http://127.0.0.1:4747`, with the `Host` header as it came. One for another host is refused with 403 and what to change.
- The proxy waits for an answer for more than 25 seconds, which is how long the server may hold a request. For one that cuts off sooner, give `--max-wait` fewer seconds than it waits: `--max-wait 10`. With 0 the server holds no request, and a page asks once a second.
- Nothing but `localhost` is served without TLS: a browser keeps back from such a page what the shell needs.
- For pictures, `pages.example` must also be reachable from the computer itself, with a certificate it trusts.

For more than that, call `open` with parts of your own:

| Option | What the command gives it | Another one |
|---|---|---|
| `storage` | `openSqliteStorage` of [@agentpages/sqlite](../sqlite/README.md) | Any `Storage` |
| `wake` | `storage.across(createMemoryWake(), { everyMs: 100 })` | Any `Wake` that reaches every process of the server |
| `presences` | `createMemoryPresences({ timers, id })` | Any `Presences` that reaches every process of the server |
| `key` | Made once, in `secrets.json` | 32 characters or more that nobody can guess. Another key changes the ids of viewers |
| `authenticator` | `tokenAuthenticator({ subject, name, token })` | An `Authenticator` over your login. `/signin` is a part of `tokenAuthenticator`, so yours answers its own sign-in from `respond` |
| `capability` | `CAPABILITY` | `{ ...CAPABILITY, limits: { … } }`. `--max-wait` is its `maxWaitMs` |
| `limiter` | `unlimited` of [@agentpages/server](../server/README.md) | Any `RateLimiter` |
| `holds` | `HOLD_LIMITS` | `{ perPage, total }`: how many viewers one process lets wait |
| `assets`, `types` | `readAssets(folder)` | The same with your own CSS after `shellCss`, or with more types |

The files of `readAssets` are at `@agentpages/cli/assets/*`:

```ts
const { assets, types } = readAssets(new URL(".", import.meta.resolve("@agentpages/cli/assets/shell.js")));
```

## What it serves

| At | What | For whom |
|---|---|---|
| `POST /mcp` | MCP, over [@agentpages/mcp](../mcp/README.md) | An agent with the token |
| `GET /signin` | The page that signs a browser in | A browser |
| `POST /signin` | Answers `{ token }` with `{ session }`, or 401 | The sign-in page |
| `GET /p/{pageId}/{secret}` | The shell around a page | A browser |
| `GET /render/{pass}` | The document that frames a page for its picture | The browser of a render |
| `GET /assets/…` | The code of the shell | A browser |
| `POST /open`, `/host`, `/view` | What the shell asks of the Store, as an `Answer` | A browser on the main origin, or the one of a render |
| `GET {pageId}.{host}/frame#{ticket}` | A document that waits for a message of the shell and until the browser knows the size of the frame, then goes to the view | The iframe of the shell |
| `GET {pageId}.{host}/frame/{ticket}` | The view of a page, and nothing else | That document |

Any other host is refused with 403, in words that name the origin.

## Limits

[capability.ts](src/app/capability.ts) sets them. A document's state may grow to 32 MiB: one of 5,000 blocks starts near 1.8 MB and grows about 30 bytes an edit, so a year of a thousand edits a day stays under half of it. An update may be 256 KiB, a long paste. A merge or an edit beyond a limit is refused with `LimitExceeded` and changes nothing: an agent is told so, and the editor of a person stops saving and keeps their text on the screen, read only, until the page is opened again.

## Security

- **Origins.** A page runs on an origin of its own, `{pageId}.{host}`. A POST for a viewer must come from the main origin. A view that a browser loads in a tab, by its `Sec-Fetch-Dest`, is refused: there it would have no sandbox.
- **The session.** The server sets no cookie: a browser sends those to every port of `localhost`. The [shell](../shell/README.md) keeps the session in `localStorage`, which only the main origin reads, and sends it as `Authorization: Session <session>`. Without the header a viewer is anonymous, and a header that is wrong is refused with 401. Another token ends every session and leaves the ids of viewers as they are.
- **The ticket.** `/open` answers the address of the frame, which ends in a ticket for the view. The link and the viewer are sealed in it with AES-256-GCM, so the page learns neither. It lasts a minute, for one version of one page, and access is checked again when it is used.
- **The pass.** A render proves with a pass that it may read one page, for a minute, as a viewer nobody knows. It is sealed as a ticket is, with a key of its own: a page can read its ticket, and a ticket is never a pass. It is in the address of the document around the page, which the page cannot read, and goes with each request as `Authorization: Render <pass>`.
- **The policy.** A view gets the content security policy MCP Apps builds from its `csp`. A source that is not a plain scheme, host and port is left out, and so is one that covers the deployment. Every page may frame the origins of pages, and may be framed by the origin of the page it was opened `within`. What a frame holds first may be framed by any page: nothing of a page is in it.
- **Who is who.** An `Authenticator` says which person a request is from. `tokenAuthenticator` knows one person, as an agent by the token and as a viewer by the session, which is made from the token. So they read and write in a browser what their agent published.
- **First-use sign-in.** `agentpages mcp` assumes a single-user machine: it passes `http://localhost:<port>/signin#<token>` to the OS browser opener (`open`, `xdg-open`, or `cmd /c start`), matching the foreground server printing the link. Before sending the bearer token to `POST /mcp`, it checks `GET /signin` without credentials so foreign servers on the port do not receive the token.
- **Logs.** The logger gets every record of the Store, and one `HttpRecord` for each other HTTP request, which names the route and never the path. A request that `/open`, `/host` or `/view` passed to the Store has the record of the Store alone, and a cursor that moves has none.

## Where things are

| Folder | What it holds |
|---|---|
| `app` | `open`, its options, the log and the capability |
| `cli` | `run`, and the types it publishes, with the origin their scripts come from: `types.ts` |
| `auth` | The `Authenticator`, the token and the secrets |
| `http` | Routes, refusals and the checks of a browser's POST |
| `main` | What the main origin serves |
| `frame` | What the origin of a page serves: the document that opens the view, the ticket and the policy |
| `render` | The pass, and the document around a page for its picture |
| `open` | Opening a page for a viewer |
| `types` | Publishing the types of the server |
