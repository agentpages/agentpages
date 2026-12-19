/** What makes a good deck, and how to change one that others work on. The block of JSON is the `ops` of one `deck_edit`. */
export const DESIGNING = `# Designing a deck

## The story

- Write the titles first, each a short sentence with the one point of its slide: "Delivery takes twice as long as promised", not "Delivery". Read in order, they tell everything. A second point is a second slide.
- Say early what people most need to know and what they must decide, and end with that decision, not with thanks.
- A slide shows few words, and the notes have what the speaker says: whole sentences, with the numbers behind them. A list has two to four items of a few words each.
- Write only what you were given or can work out, and check your sums. Never fill a gap with a number of your own: ask.

## The look, before any slide

A deck without layouts of its own has ten to fill, from \`title\` to \`closing\`. They take four colors and two fonts from the theme, and look right at any length that a slide should have. Choose those for the subject and its people, and set them first, with your own values in the place of each …:

\`\`\`
{ "op": "set", "target": { "theme": true }, "attrs": { "colors": { "paper": "#…", "ink": "#…", "accent": "#…", "muted": "#…" }, "fonts": { "head": "…", "body": "…" } } }
\`\`\`

Then fill the layouts. This deck is about trams:

\`\`\`json
[
  { "op": "insert", "at": { "deck": true }, "side": "end", "content": { "slides": [
    { "layout": "title", "words": { "title": "More trams, fewer riders", "subtitle": "City trams, board, spring" }, "notes": "<p>Two numbers matter today: we run more, and we carry less.</p>" },
    { "layout": "numbers", "words": { "title": "We run more and carry less", "first": "+12%", "first-is": "trams on the road since January", "second": "−21%", "second-is": "riders in the same months" } },
    { "layout": "wide", "words": { "title": "The fare rise in March cost us riders", "main": "<chart>{\\"mark\\":\\"bar\\",\\"x\\":\\"month\\",\\"y\\":[\\"riders\\"],\\"highlight\\":\\"March\\",\\"labels\\":true,\\"axis\\":false,\\"colors\\":[\\"var(--accent)\\"]}\\n\\nmonth,riders\\nJanuary,48\\nFebruary,47\\nMarch,39\\nApril,38</chart>" } },
    { "layout": "title-body", "words": { "title": "Short trips went first", "body": "<ul><li>A short trip costs as much as a long one</li><li>Season tickets held</li><li>Only the coast line grew</li></ul>" } },
    { "layout": "closing", "words": { "title": "Take back the rise on short trips", "subtitle": "It costs 40 thousand a month. The council votes on 3 May." } }
  ] } }
]
\`\`\`

- \`paper\` is the ground and \`ink\` the words on it, dark on light or light on dark. \`accent\` is a strong color on which \`paper\` can be read, since whole slides have it. \`muted\` is for small words, and still easy to read.
- Make a layout of your own only for a sort of slide that none of them is for. It is the HTML of one \`<section>\` under \`layouts\` in the theme. With it the ten are gone, so set all that the deck needs.
- Titles are 64 px or more, other words 40 or more, and only a label or a source is 28. Dark words on light or light on dark, also over a picture.
- One accent, for what matters most on a slide. Where everything has it, nothing has.
- When half a slide is empty, it wants another layout: a number, a quote, a chart or a picture.
- Let neighbours differ: after two slides with words, a number, a chart or a picture.

## Numbers

A chart shows how numbers move or compare, a table lets people look one up, and a number that says it alone stands alone. The title says what they mean.

- \`mark\` is \`bar\`, \`line\`, \`area\` or \`point\`. The rows follow an empty line. \`highlight\` is the one to look at. \`labels\` writes the values, and then no axis is needed.
- A number that goes from one to another, such as 9 days now, 5 promised and 4 from November, is the layout \`numbers\`, not a list.
- A table has at most five columns and seven rows. Numbers stand to the right: \`<td style="text-align:right">\`, and their \`<th>\` too. One of few rows fills the layout \`wide\` as \`<table style="height:100%">\`.

## Before you say it is done

Check each title against what is under it: the fastest, the most and every sum must be so in the rows and figures of its own slide.

Look at each slide with \`pages_render\`, one after the other, as from the back of a room. Is its point clear in three seconds? Can everything be read? Is it full but not crowded? Mend the theme or the layout when several slides have the same fault.

## A deck that others work on

Change what you were asked to, with the smallest op that does it: words, a cell and a style each have their own. A slide that is written anew loses what somebody is doing to it. Keep to the colors, styles and layouts that are there. On \`guard_mismatch\`, look at \`current\`, keep what they wrote, and make your change to that. \`force\` is only for what you made yourself.
`;
