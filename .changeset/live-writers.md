---
"@agentpages/protocol": minor
"@agentpages/server": minor
"@agentpages/prose": minor
"@agentpages/conformance": minor
---

Nobody writes into a live document as someone else. A `LiveModel` has `writers`, which says under which names an update writes, and a Store refuses a name that another caller wrote under first with the code `writer_taken`. `prose` names the Yjs clients, and refuses letters where the document has others of the same client.
