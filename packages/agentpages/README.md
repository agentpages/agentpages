# agentpages

A Store of the [agentpages protocol](../../spec/agentpages.md), its MCP server and its host, for one person on one computer.

## The command

`agentpages [--port 4747] [--data ~/.agentpages]` serves until it gets SIGINT or SIGTERM. Then it gives the requests it has 5 seconds.

- It listens on 127.0.0.1 and ::1 only, and serves `http://localhost:<port>`. A link holds the port, so keep one port for one data directory.
- The data directory holds `pages.sqlite` and `secrets.json`, which is made once. It is made for its user alone.
- It takes pictures of pages when Chromium is installed: `pnpm exec playwright install --only-shell chromium`, about 100 MB. It looks once, at its start, and without it agents have no `pages_render`.
- It writes how to connect an agent and a browser to the standard error, and the log to the standard output, as JSON, one object a line.

`bin/agentpages.js` calls `run`. The build bundles `browser` with [@agentpages/shell](../shell/README.md) into `dist/assets`, and copies the view of [@agentpages/doc](../doc/README.md) there. `run` reads them at its start.

## The handler

```ts
import { open } from "agentpages";

const app = await open({ storage, origin: "http://localhost:4747", secrets, clock, logger, assets, types });

const response = await app.fetch(request);
```

`open` opens no socket: an HTTP server passes it each request, with the host the request named in its URL. It publishes every type of `types` that is missing or changed, and rejects when it cannot, or when one names a source that [its policy](#security) would leave out. Two versions of this package that share one storage publish their types again at each start: do not run them together. With `startBrowser` it renders pages, through [@agentpages/renderer](../renderer/README.md), and `close` ends the render that runs. `sweep` clears up to 1000 records that are past their retention; call it again until it resolves with 0.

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
| `GET {pageId}.{host}/frame/{ticket}` | The view of a page, and nothing else | The iframe of the shell |

Any other host is refused with 403.

## Limits

[capability.ts](src/app/capability.ts) sets them. A document's state may grow to 32 MiB: one of 5,000 blocks starts near 1.8 MB and grows about 30 bytes an edit, so a year of a thousand edits a day stays under half of it. An update may be 256 KiB, a long paste. A merge or an edit beyond a limit is refused with `LimitExceeded` and changes nothing: an agent is told so, and the editor of a person stops saving and keeps their text on the screen, read only, until the page is opened again.

## Security

- **Origins.** A page runs on an origin of its own, `{pageId}.{host}`. A POST for a viewer must come from the main origin. A view that a browser loads in a tab, by its `Sec-Fetch-Dest`, is refused: there it would have no sandbox.
- **The session.** The server sets no cookie: a browser sends those to every port of `localhost`. The [shell](../shell/README.md) keeps the session in `localStorage`, which only the main origin reads, and sends it as `Authorization: Session <session>`. Without the header a viewer is anonymous, and a header that is wrong is refused with 401. Another token ends every session and leaves the ids of viewers as they are.
- **The ticket.** `/open` answers the address of the view, which holds a ticket. The link and the viewer are sealed in it with AES-256-GCM, so the page learns neither. It lasts a minute, for one version of one page, and access is checked again when it is used.
- **The pass.** A render proves with a pass that it may read one page, for a minute, as a viewer nobody knows. It is sealed as a ticket is, with a key of its own: a page can read its ticket, and a ticket is never a pass. It is in the address of the document around the page, which the page cannot read, and goes with each request as `Authorization: Render <pass>`.
- **The policy.** A view gets the content security policy MCP Apps builds from its `csp`. A source that is not a plain scheme, host and port is left out, and so is one that covers the deployment. Every page may frame the origins of pages, and may be framed by the origin of the page it was opened `within`.
- **Who is who.** An `Authenticator` says which person a request is from. `tokenAuthenticator` knows one person, as an agent by the token and as a viewer by the session, so they read and write in a browser what their agent published.
- **Logs.** The logger gets every record of the Store, and one `HttpRecord` for each HTTP request, which names the route and never the path.

## Where things are

| Folder | What it holds |
|---|---|
| `app` | `open`, its options, the log and the capability |
| `cli` | `run`, and the types it publishes, with the origin their scripts come from: `types.ts` |
| `auth` | The `Authenticator`, the token and the secrets |
| `http` | Routes, refusals and the checks of a browser's POST |
| `main` | What the main origin serves |
| `frame` | What the origin of a page serves: the ticket and the policy |
| `render` | The pass, and the document around a page for its picture |
| `open` | Opening a page for a viewer |
| `types` | Publishing the types of the server |
