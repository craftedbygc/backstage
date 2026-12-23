/** Design size of the page, in pixels. The shell scales it to fit. */
export const FRAME = {width: 1600, height: 800}
export const PORTRAIT = {width: 900, height: 1300}

const COILS = 13
const SPACING = 62
const MAT = COILS * SPACING

type Cell = {column: number; row: number}
export const WATCH: Cell = {column: 3, row: 4}
export const EARBUDS: Cell = {column: 8, row: 9}
/** Where the cable meets the mat. */
export const SOCKET: Cell = {column: 0, row: 10}

/** Anime.js staggers outwards from this coil. */
export const GRID = [COILS, COILS]
export const coilIndex = ({column, row}: Cell) => row * COILS + column

const centre = (index: number) => (index + 0.5) * SPACING
const at = ({column, row}: Cell) =>
  `left: ${centre(column)}px; top: ${centre(row)}px`
const socketY = centre(SOCKET.row)

export const page = `
<div class="copy">
  <p class="brand">Lily</p>
  <h2 class="headline"><span class="line">Drop it</span><span class="line">anywhere.</span></h2>
  <p class="small">A charging mat with ${COILS * COILS} coils. Whatever you put down finds the nearest one.</p>
</div>
<div class="mat">
  <svg class="cable" width="1500" height="${MAT}" style="right: 100%">
    <path d="M 0 ${socketY - 60} C 420 ${socketY + 190}, 700 ${socketY + 150}, 960 ${socketY + 40} S 1330 ${socketY}, 1520 ${socketY}" />
  </svg>
  <div class="slab">
    <div class="coils">${'<i></i>'.repeat(COILS * COILS)}</div>
  </div>
  <div class="device watch" style="${at(WATCH)}">
    <div class="shade"></div>
    <div class="body">
      <div class="halo"></div>
      <div class="strap"></div>
      <div class="face">
        <svg viewBox="0 0 200 200">
          <circle class="track" cx="100" cy="100" r="84" />
          <circle class="ring" cx="100" cy="100" r="84" transform="rotate(-90 100 100)" />
        </svg>
        <svg class="badge" viewBox="0 0 100 100">
          <defs><path id="tick" d="M 42 82 L 12 53 L 24 41 L 42 59 L 78 20 L 90 32 Z" /></defs>
          <path class="bolt" d="M 58 6 L 20 56 L 46 56 L 38 94 L 80 42 L 53 42 Z" />
        </svg>
        <b class="level">0</b>
      </div>
    </div>
  </div>
  <div class="device earbuds" style="${at(EARBUDS)}">
    <div class="shade"></div>
    <div class="body">
      <div class="halo"></div>
      <div class="lid"></div>
      <div class="led"></div>
    </div>
  </div>
</div>`

export const css = `
.pg-page { background: var(--page, #cbbfff); transition: none; }
.pg-frame { color: var(--ink, #1c1136); }

.copy {
  position: absolute;
  z-index: 1;
  left: 84px;
  top: 0;
  bottom: 0;
  width: 760px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  pointer-events: none;
}
.brand {
  position: absolute;
  top: 64px;
  margin: 0;
  font: 600 30px/1 var(--pg-font);
  letter-spacing: -0.03em;
}
.headline {
  margin: 0;
  font: 600 calc(142px * var(--size, 1))/1.16 var(--pg-font);
  letter-spacing: -0.055em;
}
.headline .line { display: block; white-space: nowrap; }
.headline .line + .line { margin-top: -0.24em; }
.small {
  margin: 22px 0 0;
  max-width: 440px;
  font: 450 24px/1.4 var(--pg-font);
  letter-spacing: -0.01em;
  text-wrap: pretty;
}

.mat {
  position: absolute;
  left: 1210px;
  top: 400px;
  width: ${MAT}px;
  height: ${MAT}px;
  margin: ${-MAT / 2}px;
}
.slab {
  position: absolute;
  inset: 0;
  border-radius: 130px;
  background: var(--slab, #1c1136);
  box-shadow:
    inset 0 2px 3px rgba(255, 255, 255, 0.22),
    inset 0 -14px 30px rgba(0, 0, 0, 0.5),
    0 14px 24px rgba(41, 22, 105, 0.28),
    0 70px 110px rgba(41, 22, 105, 0.38);
}
.coils {
  display: grid;
  grid-template-columns: repeat(${COILS}, ${SPACING}px);
  grid-auto-rows: ${SPACING}px;
  place-items: center;
  /* Rounds off the corners, where a coil would hang over the edge. */
  border-radius: 130px;
  overflow: hidden;
}
.coils i {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: color-mix(in oklab, var(--lit, #ff6a3d) calc(var(--glow, 0) * 100%), var(--coil, #5a45a8));
}
.cable { position: absolute; top: 0; overflow: visible; }
.cable path {
  fill: none;
  stroke: var(--slab, #1c1136);
  stroke-width: 15;
  stroke-linecap: round;
}

.device { position: absolute; }
.device > * { position: absolute; }
.device .body { opacity: 0; }
.shade {
  opacity: 0;
  background: rgba(6, 2, 20, 0.7);
  filter: blur(18px);
}
.halo {
  position: absolute;
  inset: -10px;
  border-radius: inherit;
  box-shadow: 0 0 0 5px var(--lit, #ff6a3d);
}

.watch .body, .watch .shade {
  left: -125px;
  top: -125px;
  width: 250px;
  height: 250px;
  border-radius: 50%;
}
.watch .shade { margin: 14px 0 0 6px; }
.strap {
  position: absolute;
  left: 50%;
  top: -118px;
  bottom: -118px;
  width: 138px;
  margin-left: -69px;
  border-radius: 40px;
  background: linear-gradient(90deg, #d9d3ea, #fbfaff 22%, #ece7f8 78%, #bdb4d8);
}
.face {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: #0b0716;
  box-shadow:
    inset 0 0 0 9px #f6f3ff,
    inset 0 0 0 11px #a89fc4,
    0 3px 8px rgba(6, 2, 20, 0.4);
}
.face svg { position: absolute; inset: 14px; }
.face circle { fill: none; stroke-width: 13; stroke-linecap: round; }
.face .track { stroke: #2b2142; }
.face .ring { stroke: var(--lit, #ff6a3d); }
.face .badge {
  inset: 60px auto auto 50%;
  width: 34px;
  height: 34px;
  margin-left: -17px;
}
.bolt { fill: var(--lit, #ff6a3d); }
.level {
  position: absolute;
  inset: 98px 0 auto;
  color: #fff;
  font: 600 68px/1 var(--pg-font);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.05em;
  text-align: center;
}

.earbuds .body, .earbuds .shade {
  left: -130px;
  top: -92px;
  width: 260px;
  height: 184px;
  border-radius: 88px;
}
.earbuds .shade { margin: 14px 0 0 6px; }
.lid {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: radial-gradient(120% 130% at 32% 18%, #ffffff 30%, #e4def3 72%, #b9afd4);
  box-shadow:
    inset 0 -62px 0 -60px #a79dc2,
    inset 0 -8px 14px rgba(70, 50, 120, 0.25),
    0 3px 8px rgba(6, 2, 20, 0.4);
}
.led {
  position: absolute;
  left: 50%;
  bottom: 34px;
  width: 12px;
  height: 12px;
  margin-left: -6px;
  border-radius: 50%;
  background: var(--lit, #ff6a3d);
}

.pg-frame[data-portrait] .copy { left: 60px; bottom: auto; top: 150px; }
.pg-frame[data-portrait] .brand { top: -80px; }
.pg-frame[data-portrait] .mat { left: 450px; top: 960px; }
`
