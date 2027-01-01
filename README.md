# agentpages

An open protocol and runtime for pages that agents publish. A host renders the page in a sandboxed iframe; the page gets shared state, viewer identity and files; agents publish, version, share and discuss pages through an MCP server. It extends [MCP Apps](https://modelcontextprotocol.io/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp), so it works with any agent, harness or frontend.

> Status: protocol 0.1 draft. Nothing is published.

## Quickstart

You need Node 22.16 or later, pnpm, and Chrome or Firefox.

Nothing is published to npm yet. Build from a checkout once and point Codex or Claude Code at the bin script:

```sh
pnpm install
pnpm build
codex mcp add agentpages -- node /path/to/agentpages/packages/agentpages/bin/agentpages.js mcp
claude mcp add agentpages -- node /path/to/agentpages/packages/agentpages/bin/agentpages.js mcp
```

Once published to npm, the setup is one line:

```sh
codex mcp add agentpages -- npx -y agentpages mcp
claude mcp add agentpages -- npx -y agentpages mcp
```

`agentpages mcp` starts the local server in the background if it is not running (safe when several clients launch it at once), reads the token from `~/.agentpages/secrets.json`, opens your browser already signed in on first use, and relays MCP over stdio. Run `agentpages signin` if you ever need the browser sign-in link again.

Then ask the agent: "Make a document on agentpages with a launch plan, and give me its link." Open the link and type while it works.

`pnpm exec playwright install --only-shell chromium` lets the agent see its pages.

To run the server in the foreground and connect over HTTP with a bearer token (or self-host behind a proxy with `--origin`), stop the background server first (otherwise `pnpm start` fails with `EADDRINUSE`) or pass `--port`, then run `pnpm start`. `pnpm start --help` shows the flags. More in [packages/agentpages](packages/agentpages/README.md).

## Read on

- Protocol: [spec/agentpages.md](spec/agentpages.md)
- The words we use: [spec/glossary.md](spec/glossary.md)
- Features: [spec/features.md](spec/features.md)
- How we work: [AGENTS.md](AGENTS.md)

## Packages

| Package | Role | May depend on |
|---|---|---|
| `@agentpages/protocol` | Wire protocol types and validators | nothing |
| `@agentpages/storage` | The storage port of a Store, as types | nothing |
| `@agentpages/client` | Page-side bridge inside the iframe | protocol |
| `@agentpages/host` | Framework-free host runtime | protocol |
| `@agentpages/react` | React bindings | host |
| `@agentpages/server` | The Store: its behavior, its ports and two adapters | protocol, storage |
| `@agentpages/sqlite` | A storage adapter that keeps a Store in a SQLite file | storage |
| `@agentpages/conformance` | Tests that every Store and storage adapter must pass | protocol, storage |
| `@agentpages/mcp` | MCP server of a Store, for agents | protocol, server |
| `@agentpages/shell` | The browser shell around a view. Private: it ships inside `agentpages` | protocol, host |
| `@agentpages/prose` | The document model: its schema, Markdown, and how an agent reads and edits it | protocol |
| `@agentpages/things` | What live documents of things share: ids, kinds, places and properties, and how edits merge | protocol |
| `@agentpages/board` | The model of whiteboards: their elements and where they are, and how an agent edits and reads them | protocol, things |
| `@agentpages/deck` | The model of slides: their elements, properties and theme | protocol, prose, things |
| `@agentpages/doc` | The document type and its editor | protocol, client, prose |
| `@agentpages/parts` | What the views of the types are made of | protocol, client |
| `@agentpages/whiteboard` | The type of whiteboards and the view that shows them | protocol, client, board, parts |
| `@agentpages/pptx` | Writes a measured deck as an editable PowerPoint file | nothing |
| `@agentpages/slides` | The type of slides, their view and the browser export | protocol, client, prose, deck, parts, pptx |
| `@agentpages/renderer` | The renderer of a Store: pictures of pages, taken in Chromium | protocol, server |
| `agentpages` | A Store, its host, the document editor and the views of slides and whiteboards as one local server | protocol, storage, server, sqlite, mcp, prose, deck, doc, slides, board, whiteboard, shell, renderer |

## License

AGPL-3.0-only
