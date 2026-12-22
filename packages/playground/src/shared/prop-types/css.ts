export const css = `
.pg-shell { background: var(--surface); }
.table-light {
  position: absolute;
  inset: 0;
  opacity: var(--brightness);
  background: radial-gradient(ellipse 58% 70% at 50% 34%, var(--light), transparent 72%);
}
.pg-frame { perspective: 1500px; transform-style: preserve-3d; }
.card {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 280px;
  height: 392px;
  margin: -196px 0 0 -140px;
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
  border-radius: 15px;
  background: var(--edge);
  backface-visibility: hidden;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.09) inset, 0 34px 60px -14px rgba(0, 0, 0, 0.75);
}
.card[data-selected] .front { outline: 2px solid #fff; outline-offset: 7px; }
.front img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }

/* Foil: thin rainbow lines and a moving band, burned into the artwork. */
.foil, .glare { position: absolute; inset: 0; pointer-events: none; }
.foil { opacity: 0; mix-blend-mode: color-dodge; }
.card[data-finish='holo'] .foil {
  opacity: calc(var(--shine) * 0.85);
  background:
    repeating-linear-gradient(114deg,
      hsl(350 90% 62%) 0%, hsl(45 95% 60%) 6%, hsl(110 80% 58%) 12%,
      hsl(180 90% 60%) 18%, hsl(230 95% 68%) 24%, hsl(290 90% 64%) 30%, hsl(350 90% 62%) 36%),
    repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.6) 0 1px, rgba(255, 255, 255, 0.1) 1px 3px);
  background-size: 260% 260%, 100% 100%;
  background-position: var(--shift-x) var(--shift-y), 0 0;
  background-blend-mode: multiply;
  filter: brightness(0.62) contrast(1.35);
}
.card[data-finish='chrome'] .foil {
  opacity: calc(var(--shine) * 0.9);
  background: linear-gradient(112deg,
    #111 20%, #888 34%, #fff 40%, #777 46%, #161616 56%, #999 68%, #fff 73%, #333 82%);
  background-size: 240% 240%;
  background-position: var(--shift-x) var(--shift-y);
  filter: brightness(0.75);
}
.glare {
  opacity: calc(var(--shine) * 0.75);
  background: radial-gradient(circle at var(--shift-x) calc(var(--shift-y) - 34%), rgba(255, 255, 255, 0.85), rgba(255, 255, 255, 0) 52%);
  mix-blend-mode: overlay;
}
.card[data-finish='matte'] .glare { opacity: calc(var(--shine) * 0.4); }

.card-text {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  padding: 15px 16px 14px;
  color: var(--ink);
  font: 500 11px/14px var(--pg-font);
}
.card[data-theme='light'] .card-text { color: #0c0c0e; }
.row { display: flex; justify-content: space-between; }
.card-title {
  margin: auto -2px 10px;
  font-weight: 600;
  line-height: 0.92;
  overflow-wrap: anywhere;
}
.sold::before {
  content: '';
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: 5px;
  border-radius: 50%;
  background: #ff3b1f;
}

.card[data-layout='framed'] img { inset: 40px 14px auto; width: calc(100% - 28px); height: 262px; border-radius: 5px; }
.card[data-layout='framed'] .foil, .card[data-layout='framed'] .glare { inset: 40px 14px auto; height: 262px; border-radius: 5px; }
.card[data-layout='split'] img { height: 58%; }
.card[data-layout='split'] .foil, .card[data-layout='split'] .glare { height: 58%; }

.back {
  display: grid;
  place-items: center;
  transform: rotateY(180deg);
  background:
    repeating-radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.13) 0 1px, transparent 1px 9px),
    #0c0c0f;
}
.back span {
  display: grid;
  place-items: center;
  width: 74px;
  height: 74px;
  border-radius: 50%;
  background: #f1efe9;
  color: #0c0c0f;
  font: 700 38px/1 var(--pg-font);
}
`
