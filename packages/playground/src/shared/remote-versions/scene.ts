export const FRAME = {width: 1040, height: 520}

export const page = `
<h2 class="headline"><span></span></h2>
<div class="bottle">
  <div class="caustic"></div>
  <div class="cap"></div>
  <div class="neck"></div>
  <div class="glass">
    <div class="liquid"></div>
    <div class="label"><b>Vert</b><span>Eau de parfum</span><span>100 ml</span></div>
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
    radial-gradient(circle at 50% 45%, transparent 30%, rgba(0, 6, 3, var(--vignette)) 100%),
    radial-gradient(ellipse 34% 62% at calc(var(--glow-x) * 1%) 48%, var(--glow), transparent 100%),
    linear-gradient(var(--top), var(--bottom));
}
.pg-frame > * { position: absolute; left: 0; top: 0; margin: 0; white-space: nowrap; }
.headline {
  overflow: hidden;
  padding: 0.04em 0.08em 0.14em 0;
  font-weight: 500;
  line-height: 0.92;
  letter-spacing: -0.065em;
}
.headline span { display: block; }
.copy {
  max-width: 250px;
  white-space: normal !important;
  color: rgba(231, 246, 225, 0.8);
  font: 400 16px/1.45 var(--pg-font);
  text-wrap: pretty;
}
.cta {
  padding: 13px 20px;
  border-radius: 99px;
  color: #06180f;
  font: 500 15px/1 var(--pg-font);
}
.badge {
  display: grid;
  place-items: center;
  width: 104px;
  height: 104px;
  border-radius: 50%;
  color: #06180f;
  font: 500 14px/1.15 var(--pg-font);
  text-align: center;
  white-space: pre-line !important;
}
.bottle { width: 236px; height: 400px; }
.cap {
  position: absolute;
  left: 71px;
  top: 0;
  width: 94px;
  height: 88px;
  border-radius: 9px 9px 5px 5px;
  background:
    linear-gradient(rgba(255, 255, 255, 0.28), transparent 5%),
    linear-gradient(90deg, #020403, #17221c 12%, #8fa598 19%, #1c2822 27%, #060a08 58%, #2a3a32 82%, #0a100d);
  box-shadow: 0 6px 10px rgba(0, 8, 4, 0.5);
}
.neck {
  position: absolute;
  left: 86px;
  top: 88px;
  width: 64px;
  height: 20px;
  background: linear-gradient(90deg, #3c4b43, #e4f1e8 22%, #6d8277 40%, #22302a 70%, #a9bdb1);
}
.glass {
  position: absolute;
  inset: 104px 0 0;
  overflow: hidden;
  border-radius: 34px;
  background:
    linear-gradient(100deg, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0.05) 14%, transparent 34%, transparent 72%, rgba(255, 255, 255, 0.2) 92%, rgba(255, 255, 255, 0.5)),
    color-mix(in oklab, var(--tint) 24%, rgba(6, 26, 17, 0.6));
  box-shadow:
    inset 0 0 0 1.5px rgba(255, 255, 255, 0.42),
    inset 0 -16px 22px -6px rgba(255, 255, 255, 0.28),
    inset 0 12px 18px -8px rgba(255, 255, 255, 0.6),
    0 34px 60px -14px rgba(0, 10, 5, 0.75);
}
/* The cavity inside the thick glass; the liquid fills it from the bottom. */
.glass::before {
  content: '';
  position: absolute;
  inset: 16px 17px 26px;
  border-radius: 20px;
  background: rgba(2, 18, 10, 0.4);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.2), inset 0 10px 24px rgba(0, 0, 0, 0.35);
}
.liquid {
  position: absolute;
  inset: 16px 17px 26px;
  border-radius: 20px;
  clip-path: inset(calc((1 - var(--fill)) * 100%) 0 0 0);
  background:
    linear-gradient(90deg, rgba(0, 24, 10, 0.5), transparent 16%, transparent 80%, rgba(0, 24, 10, 0.45)),
    radial-gradient(ellipse 70% 52% at 56% 84%, color-mix(in oklab, var(--tint) 45%, #fff), transparent),
    linear-gradient(color-mix(in oklab, var(--tint) 88%, #000), var(--tint));
}
.liquid::before {
  content: '';
  position: absolute;
  inset: calc((1 - var(--fill)) * 100%) 0 auto;
  height: 3px;
  background: rgba(255, 255, 255, 0.75);
}
/* Two reflections of the studio, over everything in the bottle. */
.glass::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background:
    linear-gradient(90deg, transparent 8.5%, rgba(255, 255, 255, 0.72) 9.5%, rgba(255, 255, 255, 0.34) 14%, transparent 15%),
    linear-gradient(90deg, transparent 86%, rgba(255, 255, 255, 0.4) 87%, transparent 89%),
    linear-gradient(118deg, transparent 38%, rgba(255, 255, 255, 0.11) 38.4%, rgba(255, 255, 255, 0.02) 60%, transparent 60.4%);
}
.label {
  position: absolute;
  inset: 118px 0 auto;
  display: grid;
  justify-items: center;
  gap: 3px;
  color: #04160c;
  font: 500 10.5px/14px var(--pg-font);
}
.label b { margin-bottom: 4px; font: 500 46px/0.9 var(--pg-font); letter-spacing: -0.07em; }
.caustic {
  position: absolute;
  left: -40px;
  right: -40px;
  bottom: -34px;
  height: 60px;
  border-radius: 50%;
  background: radial-gradient(closest-side, var(--tint), transparent);
  opacity: calc(var(--fill) * 0.75);
  filter: blur(8px);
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
