---
"@agentpages/protocol": minor
"@agentpages/server": minor
"@agentpages/mcp": minor
"@agentpages/prose": minor
"@agentpages/doc": patch
"@agentpages/shell": patch
"agentpages": patch
---

An agent can put a refused call right from the refusal alone. The input of a tool is closed: a field it does not have, an empty list of ops, a blank text and an id that is not there are refused, where they were ignored before. Each refusal names every problem at once, by its path, with what came, what is allowed and the ids or the text there are now. An unknown tool, a malformed call and a Store that throws are failed tool results, and the text of one is its message in place of JSON.
