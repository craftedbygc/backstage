/** The page is laid out in these pixels, then scaled to fit. */
export const PAGE = {width: 1440, height: 1000}

/** How thick the steel is, drawn as stacked layers a pixel apart. */
const EDGE = 9

/** Brushed grain: noise stretched along the card. */
const grain = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="860" height="542"><filter id="w" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.0025 1.4" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 2.4 0 0 -0.95"/></filter><filter id="k" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.0025 1.4" numOctaves="3" seed="9"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 2.4 0 0 -0.95"/></filter><rect width="860" height="542" filter="url(#w)"/><rect width="860" height="542" filter="url(#k)"/></svg>',
)}")`

export const markup = `
<div class="bank"><b>Ballast</b><span>Current accounts, held in full</span></div>
<h2 class="headline"></h2>
<div class="shadow"></div>
<div class="card">
  ${Array.from(
    {length: EDGE},
    (_, i) =>
      `<i class="edge" style="transform: translateZ(${i - EDGE}px)"></i>`,
  ).join('')}
  <div class="face">
    <div class="sheen"></div>
    <div class="disc"><i></i></div>
    <div class="grain"></div>
    <div class="engraved">
      <span class="logo">Ballast</span>
      <svg class="chip" viewBox="0 0 118 92" aria-hidden="true">
        <rect x="1" y="1" width="116" height="90" rx="15"/>
        <path d="M1 31h36M1 61h36M81 31h36M81 61h36M37 1v90M81 1v90M37 46h44"/>
      </svg>
      <svg class="waves" viewBox="0 0 44 60" aria-hidden="true"><path d="M4 21c5 6 5 12 0 18M14 13c9 11 9 23 0 34M24 5c14 17 14 33 0 50"/></svg>
      <span class="name"></span>
      <span class="weight"></span>
    </div>
    <div class="rim"></div>
  </div>
</div>
<div class="file"><header><b>state.json</b><span></span></header><pre tabindex="0"></pre></div>
`

