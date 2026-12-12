---
"@agentpages/slides": minor
"@agentpages/deck": minor
"@agentpages/protocol": minor
"agentpages": minor
---

Add the type of slides and its view: a deck is drawn from its live documents, in a strip and on a stage, with a full-screen show.

A view may ask for `fullscreen` in its `permissions`. A shell asks for the heads of a page five times a second, so that a change shows within 300 ms. `readSlide` and `readDeck` replace the `read` of a document of `@agentpages/deck`.
