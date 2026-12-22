export const finishes = [
  {name: 'Bone', color: '#d9d4c9', fabric: '#b5ae9f'},
  {name: 'Graphite', color: '#4b4c50', fabric: '#2b2b2e'},
  {name: 'Signal', color: '#ff4f1a', fabric: '#d93d0e'},
  {name: 'Glacier', color: '#9dbdd3', fabric: '#7f9fb6'},
]

export const backdrop = `
<div class="wall"></div>
<div class="pg-breakout behind"><span class="wordmark"></span></div>
`

export const markup = `
<div class="site">
  <nav>
    <span class="logo">Tacet</span>
    <span class="links"><span>Overview</span><span>Sound</span><span>Specs</span><span>Compare</span></span>
    <span class="buy">Buy</span>
  </nav>
  <div class="foot">
    <div class="copy">
      <h2></h2>
      <p></p>
    </div>
    <div class="order">
      <div class="swatches" role="group" aria-label="Finish"></div>
      <span class="price"></span>
    </div>
  </div>
</div>
`

export const css = `
.pg-shell { background: #e9e9ec; }
.wall {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 60% 50% at 50% 42%, #ffffff, rgba(255, 255, 255, 0) 70%),
    linear-gradient(#f3f3f5, #dfdfe4);
}
.behind { display: grid; place-items: center; }
.wordmark {
  font-weight: 700;
  font-size: min(calc(var(--size, 30) * 1cqw), 58cqh);
  line-height: 0.8;
  letter-spacing: calc(var(--tracking, -0.05) * 1em);
  color: var(--ink, #1d1d1f);
  opacity: var(--opacity, 1);
  transform: translateY(calc(var(--y, 0) * 1cqh));
  white-space: nowrap;
}
/* Between floating panels there is little height: keep to the headline. */
@container (max-height: 470px) {
  .site p { display: none; }
}
.site {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: clamp(12px, 3cqh, 28px) clamp(18px, 3cqw, 56px) clamp(14px, 4cqh, 44px);
  box-sizing: border-box;
  color: #1d1d1f;
  pointer-events: none;
}
.site nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font: 500 clamp(12px, 1.2cqw, 15px)/1 var(--pg-font);
}
.site .logo { font-weight: 700; font-size: 1.15em; letter-spacing: -0.03em; }
.site .links { display: flex; gap: 2.2em; color: #55555b; }
.site .buy { padding: 0.55em 1.1em; border-radius: 99px; background: #1d1d1f; color: #fff; }
.foot {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  opacity: var(--details, 1);
  transform: translateY(calc((1 - var(--details, 1)) * 20px));
}
.site h2 {
  margin: 0;
  font-weight: 600;
  font-size: clamp(16px, min(3cqw, 5.4cqh), 44px);
  line-height: 1.05;
  letter-spacing: -0.035em;
}
.site p {
  max-width: 30ch;
  margin: 0.6em 0 0;
  color: #55555b;
  font: 400 clamp(12px, 1.35cqw, 17px)/1.4 var(--pg-font);
  text-wrap: pretty;
}
.order { display: flex; flex-direction: column; align-items: flex-end; gap: 12px; }
.price { font: 500 clamp(12px, 1.35cqw, 17px)/1.2 var(--pg-font); }
.swatches { display: flex; gap: 9px; pointer-events: auto; }
.swatch {
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--color);
  box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.6), inset 0 -2px 4px rgba(0, 0, 0, 0.22);
  cursor: pointer;
}
.swatch[aria-pressed='true'] { outline: 2px solid #1d1d1f; outline-offset: 3px; }
.swatch:focus-visible { outline: 2px solid #1d1d1f; outline-offset: 3px; }
`
