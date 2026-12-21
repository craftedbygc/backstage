export const acts = [
  {
    name: 'Dusk',
    line: 'Scroll, or drag the playhead. They are the same thing.',
  },
  {name: 'Night', line: 'The lighthouse and the stars are GSAP tweens.'},
  {name: 'Dawn', line: 'The sky is a Backstage object with keyframes.'},
]

const stars = Array.from({length: 70}, (_, i) => {
  // A fixed scatter, so the sky is the same on every load.
  const x = (i * 61.8) % 100
  const y = (i * 37.3 + (i % 7) * 5) % 92
  const size = 1.5 + ((i * 13) % 5) / 2.5
  return `<i style="left:${x.toFixed(1)}%;top:${y.toFixed(
    1,
  )}%;width:${size}px;height:${size}px"></i>`
}).join('')

export const markup = `
<div class="scene">
  <div class="sky"></div>
  <div class="stars">${stars}</div>
  <div class="orb sun"></div>
  <div class="orb moon"></div>
  <div class="sea"></div>
  <svg class="land far" viewBox="0 0 1600 200" preserveAspectRatio="none"><path d="M0 200V120c140-70 260-60 420 0 120 44 220 60 360 20 180-52 320-100 500-40 130 44 220 30 320-10v110z"/></svg>
  <div class="boat"><svg width="120" height="106" viewBox="0 0 130 116"><path d="M62 0h5v82h-5z" fill="#2b2028"/><path d="M60 6v68H12z" fill="#fffaf0"/><path d="M70 16v58h40z" fill="#eaddcd"/><path d="M0 82h130c-6 22-18 34-34 34H34C18 116 6 104 0 82z" fill="#d9705f"/></svg></div>
  <div class="tower">
    <div class="beam"></div>
    <svg width="150" height="210" viewBox="0 0 150 210"><path d="M0 210c10-40 40-62 78-62s62 22 72 62z" fill="#120f1a"/><path d="M60 60h30l8 98H52z" fill="#efe6da"/><path d="M57 88h36l2.500 24h-41z" fill="#d9705f"/><path d="M54 56h42v7H54z" fill="#120f1a"/><path d="M62 34h26v22H62z" fill="#3b3444"/><path class="lamp" d="M64 36h22v18H64z" fill="#ffe9a8"/><path d="M58 34l17-16 17 16z" fill="#120f1a"/></svg>
  </div>
</div>
<div class="track">
  ${acts
    .map(
      ({name, line}) =>
        `<section data-act="${name}"><div class="act"><h2>${name}</h2><p>${line}</p></div></section>`,
    )
    .join('')}
</div>
`

export const css = `
html, body { height: auto; scrollbar-width: none; }
html.lenis { scroll-behavior: auto; }
.pg-shell { position: fixed; pointer-events: none; }
.pg-caption { pointer-events: auto; }
.scene { position: fixed; inset: 0; overflow: hidden; }
.scene > * { position: absolute; }
.sky { inset: 0 0 54%; background: linear-gradient(var(--sky), var(--horizon)); }
.stars { inset: 0 0 56%; }
.stars i { position: absolute; border-radius: 50%; background: #fff; opacity: 0; }
.orb { left: 50%; top: 46%; border-radius: 50%; will-change: transform; }
.sun { width: 130px; height: 130px; margin: -65px; background: #ffd58a; box-shadow: 0 0 90px 20px rgba(255, 176, 110, 0.55); }
.moon { width: 84px; height: 84px; margin: -42px; background: radial-gradient(circle at 34% 36%, #fffaf0 0 46%, #e4dccd 47%); box-shadow: 0 0 70px 8px rgba(220, 226, 255, 0.3); }
.sea { inset: 46% 0 0; background: linear-gradient(color-mix(in srgb, var(--horizon) 62%, #0b1026), #080a14 78%); }
.land { left: 0; width: 100%; fill: color-mix(in srgb, var(--horizon) 34%, #14121f); }
.far { bottom: 54%; height: 9%; }
.boat { left: 0; top: calc(46% - 62px); will-change: transform; }
.tower { left: 62%; top: calc(46% - 176px); width: 150px; height: 210px; }
.tower svg { position: relative; display: block; }
.lamp { opacity: 0.15; }
.beam {
  position: absolute; left: 75px; top: 45px; width: 620px; height: 130px; margin-top: -65px;
  transform-origin: 0 50%; opacity: 0;
  background: linear-gradient(90deg, rgba(255, 236, 180, 0.7), transparent);
  clip-path: polygon(0 47%, 100% 0, 100% 100%, 0 53%);
}
.track { position: relative; }
.track section { height: 170vh; }
.act { position: sticky; top: 21vh; padding: 0 calc(var(--pg-right, 0px) + 20px) 0 calc(var(--pg-left, 0px) + 20px); text-align: center; text-shadow: 0 2px 30px rgba(10, 8, 20, 0.35); }
.act h2 { margin: 0; font: 600 clamp(56px, 8vw, 128px)/1 var(--pg-font); letter-spacing: -0.045em; }
.act p { margin: 10px 0 0; font-size: 16px; line-height: 24px; }
[data-axis='horizontal'] .track { display: flex; width: max-content; height: 100vh; }
[data-axis='horizontal'] section { width: 170vw; height: 100vh; }
[data-axis='horizontal'] .act { left: 0; top: 0; width: 100vw; margin-top: 21vh; box-sizing: border-box; float: left; }
`
