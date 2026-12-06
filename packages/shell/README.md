# @agentpages/shell

The browser shell around a view of the [agentpages protocol](../../spec/agentpages.md): the frame, its notices and its comments. It needs no framework. It is private and ships inside [agentpages](../agentpages/README.md).

```ts
import { mountShell } from "@agentpages/shell";

mountShell(document);
```

## What the server sends

`mountShell` fills the body of a document that holds no more than this, at the link the viewer presented:

```html
<!doctype html>
<html lang="en" data-visitor="viewer">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" href="/assets/shell.css">
    <script type="application/json" id="deployment">{ "capability": { } }</script>
    <script type="module" src="/assets/shell.js"></script>
  </head>
  <body></body>
</html>
```

`data-visitor` is `viewer` or `anonymous`. `capability` is the one the Store advertises, with `<` written as `<`. The shell needs a policy of `script-src 'self'; style-src 'self'; connect-src 'self'` and the frames' origins in `frame-src`: it has no inline script or style.

`shell.css` is the package's `@agentpages/shell/shell.css`.

## What it does

- `httpLink` posts to `/host`, `/view` and `/open`. Whatever is not an `Answer` is `Unavailable`.
- It opens the page, shows it in a sandboxed frame and serves it with [@agentpages/host](../host/README.md). The frame is allowed the browser features the version asks for, at its own origin.
- A new version lets the old view finish, then takes the place of it. A reload takes its place at once.
- An opening or a list that failed for now is asked again a second later. Of two openings, or two lists, only the last one counts.
- A comment keeps its `opId` until it succeeds or the viewer changes its text, so sending it again never adds it twice.

## Where things are

| Folder | What it holds |
|---|---|
| `link` | `httpLink` |
| `machine` | `createShell`: the page's part of the state machine |
| `comments` | The comments' part of it: the threads and the drafts |
| `asking` | When to ask again, and which answer counts |
| `dom` | `mountShell`, and what puts a `Screen` into the document |
