import orb from '../../public/art/orb.jpg'

/** The spread is laid out in these pixels, then scaled to fit the page. */
export const SPREAD = {width: 1400, height: 1064}

/** Widths of the bars and gaps, in units. */
const bars =
  '1112131121321112213112311121132112111232112131112113211213112112311121113'
let x = 0
const barcode = Array.from(bars, (digit, i) => {
  const width = Number(digit)
  const bar =
    i % 2 ? '' : `<path d="M${x} 0h${width}v${i % 12 ? 56 : 64}H${x}Z"/>`
  x += width
  return bar
}).join('')

export const markup = `
<div class="magazine">
  <div class="cover">
    <div class="ground"></div>
    <div class="item masthead"><span><i></i></span><span><i></i></span></div>
    <div class="item orb"><i class="rings"></i><i class="art"></i></div>
    <div class="item lead"><b></b><span></span></div>
    <div class="item list"><span></span><span></span><span></span></div>
    <div class="item barcode">
      <svg viewBox="0 0 ${x} 64" preserveAspectRatio="none" aria-hidden="true">${barcode}</svg>
      <span><b class="issue"></b><span class="date"></span><span class="price"></span></span>
    </div>
    <div class="item sticker"><div><b></b><span></span></div></div>
    <div class="gloss"></div>
  </div>
</div>
<div class="editor">
  <header><span class="tab">state.json</span><span class="folder">shared/publishing</span></header>
  <pre></pre>
  <footer></footer>
</div>
`

