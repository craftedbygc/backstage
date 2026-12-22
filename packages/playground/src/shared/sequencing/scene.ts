/** The paper theatre the sequence animates. Everything moves through `--vars`. */
export const markup = `
<div class="set">
  <div class="sky"></div>
  <div class="moon"></div>
  <svg class="hill back" viewBox="0 0 940 200" preserveAspectRatio="none"><path d="M0 110 C120 30 230 70 330 95 S560 20 680 70 860 40 940 80 V200 H0Z"/></svg>
  <svg class="hill middle" viewBox="0 0 940 200" preserveAspectRatio="none"><path d="M0 70 C150 130 260 40 420 90 S700 140 800 70 900 60 940 70 V200 H0Z"/></svg>
  <svg class="hill front" viewBox="0 0 940 200" preserveAspectRatio="none"><path d="M0 120 C200 60 330 130 520 110 S820 60 940 120 V200 H0Z"/></svg>
  <div class="beam"></div>
  <div class="title" aria-label="Backstage">${[...'BACKSTAGE']
    .map((letter) => `<span aria-hidden="true">${letter}</span>`)
    .join('')}</div>
  <div class="tagline"></div>
  <div class="curtain left"></div>
  <div class="curtain right"></div>
  <div class="valance"></div>
</div>
`

export const css = `
.set {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 16px;
  background: #0d1424;
  isolation: isolate;
}
.sky {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(1.5px 1.5px at 12% 22%, #fff8, transparent),
    radial-gradient(1.5px 1.5px at 26% 12%, #fff6, transparent),
    radial-gradient(1.5px 1.5px at 68% 18%, #fff8, transparent),
    radial-gradient(1.5px 1.5px at 81% 33%, #fff6, transparent),
    radial-gradient(1.5px 1.5px at 90% 12%, #fff9, transparent),
    linear-gradient(#0d1424, #22345a 70%, #4a4a6e);
}
.moon {
  position: absolute;
  left: 50%;
  top: 34px;
  width: 250px;
  height: 250px;
  margin-left: -125px;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 34%, #fff3d6, #f5d36b 55%, #e8a26f);
  box-shadow: 0 0 calc(var(--glow) * 110px) rgba(245, 211, 107, calc(var(--glow) * 0.55));
  transform: translateY(var(--moon-y)) scale(var(--moon-size));
}
.hill {
  position: absolute;
  left: 0;
  width: 100%;
  height: 200px;
  bottom: 0;
}
.hill.back { fill: #2c4270; transform: translateY(calc((1 - var(--rise)) * 120px)); bottom: 20px; }
.hill.middle { fill: #1d2f55; transform: translateY(calc((1 - var(--rise)) * 170px)); bottom: -20px; }
.hill.front { fill: #111d38; transform: translateY(calc((1 - var(--rise)) * 220px)); bottom: -60px; }
.beam {
  position: absolute;
  left: 50%;
  top: -60px;
  width: 520px;
  height: 560px;
  margin-left: -260px;
  transform-origin: 50% 0;
  transform: rotate(var(--angle));
  opacity: calc(var(--light) * 0.5);
  background: linear-gradient(rgba(255, 246, 224, 0.75), rgba(255, 246, 224, 0) 92%);
  clip-path: polygon(47% 0, 53% 0, 100% 100%, 0 100%);
  mix-blend-mode: screen;
}
.title {
  position: absolute;
  inset: 150px 0 auto;
  display: flex;
  justify-content: center;
  color: #fffaf0;
  font: 800 92px/1 var(--pg-font);
  text-shadow: 0 6px 24px rgba(10, 16, 32, 0.55);
}
.title span { margin: 0 calc(var(--tracking) / 2); display: block; }
.tagline {
  position: absolute;
  inset: 258px 0 auto;
  height: 24px;
  text-align: center;
  color: #fffaf0;
  opacity: var(--tagline-opacity);
  font: 500 19px/24px var(--pg-font);
  text-shadow: 0 2px 10px rgba(10, 16, 32, 0.8);
}
.curtain {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 51%;
  background:
    repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.42) 0 6px, rgba(0, 0, 0, 0) 26px 34px, rgba(255, 255, 255, 0.1) 40px, rgba(0, 0, 0, 0.42) 56px),
    linear-gradient(transparent 60%, rgba(0, 0, 0, 0.4)),
    var(--curtain);
  box-shadow: 0 0 40px rgba(0, 0, 0, 0.6);
}
.curtain.left { left: 0; transform-origin: 0 0; transform: scaleX(calc(1 - var(--open) * 0.86)); }
.curtain.right { right: 0; transform-origin: 100% 0; transform: scaleX(calc(1 - var(--open) * 0.86)); }
.valance {
  position: absolute;
  inset: -12px 0 auto;
  height: 52px;
  background:
    radial-gradient(ellipse 48px 44px at 47px 8px, transparent 0 0),
    linear-gradient(rgba(0, 0, 0, 0.1), rgba(0, 0, 0, 0.35)),
    var(--curtain);
  -webkit-mask: radial-gradient(ellipse 52px 50px at 50% 0, #000 98%, transparent) 0 0 / 94px 100% repeat-x;
  mask: radial-gradient(ellipse 52px 50px at 50% 0, #000 98%, transparent) 0 0 / 94px 100% repeat-x;
}
`
