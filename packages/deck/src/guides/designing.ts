/** What makes a good deck, and how to change one that others work on. The block of JSON is the `ops` of one `deck_edit`. */
export const DESIGNING = `# Designing a deck

## The story

- Write the titles first, each a short sentence with the one point of its slide: "Delivery takes twice as long as promised", not "Delivery". Read in order, they tell everything. A second point is a second slide.
- Say early what people most need to know and what they must decide, and end with that decision, not with thanks.
- A slide shows few words, and the notes have what the speaker says: whole sentences, with the numbers behind them. A list has two to four items of a few words each.
- Write only what you were given or can work out, and check your sums. Never fill a gap with a number of your own: ask.

## The look, before any slide

Set the theme and a layout for each sort of slide first, then fill the layouts. So every slide stands on the same lines, one \`set\` changes them all, and people can add slides that fit. In the theme, the kind \`slide\` is what all slides share.

This deck is about trams. For yours, choose colors and a font that suit its subject and its people, and the layouts it needs.

\`\`\`json
[
  { "op": "set", "target": { "theme": true }, "attrs": {
    "colors": { "ground": "#f6f1e7", "ink": "#17262b", "quiet": "#5b6a6e", "accent": "#c2452d", "deep": "#17343b" },
    "kinds": {
      "slide": { "background": "var(--ground)", "color": "var(--ink)", "font-family": "Avenir Next, Segoe UI, sans-serif", "font-size": "44px", "line-height": "1.35" },
      "h2": { "font-size": "72px", "line-height": "1.12" },
      "th": { "font-size": "32px", "color": "var(--quiet)", "text-align": "left" },
      "td": { "border-top": "2px solid #d8d0c0" }
    },
    "styles": { "figure": { "font-size": "180px", "font-weight": "700", "line-height": "1.1", "color": "var(--accent)" } },
    "layouts": {
      "opening": "<section style='background:var(--deep); color:var(--ground); display:flex; flex-direction:column; justify-content:space-between; padding:110px 120px'><p id='occasion'>For whom, and when</p><h1 id='title' style='font-size:136px; line-height:1.05'>What it comes down to</h1></section>",
      "point": "<section style='display:grid; grid-template-columns:620px 1fr; column-gap:120px; padding:110px 120px'><h2 id='title'>The point</h2><ul id='items' style='align-self:center; font-size:56px; row-gap:48px'><li>Why it is so</li></ul></section>",
      "wide": "<section style='display:flex; flex-direction:column; row-gap:56px; padding:110px 120px'><h2 id='title'>What the numbers say</h2><div id='main' style='flex:1; min-height:0'>A chart or a table</div></section>",
      "numbers": "<section style='display:flex; flex-direction:column; padding:110px 120px'><h2 id='title'>What the numbers say</h2><div style='flex:1; display:flex; justify-content:space-between; align-items:center'><div><p id='first' class='figure'>12</p><p id='first-is'>of what</p></div><div><p id='second' class='figure'>34</p><p id='second-is'>of what</p></div><div><p id='third' class='figure'>56</p><p id='third-is'>of what</p></div></div></section>",
      "ask": "<section style='background:var(--accent); color:#ffffff; display:flex; flex-direction:column; justify-content:space-between; padding:110px 120px'><h2 id='ask' style='font-size:136px; line-height:1.05'>What to decide</h2><p id='why' style='font-size:52px'>What follows from it</p></section>"
    }
  } },
  { "op": "insert", "at": { "deck": true }, "side": "end", "content": { "slides": [
    { "layout": "opening", "words": { "occasion": "City trams, board, spring", "title": "More trams, fewer riders" }, "notes": "<p>Two numbers matter today: we run more, and we carry less.</p>" },
    { "layout": "wide", "words": { "title": "The fare rise in March cost us riders", "main": "<chart>{\\"mark\\":\\"bar\\",\\"x\\":\\"month\\",\\"y\\":[\\"riders\\"],\\"highlight\\":\\"March\\",\\"labels\\":true,\\"axis\\":false,\\"colors\\":[\\"var(--accent)\\"]}\\n\\nmonth,riders\\nJanuary,48\\nFebruary,47\\nMarch,39\\nApril,38</chart>" } },
    { "layout": "wide", "words": { "title": "Only the coast line still grows", "main": "<table style='width:100%; height:100%'><tr><th>Line</th><th style='text-align:right'>Riders</th></tr><tr><td>Coast</td><td style='text-align:right'>+4%</td></tr><tr><td>City</td><td style='text-align:right'>−9%</td></tr></table>" } }
  ] } }
]
\`\`\`

- Titles are 64 px or more, other words 40 or more, and only a label or a source is 28. Dark words on light or light on dark, also over a picture.
- One accent, for what matters most on a slide. Where everything has it, nothing has.
- The one thing of a slide takes all the room there is. When half a slide is empty, it wants another layout: larger words, a number, a picture.
- Let neighbours differ: after two slides with words, a number, a chart or a picture.

## Numbers

A chart shows how numbers move or compare, a table lets people look one up, and a number that says it alone stands alone. The title says what they mean.

- \`mark\` is \`bar\`, \`line\`, \`area\` or \`point\`. The rows follow an empty line. \`highlight\` is the one to look at. \`labels\` writes the values, and then no axis is needed.
- A table has at most five columns and seven rows, numbers to the right.

## Before you say it is done

Look at each slide with \`pages_render\`, one after the other, as from the back of a room. Is its point clear in three seconds? Can everything be read? Is it full but not crowded? Mend the theme or the layout when several slides have the same fault.

## A deck that others work on

Change what you were asked to, with the smallest op that does it: words, a cell and a style each have their own. A slide that is written anew loses what somebody is doing to it. Keep to the colors, styles and layouts that are there. On \`guard_mismatch\`, look at \`current\`, keep what they wrote, and make your change to that. \`force\` is only for what you made yourself.`;