export const css = `
.pg-shell {
  background:
    radial-gradient(ellipse 60% 70% at var(--page-glow-x, 34%) var(--page-glow-y, 26%), var(--page-glow, #4a62ff), transparent 75%),
    var(--page-bg, #1a2cd8);
}
/* Empty here, and it lies over the page. */
.pg-stage { pointer-events: none; }
.pg-frame { perspective: var(--perspective, 2800px); }
.magazine {
  position: absolute;
  left: 0;
  top: 42px;
  width: var(--mag-w, 700px);
  height: var(--mag-h, 980px);
  transform-style: preserve-3d;
}
/* The pages under the cover, and the shadow they throw. */
.magazine::before {
  content: '';
  position: absolute;
  inset: 5px calc(var(--pages-right, 9px) * -1) calc(var(--pages-bottom, 8px) * -1) 6px;
  border-radius: var(--radius, 2px 5px 5px 2px);
  background: var(--pages, #f1ede4);
  box-shadow:
    inset -2px -2px 0 #c9c2b4,
    inset -4px -4px 0 var(--pages, #f1ede4),
    inset -5px -5px 0 #b9b1a2,
    0 2px 3px rgba(4, 8, 60, calc(0.5 * var(--page-shadow, 1))),
    0 22px 34px rgba(4, 8, 60, calc(0.42 * var(--page-shadow, 1))),
    0 70px 110px rgba(4, 8, 60, calc(0.55 * var(--page-shadow, 1)));
}
.cover {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: var(--radius, 2px 5px 5px 2px);
  color: var(--ink, #fff6ea);
  font-family: var(--pg-font);
}
.ground {
  position: absolute;
  inset: -12%;
  background:
    radial-gradient(ellipse 24% 4.6% at 50% 78%, var(--pool, rgba(90, 14, 0, 0.62)), transparent),
    linear-gradient(var(--angle, 180deg), var(--top, #ff3a66) 12%, var(--middle, #ff5350) 48%, var(--bottom, #ff7220) 88%);
}
.gloss {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: var(--gloss, 1);
  background:
    linear-gradient(90deg, rgba(60, 0, 10, 0.42), rgba(255, 255, 255, 0.3) 1.3%, rgba(255, 255, 255, 0) 2.6%, rgba(60, 0, 10, 0.2) 3.4%, rgba(60, 0, 10, 0) 9%),
    linear-gradient(112deg, rgba(255, 255, 255, 0) 38%, rgba(255, 255, 255, 0.13) 46%, rgba(255, 255, 255, 0.05) 58%, rgba(255, 255, 255, 0) 60%);
}
.item { position: absolute; left: 0; top: 0; opacity: var(--fade, 1); }
.masthead {
  width: 700px;
  color: var(--color);
  font-size: calc(var(--size) * 1px);
}
.masthead span { display: block; width: max-content; overflow: hidden; padding-right: 0.1em; }
.masthead span:last-child { font-size: var(--line2, 0.795em); margin-top: var(--line-gap, 0.56em); }
.masthead i { display: block; font-style: normal; transform: translateY(calc((1 - var(--reveal)) * 104%)); }
.orb {
  width: var(--w, 487px);
  height: var(--h, 487px);
  margin: calc(var(--h, 487px) * -0.5 + 0.5px) 0 0 calc(var(--w, 487px) * -0.5 + 0.5px);
}
.orb i { position: absolute; display: block; }
.orb .art {
  inset: 0;
  border-radius: var(--shape, 50%);
  clip-path: var(--clip, none);
  background:
    var(--wash, none),
    url(${orb}) var(--pan-x, 50%) var(--pan-y, 42.9%) / var(--zoom, 144.6%) auto;
  box-shadow: 0 0 var(--glow-blur, 0px) var(--glow-spread, 0px) var(--glow, transparent);
}
/* Concentric rings round the orb: the stops are written by the Orb props. */
.orb .rings {
  left: 50%;
  top: 50%;
  width: var(--rings-size, 0px);
  height: var(--rings-size, 0px);
  margin: calc(var(--rings-size, 0px) / -2) 0 0 calc(var(--rings-size, 0px) / -2);
  border-radius: 50%;
  background: var(--rings, none);
}
.lead { width: var(--width, 440px); opacity: calc(var(--reveal) * var(--fade, 1)); }
.lead b {
  display: block;
  font-size: calc(50px * var(--size, 1));
  white-space: nowrap;
}
.lead span { display: block; margin-top: var(--gap, 9px); font-size: calc(18px * var(--size, 1)); }
.list { display: grid; grid-template-columns: repeat(var(--columns, 3), 1fr); gap: var(--gap, 20px); width: var(--width, 636px); opacity: calc(var(--reveal) * var(--fade, 1)); }
.list span {
  display: block;
  padding-top: var(--pad, 8px);
  border-top: var(--rule, 2px) solid var(--rule-color, currentColor);
  font-size: calc(17px * var(--size, 1));
}
.barcode {
  width: var(--width, 168px);
  padding: 12px 12px 9px;
  background: var(--stock, #fff);
  color: var(--ink, #0c0a0a);
  opacity: calc(var(--reveal) * var(--fade, 1));
}
.barcode svg { display: block; width: 100%; height: var(--bars, 62px); }
.barcode > span { display: flex; align-items: baseline; justify-content: space-between; margin-top: 6px; }
.barcode > span > span { font-size: calc(13px * var(--size, 1)); }
.barcode b { font-size: calc(20px * var(--size, 1)); }
.sticker {
  width: calc(var(--size) * 1px);
  height: calc(var(--size) * 1px);
  margin: calc(var(--size) * -0.5px) 0 0 calc(var(--size) * -0.5px);
}
.sticker > div {
  container-type: inline-size;
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  border-radius: var(--shape, 50%);
  clip-path: var(--clip, none);
  background:
    linear-gradient(130deg, rgba(255, 255, 255, var(--shine, 0.55)), rgba(255, 255, 255, 0) 42%, rgba(0, 0, 0, 0.1)),
    var(--color);
  box-shadow:
    0 1px 1px rgba(60, 0, 0, calc(0.4 * var(--shadow, 1))),
    0 7px 14px rgba(60, 0, 0, calc(0.32 * var(--shadow, 1))),
    inset 0 0 0 var(--ring, 1px) var(--ring-color, rgba(255, 255, 255, 0.35));
  color: var(--ink, #11140a);
  text-align: center;
}
.sticker b { font-size: calc(20cqw * var(--size, 1)); max-width: 4.4em; }
.sticker span { white-space: pre-line; margin-top: var(--gap, 6cqw); font-size: calc(8.6cqw * var(--size, 1)); }
.editor {
  position: absolute;
  left: 772px;
  top: 42px;
  display: grid;
  grid-template-rows: auto 1fr auto;
  width: 628px;
  height: 980px;
  overflow: hidden;
  border-radius: var(--radius, 14px);
  background: var(--panel, #0d0e14);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.09), 0 40px 90px rgba(4, 8, 60, 0.5);
  color: #d5d8e4;
}
.editor header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px 0 0;
  border-bottom: 1px solid #22242f;
  color: var(--muted, #7f8396);
  font: 500 18px/58px var(--pg-font);
}
.tab { padding: 0 26px; box-shadow: inset 0 -2px 0 var(--accent, #dcff45); color: var(--tab-ink, #f2f3f8); }
.editor pre {
  margin: 0;
  padding: 14px 0;
  overflow: auto;
  font: 400 calc(18.5px * var(--code-size, 1))/28px var(--pg-mono);
  letter-spacing: -0.02em;
  tab-size: 2;
}
.line { display: block; min-width: max-content; padding-right: 20px; }
.line::before {
  content: attr(data-n);
  display: inline-block;
  width: 46px;
  margin-right: 22px;
  color: #4b4f62;
  text-align: right;
}
.line[data-changed] { background: color-mix(in srgb, var(--accent, #dcff45) 13%, transparent); box-shadow: inset 4px 0 0 var(--accent, #dcff45); }
.line[data-changed]::before { color: var(--accent, #dcff45); }
.k { color: var(--keys, #9fb2ff); }
.n { color: var(--numbers, #ffb27a); }
.s { color: var(--strings, #8fe3b0); }
.p { color: var(--punct, #6b6f82); }
.fold { padding: 0 9px; border: 0; border-radius: 6px; background: #22242f; color: #a5a9bb; font: inherit; line-height: 24px; cursor: pointer; }
.fold:hover { background: #333645; color: #fff; }
.editor footer {
  padding: 0 24px;
  border-top: 1px solid #22242f;
  color: var(--muted, #7f8396);
  font: 500 18px/54px var(--pg-font);
}
.editor footer[data-changed] { color: var(--accent, #dcff45); }
`
