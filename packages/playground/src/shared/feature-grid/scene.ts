export const FRAME = {width: 1160, height: 580}
export const PORTRAIT = {width: 720, height: 1240}

export const CORES = 24
const BLOCKS = [
  '1 / 1 / 4 / 4',
  '1 / 4 / 3 / 7',
  '1 / 7 / 5 / 9',
  '4 / 1 / 7 / 3',
  '3 / 4 / 6 / 7',
  '5 / 7 / 7 / 9',
  '7 / 1 / 9 / 5',
  '6 / 3 / 7 / 7',
  '7 / 5 / 9 / 7',
  '7 / 7 / 9 / 9',
  '4 / 3 / 6 / 4',
]

/** `n × n` equal blocks on the die's 8 × 8 grid. */
const evenBlocks = (n: number) =>
  Array.from({length: n * n}, (_, i) => {
    const span = 8 / n
    const [row, col] = [Math.floor(i / n) * span + 1, (i % n) * span + 1]
    return `${row} / ${col} / ${row + span} / ${col + span}`
  })

/** How the die is cut up: the hand-drawn default, or an even grid. */
export const FLOORPLANS = {
  cores: BLOCKS,
  quad: evenBlocks(2),
  mosaic: evenBlocks(4),
  fine: evenBlocks(8),
}
export type Floorplan = keyof typeof FLOORPLANS

export const dieCells = (plan: Floorplan) =>
  FLOORPLANS[plan].map((area) => `<i style="grid-area: ${area}"></i>`).join('')

export const page = `
<div class="tile" data-tile="Cores">
  <p><b data-value></b> <span class="unit"></span></p>
  <div class="cores">${'<i></i>'.repeat(CORES)}</div>
  <small></small>
</div>
<div class="tile" data-tile="Speed">
  <p><b data-value></b><span class="unit"></span></p>
  <div class="race">
    <span class="lead"></span><i class="track"><i class="bar"></i></i>
    <span class="rival"></span><i class="track"><i class="bar old"></i></i>
  </div>
  <small></small>
</div>
<div class="tile chip">
  <div class="package">
    <div class="die">${dieCells('cores')}</div>
    <div class="pins"></div>
    <div class="sheen"></div>
    <strong></strong>
  </div>
  <small></small>
</div>
<div class="tile" data-tile="Battery">
  <div class="ring"></div>
  <p><b data-value></b><br /><span class="unit"></span></p>
  <small></small>
</div>
<div class="tile" data-tile="Bandwidth">
  <p><b data-value></b> <span class="unit"></span></p>
  <div class="lanes">${'<i></i>'.repeat(4)}</div>
  <small></small>
</div>
<div class="tile" data-tile="Noise">
  <svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true"><path /></svg>
  <p><b data-value></b> <span class="unit"></span></p>
  <small></small>
</div>
`

