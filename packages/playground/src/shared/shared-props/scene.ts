export const lampMarkup = `
<span class="cord"></span>
<span class="head">
  <span class="cone"></span>
  <span class="bulb"></span>
  <span class="shade"></span>
</span>
`

export const css = `
.room {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 16px;
  background: linear-gradient(#1b1d28 0 82%, #11121a 82%);
}
.room::before {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--light);
  opacity: calc(var(--brightness) * 0.09);
}
.lamp {
  position: absolute;
  left: 0;
  top: -10px;
  width: 0;
  height: 0;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  transform: translateX(var(--x)) rotate(var(--sway));
  transform-origin: 0 0;
}
.lamp:focus-visible { outline: none; }
.cord {
  position: absolute;
  left: -1px;
  width: 2px;
  height: calc(var(--cord) + 14px);
  background: #55565f;
}
.head {
  position: absolute;
  top: calc(var(--cord) + 10px);
  left: 0;
  transform: scale(var(--shade));
  transform-origin: 0 0;
}
.shade {
  position: absolute;
  left: -52px;
  width: 104px;
  height: 58px;
  background: linear-gradient(90deg, rgba(0, 0, 0, 0.28), rgba(255, 255, 255, 0.16) 38%, rgba(0, 0, 0, 0.3)), var(--color);
  clip-path: path('M36 0 H68 C74 26 92 34 104 58 H0 C12 34 30 26 36 0Z');
}
.lamp:is([data-selected], :focus-visible) .shade { filter: brightness(1.25); }
.lamp:is([data-selected], :focus-visible) .head::after {
  content: '';
  position: absolute;
  left: -62px;
  top: -8px;
  width: 124px;
  height: 84px;
  border-radius: 10px;
  box-shadow: 0 0 0 2px var(--pg-accent);
}
.bulb {
  position: absolute;
  left: -15px;
  top: 43px;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--light), white 45%);
  opacity: calc(0.25 + var(--brightness) * 0.75);
  box-shadow: 0 0 calc(var(--brightness) * 60px) calc(var(--brightness) * 14px) var(--light);
}
/* Light falling from the shade; --spread is half the cone's angle. */
.cone {
  position: absolute;
  left: -420px;
  top: 40px;
  width: 840px;
  height: 460px;
  opacity: calc(var(--brightness) * 0.62);
  background: radial-gradient(ellipse 420px 300px at 50% 0, var(--light), transparent);
  -webkit-mask: conic-gradient(from calc(177deg - var(--spread) * 1deg) at 50% 0, transparent, #000 3deg calc(var(--spread) * 2deg + 3deg), transparent calc(var(--spread) * 2deg + 6deg));
  mask: conic-gradient(from calc(177deg - var(--spread) * 1deg) at 50% 0, transparent, #000 3deg calc(var(--spread) * 2deg + 3deg), transparent calc(var(--spread) * 2deg + 6deg));
  mix-blend-mode: screen;
  pointer-events: none;
}
`
