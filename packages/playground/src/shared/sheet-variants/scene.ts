export const markup = `
<div class="screen">
  <div class="glow"></div>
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
  opacity: calc(var(--power) * 0.5);
  background: radial-gradient(ellipse 60% 66% at 50% 36%, color-mix(in oklab, var(--lamp) 36%, transparent), transparent 74%);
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
  border-radius: 30px;
  background: #0b0908;
  box-shadow: 0 0 0 1.5px #453f3b, 0 0 0 7px #131110, 0 0 0 8px #332e2b, 0 40px 90px rgba(0, 0, 0, 0.8);
}
.screen > * { position: absolute; left: 0; top: 0; }
.glow {
  left: calc(var(--rx) * 1%) !important;
  top: calc(var(--ry) * 1%) !important;
  width: calc(var(--ring) * 2.6cqh);
  height: calc(var(--ring) * 2.6cqh);
  transform: translate(-50%, -50%);
  opacity: calc(var(--power) * 0.75);
  background: radial-gradient(closest-side, color-mix(in oklab, var(--lamp) 46%, transparent), transparent);
}
.ring {
  width: calc(var(--ring) * 1cqh);
  height: calc(var(--ring) * 1cqh);
  margin: calc(var(--ring) * -0.5cqh) 0 0 calc(var(--ring) * -0.5cqh);
  left: calc(var(--rx) * 1%) !important;
  top: calc(var(--ry) * 1%) !important;
  transform: perspective(900px) rotateY(calc(var(--turn) * 1deg)) rotateX(calc(var(--tilt) * 1deg));
}
.ring i { position: absolute; inset: 0; border-radius: 50%; }
/* The aluminium, the diffuser, then its bloom. */
.ring i:nth-child(1) {
  background: conic-gradient(from 210deg, #55504c, #1b1918 18%, #6d6762 34%, #211f1d 52%, #827b75 70%, #252220 86%, #55504c);
  mask: radial-gradient(closest-side, transparent 85.6%, #000 86%);
}
.ring i:nth-child(2) {
  inset: 3.4%;
  border: calc(var(--ring) * 0.034cqh) solid color-mix(in oklab, #fff calc(var(--power) * 74%), color-mix(in oklab, var(--lamp) calc(var(--power) * 100%), #3a3634));
  box-shadow:
    0 0 calc(var(--power) * var(--ring) * 0.03cqh) var(--lamp),
    0 0 calc(var(--power) * var(--ring) * 0.12cqh) color-mix(in oklab, var(--lamp) 80%, transparent),
    0 0 calc(var(--power) * var(--ring) * 0.34cqh) color-mix(in oklab, var(--lamp) 60%, transparent),
    inset 0 0 calc(var(--power) * var(--ring) * 0.03cqh) var(--lamp),
    inset 0 0 calc(var(--power) * var(--ring) * 0.13cqh) color-mix(in oklab, var(--lamp) 70%, transparent);
}
.ring i:nth-child(3) {
  inset: 12%;
  opacity: calc(var(--power) * 0.55);
  background: radial-gradient(closest-side, transparent 58%, color-mix(in oklab, var(--lamp) 60%, transparent));
}
.screen nav {
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 24px;
  font: 500 13px/18px var(--pg-font);
}
.screen nav b { font-size: 16px; font-weight: 600; letter-spacing: -0.03em; }
.links { display: flex; gap: 26px; color: rgba(248, 241, 234, 0.7); }
.menu { display: none; width: 16px; height: 6px; border: solid currentColor; border-width: 1.5px 0; }
.screen[data-variant='mobile'] nav { padding: 16px 18px; }
.screen[data-variant='mobile'] .links { display: none; }
.screen[data-variant='mobile'] .menu { display: block; }
.heading {
  margin: 0;
  font-weight: 500;
  line-height: 0.94;
  letter-spacing: -0.055em;
  white-space: pre-line;
}
.copy {
  max-width: 30ch;
  margin: 0;
  color: rgba(248, 241, 234, 0.72);
  font: 400 clamp(12px, 3.6cqh, 19px)/1.35 var(--pg-font);
  text-wrap: pretty;
}
.cta {
  padding: 0.75em 1.25em;
  border-radius: 99px;
  background: #f8f1ea;
  color: #14100d;
  font: 500 clamp(12px, 3.4cqh, 16px)/1.1 var(--pg-font);
}
.screen[data-variant='mobile'] .copy { font-size: min(2.9cqh, 19px); }
.screen[data-variant='mobile'] .cta { font-size: min(2.9cqh, 16px); }
.screen[data-variant='mobile'] nav { padding: 3cqh; }
.screen[data-variant='mobile'] nav b { font-size: min(4cqh, 18px); }
.size {
  position: absolute;
  right: 16px;
  bottom: 12px;
  color: rgba(248, 241, 234, 0.5);
  font: 400 11px/16px var(--pg-mono);
}
`
