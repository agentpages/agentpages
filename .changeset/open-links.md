---
"@agentpages/protocol": minor
"@agentpages/client": minor
"@agentpages/host": minor
"@agentpages/doc": minor
"agentpages": minor
---

Links of a page open. A host answers `ui/open-link` and reports a `link` event, and `client.openLink(url)` asks for it. The command opens a link in a new tab when the viewer has just clicked, and shows any other for them to open or dismiss. The document editor opens a link with a click when it is read-only and with ⌘-click or Ctrl-click otherwise: `mountDocEditor` takes `openLink`. A page's frame no longer loads in a tab of its own.
