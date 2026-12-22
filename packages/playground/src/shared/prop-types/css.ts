export const css = `
.pg-shell { background: var(--surface); }
.page-fill { position: absolute; inset: 0; background: var(--fill, none); }
.table-light {
  position: absolute;
  inset: 0;
  opacity: calc(var(--brightness) * var(--strength, 1));
  background: radial-gradient(ellipse calc(58% * var(--spot-w, 1)) calc(70% * var(--spot-h, 1)) at var(--spot-x, 50%) var(--spot-y, 34%), var(--light), transparent 72%);
}
.heading {
  position: absolute;
  inset: 7cqh 6cqw auto;
  z-index: 3;
  margin: 0;
  font-size: calc(clamp(28px, 6cqw, 76px) * var(--size, 1));
  text-align: center;
  pointer-events: none;
}
.pg-frame { perspective: 1500px; transform-style: preserve-3d; }
.card {
  position: absolute;
  left: 50%;
  top: 50%;
  width: var(--card-w, 280px);
  height: var(--card-h, 392px);
  margin: calc(var(--card-h, 392px) / -2) 0 0 calc(var(--card-w, 280px) / -2);
  transform-style: preserve-3d;
  user-select: none;
}
.card-body {
  position: absolute;
  inset: 0;
  transform: var(--turn);
  transform-style: preserve-3d;
  transition: transform 90ms linear;
}
.face {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: var(--card-radius, 15px);
  background: var(--edge);
  backface-visibility: hidden;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.09) inset, 0 34px 60px -14px rgba(0, 0, 0, calc(0.75 * var(--shadow, 1)));
}
.face::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 var(--border, 0px) var(--border-color, #fff);
  pointer-events: none;
}
.card[data-selected] .front { outline: 2px solid #fff; outline-offset: 7px; }
.front img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }

/* Foil: thin rainbow lines and a moving band, burned into the artwork. */
.foil, .glare { position: absolute; inset: 0; pointer-events: none; }
.foil { opacity: 0; mix-blend-mode: color-dodge; }
.card[data-finish='holo'] .foil {
  opacity: calc(var(--shine) * 0.85);
  background:
    repeating-linear-gradient(var(--foil-angle, 114deg),
      hsl(350 90% 62%) 0%, hsl(45 95% 60%) 6%, hsl(110 80% 58%) 12%,
      hsl(180 90% 60%) 18%, hsl(230 95% 68%) 24%, hsl(290 90% 64%) 30%, hsl(350 90% 62%) 36%),
    repeating-linear-gradient(0deg, rgba(0, 0, 0, calc(0.6 * var(--lines, 1))) 0 1px, rgba(255, 255, 255, calc(0.1 * var(--lines, 1))) 1px 3px);
  background-size: calc(260% * var(--foil-scale, 1)) calc(260% * var(--foil-scale, 1)), 100% 100%;
  background-position: var(--shift-x) var(--shift-y), 0 0;
  background-blend-mode: multiply;
  filter: hue-rotate(var(--hue, 0deg)) brightness(0.62) contrast(1.35);
}
.card[data-finish='chrome'] .foil {
  opacity: calc(var(--shine) * 0.9);
  background: linear-gradient(var(--chrome-angle, 112deg),
    #111 20%, #888 34%, #fff 40%, #777 46%, #161616 56%, #999 68%, #fff 73%, #333 82%);
  background-size: calc(240% * var(--foil-scale, 1)) calc(240% * var(--foil-scale, 1));
  background-position: var(--shift-x) var(--shift-y);
  filter: hue-rotate(var(--hue, 0deg)) brightness(0.75);
}
.glare {
  opacity: calc(var(--shine) * 0.75 * var(--glare, 1));
  background: radial-gradient(circle at var(--shift-x) calc(var(--shift-y) - 34%), rgba(255, 255, 255, 0.85), rgba(255, 255, 255, 0) 52%);
  mix-blend-mode: overlay;
}
.card[data-finish='matte'] .glare { opacity: calc(var(--shine) * 0.4 * var(--glare, 1)); }

.card-text {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  padding: calc(15px * var(--pad, 1)) calc(16px * var(--pad, 1)) calc(14px * var(--pad, 1));
  color: var(--ink);
  font: 500 11px/14px var(--pg-font);
  font-family: var(--caption-font, var(--pg-font));
  font-size: calc(11px * var(--caption, 1));
  line-height: calc(14px * var(--caption, 1));
  font-weight: var(--caption-weight, 500);
  letter-spacing: var(--caption-tracking, 0);
  text-transform: var(--caption-case, none);
}
.card[data-theme='light'] .card-text { color: #0c0c0e; }
.row { display: flex; justify-content: space-between; }
.card-title {
  margin: auto -2px 10px;
  overflow-wrap: anywhere;
}
.sold::before {
  content: '';
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: 5px;
  border-radius: 50%;
  background: var(--sold, #ff3b1f);
}

.card[data-layout='framed'] img { inset: 40px 14px auto; width: calc(100% - 28px); height: calc(262px * var(--hs, 1)); border-radius: 5px; }
.card[data-layout='framed'] .foil, .card[data-layout='framed'] .glare { inset: 40px 14px auto; height: calc(262px * var(--hs, 1)); border-radius: 5px; }
.card[data-layout='split'] img { height: 58%; }
.card[data-layout='split'] .foil, .card[data-layout='split'] .glare { height: 58%; }

.back {
  display: grid;
  place-items: center;
  transform: rotateY(180deg);
  background:
    repeating-radial-gradient(circle at 50% 50%, var(--rings, rgba(255, 255, 255, 0.13)) 0 1px, transparent 1px var(--ring-gap, 9px)),
    var(--back, #0c0c0f);
}
.back span {
  display: grid;
  place-items: center;
  width: var(--badge, 74px);
  height: var(--badge, 74px);
  border-radius: 50%;
  background: var(--badge-fill, #f1efe9);
  color: var(--badge-ink, #0c0c0f);
  font: 700 var(--badge-font, 38px)/1 var(--pg-font);
}
`
