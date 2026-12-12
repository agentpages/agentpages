---
"@agentpages/protocol": minor
"@agentpages/prose": minor
"@agentpages/doc": minor
---

Documents get underline, highlight and text colour, alignment, toggles, footnotes, a table of contents, and a font and width of their own. What stands in a line and is no word, such as the number of a footnote, is an atom: one embedded object of a closed list of kinds, which keeps to its place when people edit at once. A link names its letters by their ids, so it never spreads to other words. `doc_edit` gains the ops `move`, `set`, `format`, `split` and `join`. The editor gets a bubble over selected words, a handle and a menu for each block, a slash menu, a box for links and a menu of the page's style.
