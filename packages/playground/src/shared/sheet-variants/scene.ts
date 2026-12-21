export const markup = `
<div class="screen" data-variant="default">
  <div class="record"><div class="grooves"></div><div class="sticker"></div></div>
  <div class="heading">Late night<br />listening</div>
  <div class="cta">Hear the set</div>
</div>
<div class="size pg-label"></div>
`

export const css = `
.screen {
  position: absolute;
  left: 50%;
  top: 0;
  width: 640px;
  height: 360px;
  overflow: hidden;
  border-radius: 14px;
  background: radial-gradient(ellipse at 80% 40%, #35568c, #1a2645 62%);
  box-shadow: 0 0 0 7px #232327, 0 20px 40px rgba(0, 0, 0, 0.5);
  transform: translateX(-50%);
  transition: width 320ms cubic-bezier(0.2, 0, 0, 1), border-radius 320ms;
}
.screen[data-variant='mobile'] {
  width: 200px;
  border-radius: 24px;
}
.screen > * {
  position: absolute;
  left: 0;
  top: 0;
}
.record {
  border-radius: 50%;
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.45);
}
.grooves, .sticker {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  transform: rotate(var(--spin));
}
.grooves {
  background:
    conic-gradient(transparent 20deg, rgba(255, 255, 255, 0.16) 45deg, transparent 70deg 200deg, rgba(255, 255, 255, 0.16) 225deg, transparent 250deg),
    repeating-radial-gradient(#121216 0 2px, #1e1e24 3px 5px);
}
.sticker {
  inset: 33%;
  background:
    radial-gradient(circle, #1a2645 7%, transparent 8%),
    conic-gradient(var(--pg-coral) 0 50%, var(--pg-accent) 0);
}
.heading {
  color: #fffaf0;
  font-weight: 750;
  line-height: 1.02;
  letter-spacing: -0.03em;
  text-shadow: 0 2px 18px rgba(16, 24, 46, 0.55);
}
.cta {
  padding: 9px 16px;
  border-radius: 999px;
  background: var(--pg-accent);
  color: var(--pg-accent-ink);
  font-weight: 600;
}
.size {
  position: absolute;
  inset: auto 0 0;
  text-align: center;
}
[hidden] { display: none !important; }
`
