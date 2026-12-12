# @agentpages/deck

The model of slides of [agentpages](../../README.md): what a slide and a theme hold, and how the edits of several people to them merge. It knows no Store and no DOM. [The spec](../../spec/agentpages.md#62-the-deck-and-slide-models) says what its bytes are.

| Folder | Holds |
|---|---|
| [properties](src/properties) | Every property of a look ([styles.ts](src/properties/styles.ts)) and every attribute ([attributes.ts](src/properties/attributes.ts)), each with a rule: what it may be, and the same in words |
| [elements](src/elements) | The kinds of elements, and which attributes each has |
| [theme](src/theme) | Colours, fonts and shared looks |
| [html](src/html) | A slide as an agent writes it: HTML and CSS in, the model out, and back |

`styleFault(name, value)`, `elementFault(kind, [name, value])` and `slideFault(name, value)` return nothing for what can be stored. Otherwise they say what was received and what is allowed, which `faultMessage` puts in words. A new property is a new line of one table.
