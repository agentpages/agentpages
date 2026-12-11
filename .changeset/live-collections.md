---
"@agentpages/protocol": minor
"@agentpages/server": minor
"@agentpages/client": minor
"@agentpages/conformance": minor
"agentpages": minor
---

Add live collections. A type declares a collection `live` under a model; its documents hold a state that updates merge into, by the commit ops `merge` and `restore`, and every revision can be listed with `state/history` and read with `state/get`. A `Change` can carry an `update` and `notices`. The `state` capability gains `maxUpdateBytes`, `maxLiveBytes` and `models`. A Store takes its models as a port, `models`, and has `edit` and `read` for an agent's work on a live document. A client follows one with `state.live`. `storeSuite` gains the cases of live documents and exports `lettersModel` for them.
