/** Slides with every kind of element that a view draws itself: charts, shapes, lines, tables, lists, crops, drawings and frames. */
export const DRAWN = `<style>
:root{--ink:#14213d;--paper:#fbf8f3;--accent:#d9482b;--sea:#2e86ab;--soft:#6b7280}
section{background:var(--paper);color:var(--ink);font:400 32px/1.4 "Avenir Next",Avenir,sans-serif;padding:96px 112px}
h2{font:700 72px/1.1 Georgia,serif;letter-spacing:-.01em}
.panel{position:absolute;top:296px;width:800px;height:640px;font-size:24px}
.node{position:absolute;width:320px;height:140px;background:#ffffff;border:3px solid var(--ink);font-weight:600;font-size:30px}
td,th{padding:18px 24px;border-bottom:2px solid #d8d3c8;text-align:left}
th{font-size:24px;color:var(--soft)}
.num{text-align:right;font-variant-numeric:tabular-nums}
.mark{position:absolute;width:200px;height:180px;background:#dcecf2;border:4px solid var(--sea)}
</style>
<section id="charts"><h2>Orders doubled in two quarters</h2>
<chart class="panel" style="left:112px">{"mark":"bar","x":"month","y":["Web","Shops"],"stacked":true,"title":"Orders, thousands","labels":true,"colors":["#2e86ab","#d9482b"]}

month,Web,Shops
Jan,12,8
Feb,18,9
Mar,26,11
Apr,31,14
May,42,13</chart>
<chart class="panel" style="left:1008px">{"mark":"line","x":"month","y":["Web","Shops"],"title":"Return rate","unit":["","%"],"colors":["var(--sea)","var(--accent)"]}

month,Web,Shops
Jan,6.1,4
Feb,5.4,4.2
Mar,4.9,3.6
Apr,4.1,3.9
May,3.2,3.5</chart>
</section>
<section id="flow"><h2>One request, three places</h2>
<shape id="web" kind="rounded" class="node" style="left:112px;top:460px">Web app</shape>
<shape id="api" kind="rounded" class="node" style="left:800px;top:460px;background:#14213d;color:#ffffff">API</shape>
<shape id="db" kind="ellipse" class="node" style="left:1488px;top:300px">Database</shape>
<shape id="mail" kind="diamond" class="node" style="left:1488px;top:640px;height:220px">Mail</shape>
<line from="web.right" to="api.left" style="border:4px solid #14213d"></line>
<line from="api.right" to="db.left" route="elbow" style="border:4px solid #2e86ab"></line>
<line from="api" to="mail.left" route="curve" head="both" style="border:4px dashed #d9482b"></line>
<line from="112,960" to="1808,960" head="none" style="border:6px dotted #6b7280"></line>
</section>
<section id="shapes"><h2>Shapes</h2>
<shape kind="triangle" class="mark" style="left:112px;top:320px"></shape>
<shape kind="arrow" class="mark" style="left:412px;top:320px"></shape>
<shape kind="star" class="mark" style="left:712px;top:320px">5</shape>
<shape kind="callout" class="mark" style="left:1012px;top:320px;width:360px">Like this</shape>
<shape kind="ellipse" class="mark" style="left:1472px;top:320px"></shape>
<img src="file:dusk" alt="Dusk" crop-left="50%" crop-top="20%" style="position:absolute;left:112px;top:620px;width:480px;height:320px;object-fit:cover;border-radius:24px">
<svg viewBox="0 0 100 60" aria-label="A wave" style="position:absolute;left:712px;top:620px;width:533px;height:320px"><path d="M0 30Q25 0 50 30T100 30" fill="none" stroke="#2e86ab" stroke-width="4"/></svg>
<frame page="3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f" alt="Live prices" style="position:absolute;left:1372px;top:620px;width:436px;height:320px"></frame>
</section>
<section id="words"><h2>Words in every form</h2>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:96px;margin-top:64px">
<ul style="padding-left:40px"><li>Plain, <b>bold</b>, <i>italic</i>, <u>under</u>, <s>struck</s></li><li>Deeper<ol><li>first</li><li>second</li></ol></li><li>A <a href="https://example.com/">link</a> and <code>code()</code></li><li>H<sub>2</sub>O and x<sup>2</sup></li></ul>
<table style="width:100%"><tr><th>Plan</th><th class="num">Seats</th><th class="num">Price</th></tr><tr><td>Team</td><td class="num">12</td><td class="num">£96</td></tr><tr><td>Studio</td><td class="num">40</td><td class="num">£280</td></tr><tr><td colspan="2">Total</td><td class="num"><b>£376</b></td></tr></table>
</div></section>`;
