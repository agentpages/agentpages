# HTML

`readHtml` turns the HTML and CSS of an agent into slides, and `writeSlide` and `writeTheme` turn them back. [The spec](../../../../spec/agentpages.md#58-decks) says what becomes what. No browser is needed.

| Folder | Does |
|---|---|
| [source](source) | HTML to a tree with lines and columns, by htmlparser2 |
| [css](css) | Rules, selectors and values, by css-tree |
| [look](look) | What an element looks like: cascade, inheritance, variables |
| [values](values) | A value of CSS to the one form that a property has |
| [build](build) | The tree to elements, words, lists, tables, charts and drawings |
| [share](share) | What elements share to styles of the theme; ids |
| [write](write) | The model to HTML |
| [drawing.ts](drawing.ts), [item-tree.ts](item-tree.ts) | What a drawing may be made of, and items as the lists they make |
| [fill.ts](fill.ts) | Words into a layout, and the faults of the whole back to their place in those words |
| [faults](faults) | Refusals, and the budget that bounds hostile input |

Reading runs in the order of the table. Nothing throws but `Unfit`, for a value that cannot be kept, and `TooMuch`, for HTML that is not read to its end. Both end as faults. Words have no place in the model yet, so `contents` returns them by the id of their element.
