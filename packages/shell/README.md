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
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>agentpages</title>
    <link rel="stylesheet" href="/assets/shell.css">
    <script type="application/json" id="deployment">{ "capability": { } }</script>
    <script type="module" src="/assets/shell.js"></script>
  </head>
  <body></body>
</html>
```

`capability` is the one the Store advertises. The shell needs a policy of `script-src 'self'; style-src 'self'; connect-src 'self'` and the frames' origins in `frame-src`: it has no inline script or style.

`shell.css` is the package's `@agentpages/shell/shell.css`.

The page at `/signin` is the same without `deployment`, and its script calls `mountSignin(document)`. The sign-in link is `/signin#<token>`. `mountSignin` takes the token out of the address, posts `{ token }` to `/signin`, and keeps the `session` of the answer in `localStorage`, under `agentpages.session`.

The page a picture is taken of has `url`, `version`, `src` and `pass` beside the `capability`, and its script calls `mountRender(document)`. It shows the same frame with nothing around it, and asks with `Authorization: Render <pass>`.

## What it does

- `httpLink` posts to `/host`, `/view` and `/open`. It sends the session the browser keeps as `Authorization: Session <session>`. Status 401 signs the viewer out. Whatever else is not an `Answer` is `Unavailable`.
- It opens the page, shows it in a sandboxed frame and serves it with [@agentpages/host](../host/README.md). The `src` of a page is a document that waits for a message and then goes to the view: once it has loaded, the shell gives the frame the focus, unless the viewer has it elsewhere in the shell, and then posts `"open"`. The frame is allowed the browser features the version asks for, at its own origin. A page shown in it opens through `/open` with `within`, the frame's origin, which may then frame it.
- A new version lets the old view finish, then takes the place of it, a second later if the last opening ended the same way. A reload takes its place at once.
- An opening or a list that failed for now is asked again a second later. Of two openings, or two lists, only the last one counts.
- It lists the threads when the host counts the comments, and stops when the viewer loses the page.
- A comment with the same text keeps its `opId` until it succeeds, so sending it again never adds it twice.
- It opens a link of the page in a new tab when the viewer has just clicked or typed (`navigator.userActivation`). Otherwise it shows the address over the page, one at a time, for them to open or dismiss.
- A viewer who is signed out loses the frame, and keeps the comments with what they were writing.
- It tells the view which threads on its words are open and which one the viewer chose, and opens a comment on the letters the viewer chose in the view. A thread shows the words it is on now, or those it was on, struck through, once they are gone. A comment or a reply can be sent to the agent too.

## Where things are

| Folder | What it holds |
|---|---|
| `link` | `httpLink` |
| `session` | The session the browser keeps, and signing in |
| `machine` | `createShell`: the page's part of the state machine |
| `comments` | The comments' part of it: the threads and the drafts |
| `asking` | When to ask again, and which answer counts |
| `dom` | `mountShell`, `mountRender` and `mountSignin`, and what puts a `Screen` into the document |
