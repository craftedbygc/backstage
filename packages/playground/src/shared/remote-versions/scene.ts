export const FRAME = {width: 1040, height: 520}

export const page = `
<h2 class="headline"><span></span></h2>
<div class="bottle">
  <div class="caustic"></div>
  <div class="cap"></div>
  <div class="neck"></div>
  <div class="glass">
    <div class="liquid"></div>
    <div class="label"><b class="brand">Vert</b><span class="line1">Eau de parfum</span><span class="line2">100 ml</span></div>
  </div>
</div>
<p class="copy"></p>
<div class="badge"><span></span></div>
<span class="cta"></span>
`

export const backdrop = `<div class="backdrop"></div>`

export const markup = `
<div class="key">
  <span>Access key</span><code></code>
  <button class="pg-btn copy-key">Copy</button>
  <button class="pg-btn use-key">Use it</button>
</div>
`

export const css = `
.pg-shell { background: #04110c; }
.backdrop {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 50% 45%, transparent var(--vignette-start, 30%), color-mix(in srgb, var(--vignette-color, #000603) calc(var(--vignette) * 100%), transparent) 100%),
    radial-gradient(circle at var(--accent-x, 85%) var(--accent-y, 20%), var(--accent, transparent), transparent var(--accent-size, 40%)),
    radial-gradient(ellipse var(--glow-w, 34%) var(--glow-h, 62%) at calc(var(--glow-x) * 1%) calc(var(--glow-y, 48) * 1%), var(--glow), transparent 100%),
    linear-gradient(var(--angle, 180deg), var(--top), var(--bottom));
}
.pg-frame > * { position: absolute; left: 0; top: 0; margin: 0; white-space: nowrap; }
.headline {
  overflow: hidden;
  padding: 0.04em 0.08em 0.14em 0;
}
.headline span { display: block; }
.copy {
  max-width: var(--width, 250px);
  white-space: normal !important;
  color: rgba(231, 246, 225, 0.8);
  font: 400 calc(16px * var(--size, 1)) / 1.45 var(--pg-font);
  text-wrap: pretty;
}
.cta {
  padding: var(--pad-y, 13px) var(--pad-x, 20px);
  border-radius: var(--radius, 99px);
  font-size: calc(15px * var(--size, 1));
  box-shadow: inset 0 0 0 var(--ring, 0px) var(--ring-color, transparent);
}
.badge {
  display: grid;
  place-items: center;
  width: var(--w, 104px);
  height: var(--h, 104px);
  border-radius: var(--radius, 50%);
  clip-path: var(--clip, none);
  box-shadow: inset 0 0 0 var(--ring, 0px) var(--ring-color, transparent);
  font-size: calc(14px * var(--size, 1));
  text-align: center;
  white-space: pre-line !important;
}
.bottle { width: var(--w, 236px); height: var(--h, 400px); }
.cap {
  position: absolute;
  left: calc((100% - var(--cap-w, 94px)) / 2);
  top: 0;
  width: var(--cap-w, 94px);
  height: var(--cap-h, 88px);
  border-radius: var(--cap-r, 9px) var(--cap-r, 9px) 5px 5px;
  background:
    linear-gradient(rgba(255, 255, 255, 0.28), transparent 5%),
    linear-gradient(90deg, #020403, #17221c 12%, var(--cap-sheen, #8fa598) 19%, #1c2822 27%, #060a08 58%, #2a3a32 82%, #0a100d);
  box-shadow: 0 6px 10px rgba(0, 8, 4, 0.5);
}
/* Recolours the cap while keeping its light and dark. A blend mode changes how the
   whole page is composited, so the layer only exists while it is used. */
.cap::after {
  content: '';
  display: var(--cap-blend, none);
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--cap-color, #4a7a5a);
  mix-blend-mode: color;
  opacity: var(--cap-amount, 0);
}
.neck {
  position: absolute;
  left: calc((100% - var(--neck-w, 64px)) / 2);
  top: var(--cap-h, 88px);
  width: var(--neck-w, 64px);
  height: var(--neck-h, 20px);
  background: linear-gradient(90deg, #3c4b43, var(--neck-shine, #e4f1e8) 22%, #6d8277 40%, #22302a 70%, #a9bdb1);
}
.glass {
  position: absolute;
  inset: calc(var(--cap-h, 88px) + var(--neck-h, 20px) - 4px) 0 0;
  overflow: hidden;
  border-radius: var(--glass-r, 34px);
  background:
    linear-gradient(100deg, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0.05) 14%, transparent 34%, transparent 72%, rgba(255, 255, 255, 0.2) 92%, rgba(255, 255, 255, 0.5)),
    color-mix(in oklab, var(--tint) var(--glass-tint, 24%), var(--glass-color, rgba(6, 26, 17, 0.6)));
  box-shadow:
    inset 0 0 0 1.5px var(--rim, rgba(255, 255, 255, 0.42)),
    inset 0 -16px 22px -6px rgba(255, 255, 255, 0.28),
    inset 0 12px 18px -8px rgba(255, 255, 255, 0.6),
    0 34px 60px -14px var(--drop, rgba(0, 10, 5, 0.75));
}
/* The cavity inside the thick glass; the liquid fills it from the bottom. */
.glass::before {
  content: '';
  position: absolute;
  inset: var(--wall-top, 16px) var(--wall, 17px) var(--floor, 26px);
  border-radius: var(--cavity-r, 20px);
  background: var(--cavity, rgba(2, 18, 10, 0.4));
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.2), inset 0 10px 24px rgba(0, 0, 0, 0.35);
}
.liquid {
  position: absolute;
  inset: var(--wall-top, 16px) var(--wall, 17px) var(--floor, 26px);
  border-radius: var(--cavity-r, 20px);
  clip-path: inset(calc((1 - var(--fill)) * 100%) 0 0 0);
  background:
    linear-gradient(90deg, rgba(0, 24, 10, 0.5), transparent 16%, transparent 80%, rgba(0, 24, 10, 0.45)),
    radial-gradient(ellipse 70% 52% at 56% 84%, color-mix(in oklab, var(--tint) var(--liquid-glow, 45%), #fff), transparent),
    linear-gradient(color-mix(in oklab, var(--tint) var(--liquid-shade, 88%), #000), var(--tint));
}
.liquid::before {
  content: '';
  position: absolute;
  inset: calc((1 - var(--fill)) * 100%) 0 auto;
  height: var(--surface-h, 3px);
  background: var(--surface, rgba(255, 255, 255, 0.75));
}
/* Two reflections of the studio, over everything in the bottle. */
.glass::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  opacity: var(--shine, 1);
  background:
    linear-gradient(90deg, transparent 8.5%, rgba(255, 255, 255, 0.72) 9.5%, rgba(255, 255, 255, 0.34) 14%, transparent 15%),
    linear-gradient(90deg, transparent 86%, rgba(255, 255, 255, 0.4) 87%, transparent 89%),
    linear-gradient(118deg, transparent 38%, rgba(255, 255, 255, 0.11) 38.4%, rgba(255, 255, 255, 0.02) 60%, transparent 60.4%);
}
.label {
  position: absolute;
  inset: var(--label-top, 118px) var(--label-inset, 0px) auto;
  display: grid;
  justify-items: center;
  gap: var(--label-gap, 3px);
  padding: var(--label-pad, 0px) 0;
  border-radius: var(--label-r, 0px);
  background: var(--plate, transparent);
}
.label span { font-size: calc(10.5px * var(--size, 1)); }
.label b { margin-bottom: 4px; font-size: calc(46px * var(--size, 1)); }
.caustic {
  position: absolute;
  left: calc(var(--caustic-spread, 40px) * -1);
  right: calc(var(--caustic-spread, 40px) * -1);
  bottom: -34px;
  height: var(--caustic-h, 60px);
  border-radius: 50%;
  background: radial-gradient(closest-side, var(--tint), transparent);
  opacity: calc(var(--fill) * var(--caustic, 0.75));
  filter: blur(var(--caustic-blur, 8px));
}
.key {
  position: absolute;
  left: 14px;
  top: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 5px 5px 14px;
  border-radius: 12px;
  background: rgba(3, 12, 8, 0.78);
  color: rgba(231, 246, 225, 0.72);
  font: 400 12px/16px var(--pg-font);
  white-space: nowrap;
}
.key code { max-width: 104px; overflow: hidden; text-overflow: ellipsis; color: #f1f8ee; font: 400 11.5px/16px var(--pg-mono); }
`
