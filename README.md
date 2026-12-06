# agentpages

An open protocol and runtime for pages that agents publish. A host renders the page in a sandboxed iframe; the page gets shared state, viewer identity and files; agents publish, version, share and discuss pages through an MCP server. It extends [MCP Apps](https://modelcontextprotocol.io/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp), so it works with any agent, harness or frontend.

> Status: protocol 0.1 draft. `@agentpages/protocol` implements its types, `@agentpages/server` the pages, types, state, trees, identity, files, comments and heads of a Store, `@agentpages/sqlite` keeps a Store in a SQLite file, `@agentpages/host` serves a view of a page from the host's side, `@agentpages/mcp` serves a Store over MCP, without a transport, and `agentpages` is the command that serves a Store, its host and the shell to this computer. The client, react and doc packages are placeholders. Nothing is published.

## Quickstart

You need Node 22.16 or later, pnpm, and Chrome or Firefox.

```sh
pnpm install
pnpm build
pnpm start
```

It prints two lines to use once each: a `claude mcp add …` command that connects Claude Code, and a sign-in link to open in the browser. Then ask the agent: "Publish a page on agentpages that says hello, and give me its link."

`pnpm start --help` shows the flags. More in [packages/agentpages](packages/agentpages/README.md).

## Read on

- Protocol: [spec/agentpages.md](spec/agentpages.md)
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
| `@agentpages/doc` | The document type and its editor | protocol, client |
| `agentpages` | A Store, its host and the document editor as one local server | protocol, storage, server, sqlite, mcp, doc, shell |

## License

Apache-2.0
