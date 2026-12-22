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
    <div class="item masthead"><span><i>OFF</i></span><span><i>GRID</i></span></div>
    <div class="item orb"></div>
    <div class="item lead"><b></b><span>Eleven people who host their own corner of the web, and what broke first.</span></div>
    <div class="item list"><span>Solar in the rain</span><span>A radio for one valley</span><span>How to lose a signal</span></div>
    <div class="item barcode">
      <svg viewBox="0 0 ${x} 64" preserveAspectRatio="none" aria-hidden="true">${barcode}</svg>
      <span><b>09</b><span>Winter 2026</span><span>€18</span></span>
    </div>
    <div class="item sticker"><div><b></b><span>72 springs,<br/>no names</span></div></div>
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
    radial-gradient(ellipse 60% 70% at 34% 26%, #4a62ff, rgba(74, 98, 255, 0) 75%),
    #1a2cd8;
}
/* Empty here, and it lies over the page. */
.pg-stage { pointer-events: none; }
.pg-frame { perspective: 2800px; }
.magazine {
  position: absolute;
  left: 0;
  top: 42px;
  width: 700px;
  height: 980px;
  transform-style: preserve-3d;
}
/* The pages under the cover, and the shadow they throw. */
.magazine::before {
  content: '';
  position: absolute;
  inset: 5px -9px -8px 6px;
  border-radius: 2px 5px 5px 2px;
  background: #f1ede4;
  box-shadow:
    inset -2px -2px 0 #c9c2b4,
    inset -4px -4px 0 #f1ede4,
    inset -5px -5px 0 #b9b1a2,
    0 2px 3px rgba(4, 8, 60, 0.5),
    0 22px 34px rgba(4, 8, 60, 0.42),
    0 70px 110px rgba(4, 8, 60, 0.55);
}
.cover {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 2px 5px 5px 2px;
  color: #fff6ea;
  font-family: var(--pg-font);
}
.ground {
  position: absolute;
  inset: -12%;
  background:
    radial-gradient(ellipse 24% 4.6% at 50% 78%, rgba(90, 14, 0, 0.62), rgba(90, 14, 0, 0)),
    linear-gradient(#ff3a66 12%, #ff5350 48%, #ff7220 88%);
}
.gloss {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(90deg, rgba(60, 0, 10, 0.42), rgba(255, 255, 255, 0.3) 1.3%, rgba(255, 255, 255, 0) 2.6%, rgba(60, 0, 10, 0.2) 3.4%, rgba(60, 0, 10, 0) 9%),
    linear-gradient(112deg, rgba(255, 255, 255, 0) 38%, rgba(255, 255, 255, 0.13) 46%, rgba(255, 255, 255, 0.05) 58%, rgba(255, 255, 255, 0) 60%);
}
.item { position: absolute; left: 0; top: 0; }
.masthead {
  width: 700px;
  color: var(--color);
  font-size: calc(var(--size) * 1px);
  font-weight: 800;
  line-height: 0.76;
  letter-spacing: -0.075em;
}
.masthead span { display: block; width: max-content; overflow: hidden; padding-right: 0.1em; }
.masthead span:last-child { font-size: 0.795em; margin-top: 0.56em; }
.masthead i { display: block; font-style: normal; transform: translateY(calc((1 - var(--reveal)) * 104%)); }
.orb {
  width: 487px;
  height: 487px;
  margin: -243px 0 0 -243px;
  border-radius: 50%;
  background: url(${orb}) 50% 42.9% / 144.6% auto;
}
.lead { width: 440px; opacity: var(--reveal); }
.lead b {
  display: block;
  font-size: 50px;
  font-weight: 700;
  line-height: 0.95;
  letter-spacing: -0.05em;
  white-space: nowrap;
}
.lead span { display: block; margin-top: 9px; font: 500 18px/1.25 var(--pg-font); letter-spacing: -0.01em; }
.list { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; width: 636px; opacity: var(--reveal); }
.list span {
  display: block;
  padding-top: 8px;
  border-top: 2px solid currentColor;
  font: 600 17px/1.15 var(--pg-font);
  letter-spacing: -0.015em;
}
.barcode {
  width: 168px;
  padding: 12px 12px 9px;
  background: #fff;
  color: #0c0a0a;
  opacity: var(--reveal);
}
.barcode svg { display: block; width: 100%; height: 62px; }
.barcode > span { display: flex; align-items: baseline; justify-content: space-between; margin-top: 6px; font: 500 13px/1 var(--pg-font); }
.barcode b { font-weight: 800; font-size: 20px; letter-spacing: -0.04em; }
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
  border-radius: 50%;
  background:
    linear-gradient(130deg, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0) 42%, rgba(0, 0, 0, 0.1)),
    var(--color);
  box-shadow:
    0 1px 1px rgba(60, 0, 0, 0.4),
    0 7px 14px rgba(60, 0, 0, 0.32),
    inset 0 0 0 1px rgba(255, 255, 255, 0.35);
  color: #11140a;
  text-align: center;
}
.sticker b { font-weight: 800; font-size: 20cqw; line-height: 0.88; letter-spacing: -0.055em; max-width: 4.4em; }
.sticker span { margin-top: 6cqw; font: 600 8.6cqw/1.15 var(--pg-font); letter-spacing: -0.01em; }
.editor {
  position: absolute;
  left: 772px;
  top: 42px;
  display: grid;
  grid-template-rows: auto 1fr auto;
  width: 628px;
  height: 980px;
  overflow: hidden;
  border-radius: 14px;
  background: #0d0e14;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.09), 0 40px 90px rgba(4, 8, 60, 0.5);
  color: #d5d8e4;
}
.editor header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px 0 0;
  border-bottom: 1px solid #22242f;
  color: #7f8396;
  font: 500 18px/58px var(--pg-font);
}
.tab { padding: 0 26px; box-shadow: inset 0 -2px 0 #dcff45; color: #f2f3f8; }
.editor pre {
  margin: 0;
  padding: 14px 0;
  overflow: auto;
  font: 400 18.5px/28px var(--pg-mono);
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
.line[data-changed] { background: rgba(220, 255, 69, 0.13); box-shadow: inset 4px 0 0 #dcff45; }
.line[data-changed]::before { color: #dcff45; }
.k { color: #9fb2ff; }
.n { color: #ffb27a; }
.s { color: #8fe3b0; }
.p { color: #6b6f82; }
.fold { padding: 0 9px; border: 0; border-radius: 6px; background: #22242f; color: #a5a9bb; font: inherit; line-height: 24px; cursor: pointer; }
.fold:hover { background: #333645; color: #fff; }
.editor footer {
  padding: 0 24px;
  border-top: 1px solid #22242f;
  color: #7f8396;
  font: 500 18px/54px var(--pg-font);
}
.editor footer[data-changed] { color: #dcff45; }
`
