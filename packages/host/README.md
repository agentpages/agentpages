# @agentpages/host

The host's half of the page bridge of the [agentpages protocol](../../spec/agentpages.md): it serves one view, a page in a sandboxed iframe, for one viewer. It needs no framework and depends only on `@agentpages/protocol`.

```ts
import { mount } from "@agentpages/host";

const mounted = mount({ frame, url, viewId, version, capability, access, link, on });

await mounted.close();
```

`url` is the link the viewer presented, `viewId` a UUID to keep for as long as the viewer has the page open here, over all its versions, `version` the version the frame shows, `capability` the one the Store advertises, and `access` the `viewerAccess` that `pages_open` answered. `link` is the way to the Store for this viewer: `host` runs a host operation and `view` a method the view called. Neither rejects: a transport failure is an `Unavailable` answer.

## What it does

- It answers `ui/initialize` with the capability, without `render` and with `access`, and a `ping` with `{}`.
- It answers `ui/open-link` with `{}` and a `link` event, or with `InvalidParams` when the `url` is not one to open.
- It passes every other request of the view to `link.view`, once, with the `url` and a `requestId` it chose. The Store decides which methods exist. The view never gets the `url`.
- It asks `link.host` for `pages_heads` at once, and from then on lets the Store hold the request until the heads are new, for at most `maxWaitMs`. Two never overlap. It asks again at once after new heads, and otherwise a second after it last asked. After each retryable failure in a row it waits longer, up to about `syncIntervalMs`, and the first answer ends that. Answers that say nothing of the page are skipped.
- All tabs and windows of a browser have at most 3 requests held at a time, so that the views always have a connection left. A host without a place asks once a second until it gets one.
- It does so only while the viewer can see the page. When they no longer can, it aborts the signal it gave `link.host` with the request. When they can again, it asks at once and sends the commits that came meanwhile.
- When the Store advertises `liveChanges`, it fetches the commits after the last `seq` it sent an initialized view, at first the last commit alone, and sends each as `agentpages/state/committed`, page after page until it has sent the `seq` of the heads. A failed fetch is asked again from the same `seq` at the next heads. `ResyncRequired` skips to the last commit. A view that gets a commit after one it lacks fetches what is between, or resyncs.
- When the Store advertises `presence`, each request for the heads names the view, and its answer says who else is here. The host tells the view with `agentpages/presence/others` when that changes, and that nobody is here while the Store does not answer.
- It sends what the view sets with `presence_set`, beside the request the Store holds: one at a time, only the newest, at most every `nextMs`, and once a second while nobody else is present. While the viewer cannot see the page it sends the newest again every 2 seconds, for 4 minutes, and at once when they can see it again. What the Store did not get goes again after a wait that grows, as the newest there is then.
- It pings an initialized view, and again `requestTimeoutMs` after each answer.
- Before `ui/notifications/initialized` it sends nothing of its own.
- Given `open`, it advertises `frames`: `agentpages/frames/open` opens another page by its link for the same viewer, and the host serves that page as a view of its own, without frames, over the messages the view passes along. `close` closes those too.

## Events

`on` is called with what the shell around the view must act on.

| Event | When | What the shell does |
|---|---|---|
| `version` | The page has another current version | Mounts that version |
| `closed` | `pages_heads` answered `NotFound` or `Forbidden` | Closes the view |
| `comments` | The first count of comments came, or another one | Lists the threads |
| `unresponsive` | A ping got no answer in `requestTimeoutMs` | Offers a reload |
| `compose` | The viewer chose letters to comment on | Opens a comment on them |
| `select` | The viewer chose the words of a thread | Shows that thread |

`threads` tells the view which threads on its words are open, once it is initialized and on every call after.
| `link` | The view asks to open a web or mail address | Opens it if the viewer has just clicked, or shows it to them |

A page is untrusted, so whether a `link` is opened is up to the shell (SEC-8, SEC-9 of the spec).

After `version` or `closed` the host asks for no more heads. After `unresponsive` it pings no more and keeps the rest going.

`close` stops all of it, sends `ui/resource-teardown` to a view that is initialized and responsive, waits for the answer at most `requestTimeoutMs`, and stops listening.

## Ports

`serve(serving, ports)` is the same without a DOM: `ports` are a `Port` to the view, `Timers`, a steady time, a `Sight` that tells whether the viewer can see the page, `Places` that tell whether the Store may hold one more request of this browser, a source of UUIDs and a random source. `mount` is `serve` with the ports of a browser, whose `Places` are three [Web Locks](https://developer.mozilla.org/docs/Web/API/Web_Locks_API) of the origin. It hears only messages whose source is `frame.contentWindow` and whose origin is that of `frame.src`, and posts to that origin only. `postTo(frame)` posts there what is no message of the bridge.

## Where things are

| Folder | What it holds |
|---|---|
| `serve` | `serve`, and the answers to a view's requests |
| `heads` | The chain of `pages_heads`, what its answers mean, and the commits it sends the view |
| `presence` | What the view shows the others, and what it is told of them |
| `liveness` | The pings |
| `dom` | `mount` |
