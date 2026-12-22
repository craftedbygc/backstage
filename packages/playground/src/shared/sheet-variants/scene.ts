export const markup = `
<div class="screen">
  <div class="glow"></div>
  <div class="stand"><i class="stem"></i><i class="base"></i></div>
  <div class="ring"><i></i><i></i><i></i></div>
  <nav><b>Halo</b><span class="links"><span>Light</span><span>Design</span><span>Buy</span></span><span class="menu"></span></nav>
  <h2 class="heading"></h2>
  <p class="copy">A ring of 312 LEDs that follows the sun from breakfast to bed.</p>
  <span class="cta">Order, £320</span>
</div>
<div class="size"></div>
`

/* The screen is a size container: x and y are percentages of it. */
export const css = `
.pg-shell { background: #060505; }
.wash {
  position: absolute;
  inset: 0;
  opacity: calc(var(--power) * 0.5 * var(--wash, 1));
  background: radial-gradient(ellipse calc(60% * var(--wash-size, 1)) calc(66% * var(--wash-size, 1)) at var(--wash-x, 50%) var(--wash-y, 36%), color-mix(in oklab, var(--lamp) 36%, transparent), transparent 74%);
}
.screen {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 100%;
  height: 100%;
  container-type: size;
  transform: translate(-50%, -50%);
  transition: width 620ms cubic-bezier(0.2, 0, 0, 1), height 620ms cubic-bezier(0.2, 0, 0, 1), border-radius 620ms;
  color: #f8f1ea;
}
.screen[data-variant='mobile'] {
  width: min(50cqh, 100cqw);
  height: 97cqh;
  overflow: hidden;
  border-radius: var(--phone-radius, 30px);
  background: var(--phone, #0b0908);
  box-shadow: 0 0 0 1.5px #453f3b, 0 0 0 7px var(--bezel, #131110), 0 0 0 8px #332e2b, 0 40px 90px rgba(0, 0, 0, 0.8);
}
.screen > * { position: absolute; left: 0; top: 0; }
.glow {
  left: calc(var(--rx) * 1%) !important;
  top: calc(var(--ry) * 1%) !important;
  width: calc(var(--ring) * 2.6cqh * var(--glow-size, 1));
  height: calc(var(--ring) * 2.6cqh * var(--glow-size, 1));
  transform: translate(-50%, -50%);
  opacity: calc(var(--power) * 0.75 * var(--glow, 1));
  background: radial-gradient(closest-side, color-mix(in oklab, var(--lamp) 46%, transparent), transparent);
}
.ring {
  width: calc(var(--ring) * 1cqh * var(--stretch, 1));
  height: calc(var(--ring) * 1cqh);
  margin: calc(var(--ring) * -0.5cqh) 0 0 calc(var(--ring) * -0.5cqh * var(--stretch, 1));
  left: calc(var(--rx) * 1%) !important;
  top: calc(var(--ry) * 1%) !important;
  transform: perspective(900px) rotateY(calc(var(--turn) * 1deg)) rotateX(calc(var(--tilt) * 1deg));
}
.ring i { position: absolute; inset: 0; border-radius: calc(var(--round, 50) * 1%); }
/* The aluminium, the diffuser, then its bloom. */
.ring i:nth-child(1) {
  background: conic-gradient(from calc(var(--metal-turn, 210) * 1deg), var(--metal-base, #55504c), var(--metal-dark, #1b1918) 18%, var(--metal-mid, #6d6762) 34%, var(--metal-deep, #211f1d) 52%, var(--metal-bright, #827b75) 70%, var(--metal-edge, #252220) 86%, var(--metal-base, #55504c));
  mask: radial-gradient(closest-side, transparent calc((100 - var(--thick, 14.4)) * 1%), #000 calc((100 - var(--thick, 14.4)) * 1% + 0.4%));
}
/* A rounded frame needs a hole that is rounded too. */
.ring.boxy i:nth-child(1) {
  box-sizing: border-box;
  padding: calc(var(--thick, 14.4) * 0.5%);
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask-composite: exclude;
}
.ring i:nth-child(2) {
  inset: 3.4%;
  border: calc(var(--ring) * 0.034cqh * var(--edge, 1)) solid color-mix(in oklab, #fff calc(var(--power) * 74%), color-mix(in oklab, var(--lamp) calc(var(--power) * 100%), #3a3634));
  box-shadow:
    0 0 calc(var(--power) * var(--ring) * 0.03cqh) var(--lamp),
    0 0 calc(var(--power) * var(--ring) * 0.12cqh) color-mix(in oklab, var(--lamp) 80%, transparent),
    0 0 calc(var(--power) * var(--ring) * 0.34cqh) color-mix(in oklab, var(--lamp) 60%, transparent),
    inset 0 0 calc(var(--power) * var(--ring) * 0.03cqh) var(--lamp),
    inset 0 0 calc(var(--power) * var(--ring) * 0.13cqh) color-mix(in oklab, var(--lamp) 70%, transparent);
}
.ring i:nth-child(3) {
  inset: 12%;
  opacity: calc(var(--power) * 0.55 * var(--bloom, 1));
  background: radial-gradient(closest-side, transparent 58%, color-mix(in oklab, var(--lamp) 60%, transparent));
}
.screen nav {
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(18px * var(--nav-pad, 1)) calc(24px * var(--nav-pad, 1));
  color: var(--nav-ink, #f8f1ea);
  font: 500 13px/18px var(--pg-font);
}
.screen nav b { font-size: calc(16px * var(--logo, 1)); font-weight: var(--logo-weight, 600); letter-spacing: -0.03em; }
.links { display: flex; gap: 26px; color: var(--link, rgba(248, 241, 234, 0.7)); }
.menu { display: none; width: 16px; height: 6px; border: solid currentColor; border-width: 1.5px 0; }
.screen[data-variant='mobile'] .links { display: none; }
.screen[data-variant='mobile'] .menu { display: block; }
.heading { margin: 0; white-space: pre-line; }
.copy {
  max-width: var(--measure, 30ch);
  margin: 0;
  font-size: calc(clamp(12px, 3.6cqh, 19px) * var(--size, 1));
  text-wrap: pretty;
}
.cta {
  padding: calc(0.75em * var(--pad, 1)) calc(1.25em * var(--pad, 1));
  border-radius: var(--radius, 99px);
  background: var(--fill, #f8f1ea);
  font-size: calc(clamp(12px, 3.4cqh, 16px) * var(--size, 1));
}
.screen[data-variant='mobile'] .copy { font-size: calc(min(2.9cqh, 19px) * var(--size, 1)); }
.screen[data-variant='mobile'] .cta { font-size: calc(min(2.9cqh, 16px) * var(--size, 1)); }
.screen[data-variant='mobile'] nav { padding: calc(3cqh * var(--nav-pad, 1)); }
.screen[data-variant='mobile'] nav b { font-size: calc(min(4cqh, 18px) * var(--logo, 1)); }
.stand {
  left: calc(var(--rx) * 1%) !important;
  top: calc(var(--ry) * 1% + var(--ring) * 0.5cqh) !important;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
}
.stand i { display: block; flex: none; }
.stem { width: calc(var(--stem-width, 1.2) * 1cqh); height: calc(var(--stem-length, 0) * 1cqh); background: var(--stem, #2a2624); }
.base { width: calc(var(--base-width, 0) * 1cqh); height: calc(var(--base-height, 1.6) * 1cqh); border-radius: 50%; background: var(--base, #2a2624); }
.size {
  position: absolute;
  right: 16px;
  bottom: 12px;
  color: rgba(248, 241, 234, 0.5);
  font: 400 11px/16px var(--pg-mono);
}
`