export const css = `
.pg-shell {
  background: var(--page);
  color: var(--ink);
  transition: background 700ms, color 700ms;
}
/* Empty here, and it lies over the page. */
.pg-stage { pointer-events: none; }
/* The same lamp that lights the card. */
.pg-page::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse var(--pool-w, 62%) var(--pool-h, 78%) at var(--pool-x, 30%) var(--pool-y, 34%), rgb(var(--lamp) / var(--pool)), rgb(var(--lamp) / 0) 72%);
}
/* Studio's outline picks the variant while it is open. */
.pg-shell:not([data-studio-hidden]) .variant { display: none; }
.pg-frame { perspective: 2200px; }
.bank {
  position: absolute;
  left: 26px;
  right: 0;
  top: 34px;
  display: flex;
  align-items: baseline;
  gap: 26px;
  font-family: var(--pg-font);
}
.bank b { font-size: calc(34px * var(--size, 1)); }
.bank span { font-size: calc(21px * var(--size, 1)); }
.headline {
  position: absolute;
  left: 14px;
  top: 92px;
  margin: 0;
  font-size: calc(252px * var(--size, 1));
  white-space: pre;
}
.card, .shadow {
  position: absolute;
  left: 44px;
  top: 330px;
  width: var(--card-w, 860px);
  height: var(--card-h, 542px);
}
.card { transform-style: preserve-3d; will-change: transform; }
.shadow {
  border-radius: calc(var(--radius, 40px) * 1.5);
  background: rgb(var(--shade));
  opacity: var(--shadow, 0.62);
  filter: blur(var(--shadow-blur, 38px));
}
.edge {
  position: absolute;
  inset: 0;
  border-radius: var(--radius, 40px);
  background: linear-gradient(100deg, #17181a, #8d9092 18%, #2b2c2f 34%, #a9acad 62%, #1d1e20 88%), var(--metal);
  background-blend-mode: multiply;
}
.face {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: var(--radius, 40px);
  background: var(--metal);
  isolation: isolate;
}
.sheen, .grain, .rim { position: absolute; inset: 0; }
/* Light runs across the brushing, so it stands in tall soft bands. */
.sheen {
  background:
    linear-gradient(98deg,
      rgba(0, 0, 0, 0.5) 0%, rgba(0, 0, 0, 0.12) 14%, rgb(var(--lamp) / 0.5) 24%, rgb(var(--lamp) / 0.95) 29%, rgb(var(--lamp) / 0.4) 35%,
      rgba(0, 0, 0, 0.1) 46%, rgba(0, 0, 0, 0.42) 58%, rgba(0, 0, 0, 0.18) 68%, rgb(var(--lamp) / 0.42) 78%, rgba(0, 0, 0, 0.08) 86%, rgba(0, 0, 0, 0.5) 100%)
    calc(var(--band) * 1%) 0 / 230% 100%;
  opacity: calc(var(--polish) * var(--sheen, 1));
}
.grain { background: ${grain}; mix-blend-mode: overlay; opacity: var(--grain, 0.34); }
/* Turned on a lathe, so its highlights are wedges, like a record's. */
.disc {
  position: absolute;
  left: var(--disc-x, 372px);
  top: var(--disc-y, -118px);
  width: var(--disc-size, 778px);
  height: var(--disc-size, 778px);
  border-radius: 50%;
  background:
    repeating-radial-gradient(circle, rgb(0 0 0 / calc(0.13 * var(--lathe, 1))) 0, rgb(255 255 255 / calc(0.1 * var(--lathe, 1))) 4px, rgb(0 0 0 / calc(0.13 * var(--lathe, 1))) 8px),
    conic-gradient(from calc(var(--spin) * 1deg),
      rgb(var(--lamp) / 0.92), rgb(var(--lamp) / 0.2) 20deg, rgba(0, 0, 0, 0.34) 48deg, rgba(0, 0, 0, 0.5) 78deg, rgba(0, 0, 0, 0.16) 112deg,
      rgb(var(--lamp) / 0.5) 146deg, rgb(var(--lamp) / 0.86) 164deg, rgb(var(--lamp) / 0.24) 186deg, rgba(0, 0, 0, 0.42) 226deg, rgba(0, 0, 0, 0.52) 262deg,
      rgba(0, 0, 0, 0.14) 304deg, rgb(var(--lamp) / 0.4) 340deg, rgb(var(--lamp) / 0.92)),
    var(--metal);
  box-shadow:
    0 0 0 2px rgba(0, 0, 0, 0.5),
    0 0 0 3.5px rgba(255, 255, 255, 0.5),
    inset 0 0 0 1px rgba(255, 255, 255, 0.35);
}
.disc::before, .disc::after, .disc i {
  content: '';
  position: absolute;
  inset: 15%;
  border-radius: 50%;
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.5), 0 0 0 3px rgba(255, 255, 255, 0.42);
}
.disc::before, .disc::after { opacity: var(--rings, 1); }
.disc::after { inset: 31%; }
/* The middle dips the other way, so its light turns against the rest. */
.disc i {
  inset: 46%;
  background:
    conic-gradient(from calc(var(--spin) * -1deg + 80deg), rgb(var(--lamp) / 0.95), rgba(0, 0, 0, 0.6) 70deg, rgb(var(--lamp) / 0.5) 170deg, rgba(0, 0, 0, 0.6) 260deg, rgb(var(--lamp) / 0.95)),
    var(--metal);
}
.rim {
  opacity: var(--rim, 1);
  border-radius: var(--radius, 40px);
  box-shadow:
    inset 0 1.5px 0.5px rgb(var(--lamp) / 0.95),
    inset 1.5px 0 0.5px rgb(var(--lamp) / 0.6),
    inset 0 -1.5px 0.5px rgba(0, 0, 0, 0.55),
    inset -1.5px 0 0.5px rgba(0, 0, 0, 0.4),
    inset 0 0 0 5px rgba(255, 255, 255, 0.07);
}
/* Cut in, not printed: dark inside, light caught on the lower edge. */
.engraved { position: absolute; inset: 0; color: var(--cut); font-family: var(--pg-font); }
.engraved > * { position: absolute; }
.engraved span {
  text-shadow: 0 1.5px 0.5px rgb(var(--lamp) / calc(0.6 * var(--emboss, 1))), 0 -1px 1px rgb(0 0 0 / calc(0.55 * var(--emboss, 1)));
}
.engraved .logo { left: 48px; top: 42px; font-size: calc(58px * var(--size, 1)); }
.name { left: 50px; bottom: 46px; font-size: calc(29px * var(--size, 1)); }
.weight { right: 48px; bottom: 46px; font-size: calc(29px * var(--size, 1)); }
.engraved svg { fill: none; stroke: currentColor; filter: drop-shadow(0 1.5px 0.5px rgb(var(--lamp) / calc(0.6 * var(--emboss, 1)))); }
.chip { left: var(--chip-x, 50px); top: var(--chip-y, 208px); width: var(--chip-w, 118px); stroke-width: var(--chip-line, 2.4); }
.engraved .chip rect { fill: rgb(var(--chip) / 0.92); }
.waves { left: var(--waves-x, 196px); top: var(--waves-y, 224px); width: var(--waves-w, 44px); stroke-width: var(--waves-line, 4.5); stroke-linecap: round; }
.file {
  position: absolute;
  left: calc(988px + var(--file-x, 0px));
  top: calc(560px + var(--file-y, 0px));
  width: 560px;
  height: 420px;
  opacity: var(--file-opacity, 1);
  display: flex;
  flex-direction: column;
}
.file header {
  display: flex;
  justify-content: space-between;
  padding-bottom: 12px;
  border-bottom: 2px solid currentColor;
  font: 500 18px/1.2 var(--pg-font);
}
.file b { font-weight: 700; }
.file pre {
  flex: 1;
  margin: 0;
  padding-top: 14px;
  overflow: auto;
  font: 400 14px/20.5px var(--pg-mono);
  letter-spacing: -0.05em;
  mask: linear-gradient(#000 calc(100% - 50px), transparent);
  scrollbar-width: none;
}
/* On a wide page it may run past the frame, over the free space there. */
@container breakout (aspect-ratio < 1.5) {
  .file { width: 432px; }
  .file pre { mask-image: linear-gradient(#000 calc(100% - 50px), transparent), linear-gradient(90deg, #000 calc(100% - 60px), transparent); mask-composite: intersect; }
}
`
