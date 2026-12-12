---
"@agentpages/protocol": minor
"@agentpages/server": minor
"@agentpages/mcp": minor
"@agentpages/doc": minor
"agentpages": patch
---

An agent loads a small core and reads the rest by topic. A type has `guides`, a text for each topic, in place of `instructions`. `TypeInfo` names the `topics`, and the new tool `types_guide` returns the texts an agent asks for. A refusal with a `code` carries the `topic` that teaches the fix.

How to choose ids, repeat a call and read on is said once, in the `instructions` of the MCP server, and no longer in the description of each tool. The input schema of `doc_edit` lists its ops as one object with each field once, whose `op` names the fields that go with each. An op of the wrong form is refused with the code `op_form`, in words that name the op and the field. And no input schema names its dialect, which MCP takes for 2020-12.
