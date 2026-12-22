/** One clip each. Each act is a screen and a half of scrolling. */
export const acts = ['Name', 'Grip', 'Glass', 'Aperture', 'Order'] as const

/** Parts that get a label when the lens is apart. */
export const tags: Record<string, string> = {
  'Front ring': '58 mm thread',
  Front: 'Lanthanum crown',
  Fluorite: 'Fluorite',
  Doublet: 'Cemented doublet',
  Iris: '11 blades',
  Asphere: 'Ground asphere',
  Mount: 'Brass bayonet',
}

/** The page itself: nothing but length, for the ScrollTriggers to measure. */
export const track = acts
  .map((name) => `<section data-act="${name}"></section>`)
  .join('')

export const backdrop = `<div class="tags">${Object.values(tags)
  .map((label) => `<span class="tag"><b>${label}</b><i></i></span>`)
  .join('')}</div>`

export const markup = `
<div class="copy" data-copy="Name">
  <h2>Ocelli 35</h2>
  <p>A 35 mm lens that opens to f/1.2 and stays sharp in the corners.</p>
  <span class="hint">Scroll to take it apart</span>
</div>
<div class="copy right" data-copy="Grip">
  <h3>72 ribs,<br />cut one at a time.</h3>
  <p>The focus ring starts as a solid bar. A quarter turn takes it from half a metre to infinity.</p>
</div>
<div class="copy low" data-copy="Glass">
  <h3>Six pieces of glass.</h3>
  <p>Each coating cancels one colour of flare. What you see is what it sends back.</p>
</div>
<div class="copy" data-copy="Aperture">
  <div class="stop"><i>f/</i><span class="f-number">1.2</span></div>
  <p>Eleven blades. The hole stays round down to f/8.</p>
</div>
<div class="copy" data-copy="Order">
  <h2>Ocelli 35</h2>
  <p>£1,490. Built in batches of forty. The next one ships in March.</p>
  <span class="order">Order yours</span>
</div>
`

export const css = `
html, body { height: auto; scrollbar-width: none; background: #050506; }
html.lenis { scroll-behavior: auto; }

/* The shell stays put while the page scrolls behind it, so the wheel has to go
   through it. Docked, the page moves into the frame Studio leaves, and the
   shell follows it there. */
.pg-shell {
  position: fixed;
  inset: var(--backstage-dock-top, 0px) auto auto var(--backstage-dock-left, 0px);
  width: var(--backstage-dock-width, 100%);
  height: var(--backstage-dock-height, 100%);
  pointer-events: none;
}
.pg-caption { pointer-events: auto; }

.track section { height: 150vh; }
[data-axis='horizontal'] .track { display: flex; width: max-content; height: 100vh; }
[data-axis='horizontal'] .track section { width: 150vw; height: 100vh; }

.copy {
  position: absolute;
  left: 6cqw;
  top: 50%;
  max-width: 40cqw;
  color: #f4f3f0;
  translate: 0 -50%;
}
.copy + .copy { visibility: hidden; }
.copy.right { left: auto; right: 5cqw; max-width: 37cqw; }
.copy.low { top: auto; bottom: 3cqh; left: 0; right: 0; max-width: none; text-align: center; translate: none; }
.copy h2 {
  margin: 0;
  font-weight: 500;
  font-size: min(9.4cqw, 25cqh);
  line-height: 0.92;
  letter-spacing: -0.055em;
  white-space: nowrap;
}
.copy h3 {
  margin: 0;
  font-weight: 500;
  font-size: min(4.6cqw, 12cqh);
  line-height: 1;
  letter-spacing: -0.04em;
  text-wrap: balance;
}
.copy p {
  max-width: 34ch;
  margin: 1em 0 0;
  color: #a3a3a8;
  font: 400 clamp(13px, 1.35cqw, 20px)/1.42 var(--pg-font);
  letter-spacing: -0.01em;
  text-wrap: pretty;
}
.copy.low p { max-width: none; margin: 0.6em 0 0; }
.hint { display: block; margin-top: 1.8em; color: #6d6d73; font: 400 clamp(12px, 1cqw, 15px)/1.4 var(--pg-font); }
.order {
  display: inline-block;
  margin-top: 1.5em;
  padding: 0.7em 1.35em;
  border-radius: 99px;
  background: #f4f3f0;
  color: #0a0a0b;
  font: 500 clamp(13px, 1.2cqw, 17px)/1 var(--pg-font);
}
.stop {
  display: flex;
  align-items: baseline;
  font-weight: 300;
  font-size: min(16cqw, 42cqh);
  line-height: 0.8;
  letter-spacing: -0.07em;
  font-variant-numeric: tabular-nums;
}
.stop i { margin-right: 0.08em; color: #77777d; font-size: 0.5em; }

.tags { position: absolute; inset: 0; }
.tag {
  position: absolute;
  left: 0;
  top: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: #d8d7d3;
  font: 400 clamp(11px, 0.85vw, 14px)/1.2 var(--pg-font);
  white-space: nowrap;
  opacity: 0;
}
.tag b { font-weight: 400; }
.tag i { width: 1px; height: var(--stem, 40px); background: linear-gradient(rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0)); }
@media (max-width: 760px) { .tags { display: none; } }
`
