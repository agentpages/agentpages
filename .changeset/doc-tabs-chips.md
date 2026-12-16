---
"@agentpages/protocol": minor
"@agentpages/prose": minor
"@agentpages/server": minor
"@agentpages/doc": minor
---

Add tabs, chips and versions to documents. `doc_edit` and `doc_read` take a `tab`; `doc_read` takes a `revision` and the views `since` and `tabs`; a quote takes `all`. Markdown has chips of dates, people, choices and tabs, named by the collections `tabs`, `enums` and `people`. The editor lists the tabs, shows chips with their menus, and restores earlier versions. `createDocSession` takes the tab it keeps.