// Everything an object can change reaches the CSS as a variable with the
// original design as its fallback, so the page reads like a stylesheet.
export const css = `
.pg-shell { background: #ececf0; }
.pg-frame {
  display: grid;
  grid-template: var(--rows, 1fr 1fr 1fr) / var(--cols, 1fr 1.12fr 1fr);
  gap: var(--gap, 14px);
  box-sizing: border-box;
  padding: var(--pad-y, 12px) var(--pad-x, 16px);
}
.tile {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  direction: ltr;
  padding: calc(20px * var(--padding, 1)) calc(22px * var(--padding, 1));
  border-radius: calc(var(--radius, 28px) * var(--corners, 1));
  background: var(--surface, #fff);
  color: var(--ink, #101114);
  opacity: var(--in);
  transform: translateY(calc((1 - var(--in)) * 46px)) scale(calc(0.9 + var(--in) * 0.1));
  cursor: pointer;
}
[data-tile='Cores'] { grid-area: 1 / 1; }
[data-tile='Speed'] { grid-area: 2 / 1 / 4 / 2; }
.chip { grid-area: 1 / 2 / 3 / 3; }
[data-tile='Battery'] { grid-area: 1 / 3 / 3 / 4; }
[data-tile='Bandwidth'] { grid-area: 3 / 2; }
[data-tile='Noise'] { grid-area: 3 / 3; }
.pg-frame[data-portrait] {
  grid-template: 372px 1fr 1fr 184px 170px / 1fr 1fr;
  .chip { grid-area: 1 / 1 / 2 / 3; }
  [data-tile='Speed'] { grid-area: 2 / 1 / 4 / 2; }
  [data-tile='Battery'] { grid-area: 2 / 2 / 4 / 3; }
  [data-tile='Cores'] { grid-area: 4 / 1; }
  [data-tile='Noise'] { grid-area: 4 / 2; }
  [data-tile='Bandwidth'] { grid-area: 5 / 1 / 6 / 3; }
}
.tile p { margin: 0; font: 500 24px/1 var(--pg-font); letter-spacing: -0.04em; }
.tile .unit { font-size: calc(24px * var(--size, 1)); }
.tile b { font-size: calc(62px * var(--size, 1)); font-variant-numeric: tabular-nums; }
.tile small { font-size: calc(14px * var(--size, 1)); }

.cores { position: absolute; right: 22px; top: 24px; display: grid; grid-template-columns: repeat(var(--columns, 6), var(--cell, 15px)); gap: var(--cell-gap, 5px); }
.cores i { height: var(--cell, 15px); border-radius: var(--cell-radius, 4px); background: var(--off, #e6e7ec); }
.cores i[data-on] { background: var(--accent); }

[data-tile='Speed'] b { font-size: calc(112px * var(--size, 1)); }
.race { display: grid; grid-template-columns: auto 1fr; gap: 10px 14px; align-items: center; font: 500 14px/1 var(--pg-font); }
.race .track { height: var(--bar-height, 40px); border-radius: var(--bar-radius, 12px); background: var(--track, #f0f0f4); overflow: hidden; }
.race .bar { display: block; height: 100%; width: calc(var(--fill) * 100%); border-radius: var(--bar-radius, 12px); background: var(--accent); }
.race .old { width: calc(var(--fill) / var(--times) * 100%); background: var(--rival, #b9bbc5); }

.chip { align-items: center; background: radial-gradient(circle at var(--halo-x, 50%) var(--halo-y, 44%), color-mix(in oklab, var(--glow) calc(var(--power) * var(--halo, 46) * 1%), var(--base, #08090c)), var(--base, #08090c) var(--halo-size, 72%)); }
.package {
  position: relative;
  width: calc(268px * var(--chip-size, 1));
  height: calc(268px * var(--chip-size, 1));
  margin-top: calc(14px + var(--package-y, 0px));
  padding: var(--inset, 15px);
  box-sizing: border-box;
  border-radius: var(--package-radius, 30px);
  background: linear-gradient(var(--body-angle, 145deg), var(--body-a, #34373f), var(--body-b, #0d0e12) 46%, var(--body-c, #22252b));
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.14),
    0 0 calc(var(--power) * 90px * var(--glow-size, 1)) color-mix(in oklab, var(--glow) 70%, transparent),
    0 30px 50px rgba(0, 0, 0, calc(0.7 * var(--drop, 1)));
  transform: perspective(900px) rotateX(calc(var(--tilt) * 1deg)) rotateY(calc(var(--turn) * 1deg));
}
.die {
  display: grid;
  grid-template: repeat(8, 1fr) / repeat(8, 1fr);
  gap: var(--die-gap, 3px);
  height: 100%;
  overflow: hidden;
  border-radius: var(--die-radius, 17px);
  background: var(--die, #050608);
}
.die i {
  border-radius: var(--block-radius, 4px);
  opacity: calc(0.16 + var(--power) * 0.84);
  background:
    repeating-linear-gradient(90deg, rgba(0, 0, 0, calc(0.3 * var(--circuit, 1))) 0 1px, transparent 1px var(--pitch-x, 5px)),
    repeating-linear-gradient(rgba(0, 0, 0, calc(0.24 * var(--circuit, 1))) 0 1px, transparent 1px var(--pitch-y, 7px)),
    linear-gradient(calc(var(--sweep) * 1deg), var(--si-dark, #0d1a2b), var(--glow) 48%, var(--si-bright, #eafaff) 52%, var(--si-deep, #17406b) 60%, var(--si-edge, #0c1524));
  background-size: auto, auto, 340px 340px;
}
.die i:nth-child(2n) { background-position: 0 0, 0 0, 90px 60px; }
.die i:nth-child(3n) { background-position: 0 0, 0 0, 190px 130px; }
.die i:nth-child(5n) { background-position: 0 0, 0 0, 260px 20px; }
.sheen {
  position: absolute;
  inset: 0;
  border-radius: var(--package-radius, 30px);
  background: linear-gradient(115deg, transparent calc(var(--sweep) * 0.5% - 24%), rgba(255, 255, 255, calc(0.34 * var(--sheen, 1))) calc(var(--sweep) * 0.5% - 8%), transparent calc(var(--sweep) * 0.5%));
}
.pins { position: absolute; inset: 0; pointer-events: none; }
.pins div { position: absolute; display: flex; justify-content: space-between; }
.pins i { flex: none; background: var(--pin, #c9a24a); border-radius: 1px; }
.pins .top, .pins .bottom { left: 14%; right: 14%; height: var(--pin-length, 10px); align-items: flex-end; }
.pins .top { bottom: 100%; }
.pins .bottom { top: 100%; align-items: flex-start; }
.pins .top i, .pins .bottom i { width: var(--pin-width, 4px); height: 100%; }
.pins .left, .pins .right { top: 14%; bottom: 14%; width: var(--pin-length, 10px); flex-direction: column; }
.pins .left { right: 100%; align-items: flex-end; }
.pins .right { left: 100%; }
.pins .left i, .pins .right i { height: var(--pin-width, 4px); width: 100%; }
.package strong {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: calc(88px * var(--size, 1));
  text-shadow: 0 2px 22px rgba(0, 10, 24, calc(0.85 * var(--text-shadow, 1))), 0 0 3px rgba(0, 10, 24, calc(0.6 * var(--text-shadow, 1)));
}

[data-tile='Battery'] { align-items: center; justify-content: flex-end; text-align: center; }
[data-tile='Battery'] p { position: absolute; inset: 24px 0 auto; height: var(--ring, 262px); display: grid; place-content: center; }
[data-tile='Battery'] b { font-size: calc(104px * var(--size, 1)); }
.ring {
  position: absolute;
  top: 24px;
  width: var(--ring, 262px);
  height: var(--ring, 262px);
  border-radius: 50%;
  background: conic-gradient(from calc(var(--start, 0) * 1deg), var(--accent) calc(var(--fill) * 1turn), var(--track, #ececf1) 0);
  mask: radial-gradient(closest-side, transparent calc(var(--hole, 85) * 1%), #000 calc(var(--hole, 85) * 1% + 0.6%), #000 99.4%, transparent);
}

.lanes { position: absolute; right: 22px; top: 26px; display: grid; gap: var(--lane-gap, 8px); width: var(--lanes-width, 150px); }
.lanes i {
  height: var(--lane-height, 9px);
  border-radius: calc(var(--lane-height, 9px) * 5 / 9);
  background:
    linear-gradient(90deg, transparent, var(--accent)) calc(var(--fill) * 260px - 80px + var(--lane)) 0 / 70px 100% no-repeat,
    var(--track, #ececf1);
}

[data-tile='Noise'] svg { position: absolute; right: 22px; top: 26px; width: var(--wave-width, 160px); height: var(--wave-height, 60px); }
[data-tile='Noise'] path { fill: none; stroke: var(--accent); stroke-width: var(--stroke, 3); vector-effect: non-scaling-stroke; stroke-linecap: round; }
`
