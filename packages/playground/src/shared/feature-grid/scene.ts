export const FRAME = {width: 1160, height: 580}
export const PORTRAIT = {width: 720, height: 1240}

const CORES = 24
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

export const page = `
<div class="tile" data-tile="Cores">
  <p><b data-value></b> cores</p>
  <div class="cores">${'<i></i>'.repeat(CORES)}</div>
  <small></small>
</div>
<div class="tile" data-tile="Speed">
  <p><b data-value></b>× faster</p>
  <div class="race">
    <span>G2</span><i class="track"><i class="bar"></i></i>
    <span>G1</span><i class="track"><i class="bar old"></i></i>
  </div>
  <small></small>
</div>
<div class="tile chip">
  <div class="package">
    <div class="die">${BLOCKS.map(
      (area) => `<i style="grid-area: ${area}"></i>`,
    ).join('')}</div>
    <div class="sheen"></div>
    <strong></strong>
  </div>
  <small></small>
</div>
<div class="tile" data-tile="Battery">
  <div class="ring"></div>
  <p><b data-value></b><br />hours</p>
  <small></small>
</div>
<div class="tile" data-tile="Bandwidth">
  <p><b data-value></b> GB/s</p>
  <div class="lanes">${'<i></i>'.repeat(4)}</div>
  <small></small>
</div>
<div class="tile" data-tile="Noise">
  <svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true"><path /></svg>
  <p><b data-value></b> dB</p>
  <small></small>
</div>
`

export const css = `
.pg-shell { background: #ececf0; }
.pg-frame {
  display: grid;
  grid-template: 1fr 1fr 1fr / 1fr 1.12fr 1fr;
  gap: 14px;
  box-sizing: border-box;
  padding: 12px 16px;
}
.tile {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 20px 22px;
  border-radius: 28px;
  background: #fff;
  color: #101114;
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
.tile b { font-size: 62px; font-weight: 600; letter-spacing: -0.065em; font-variant-numeric: tabular-nums; }
.tile small { color: #6d6f78; font: 500 14px/19px var(--pg-font); letter-spacing: -0.01em; }

.cores { position: absolute; right: 22px; top: 24px; display: grid; grid-template-columns: repeat(6, 15px); gap: 5px; }
.cores i { height: 15px; border-radius: 4px; background: #e6e7ec; }
.cores i[data-on] { background: var(--accent); }

[data-tile='Speed'] b { font-size: 112px; line-height: 0.86; }
.race { display: grid; grid-template-columns: auto 1fr; gap: 10px 14px; align-items: center; font: 500 14px/1 var(--pg-font); }
.race .track { height: 40px; border-radius: 12px; background: #f0f0f4; overflow: hidden; }
.race .bar { display: block; height: 100%; width: calc(var(--fill) * 100%); border-radius: 12px; background: var(--accent); }
.race .old { width: calc(var(--fill) / var(--times) * 100%); background: #b9bbc5; }

.chip { align-items: center; background: radial-gradient(circle at 50% 44%, color-mix(in oklab, var(--glow) calc(var(--power) * 46%), #08090c), #08090c 72%); }
.chip small { color: rgba(255, 255, 255, 0.66); }
.package {
  position: relative;
  width: 268px;
  height: 268px;
  margin-top: 14px;
  padding: 15px;
  box-sizing: border-box;
  border-radius: 30px;
  background: linear-gradient(145deg, #34373f, #0d0e12 46%, #22252b);
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.14),
    0 0 calc(var(--power) * 90px) color-mix(in oklab, var(--glow) 70%, transparent),
    0 30px 50px rgba(0, 0, 0, 0.7);
  transform: perspective(900px) rotateX(calc(var(--tilt) * 1deg)) rotateY(calc(var(--turn) * 1deg));
}
.die {
  display: grid;
  grid-template: repeat(8, 1fr) / repeat(8, 1fr);
  gap: 3px;
  height: 100%;
  overflow: hidden;
  border-radius: 17px;
  background: #050608;
}
.die i {
  border-radius: 4px;
  opacity: calc(0.16 + var(--power) * 0.84);
  background:
    repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.3) 0 1px, transparent 1px 5px),
    repeating-linear-gradient(rgba(0, 0, 0, 0.24) 0 1px, transparent 1px 7px),
    linear-gradient(calc(var(--sweep) * 1deg), #0d1a2b, var(--glow) 48%, #eafaff 52%, #17406b 60%, #0c1524);
  background-size: auto, auto, 340px 340px;
}
.die i:nth-child(2n) { background-position: 0 0, 0 0, 90px 60px; }
.die i:nth-child(3n) { background-position: 0 0, 0 0, 190px 130px; }
.die i:nth-child(5n) { background-position: 0 0, 0 0, 260px 20px; }
.sheen {
  position: absolute;
  inset: 0;
  border-radius: 30px;
  background: linear-gradient(115deg, transparent calc(var(--sweep) * 0.5% - 24%), rgba(255, 255, 255, 0.34) calc(var(--sweep) * 0.5% - 8%), transparent calc(var(--sweep) * 0.5%));
}
.package strong {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #fff;
  font: 600 88px/1 var(--pg-font);
  letter-spacing: -0.07em;
  text-shadow: 0 2px 22px rgba(0, 10, 24, 0.85), 0 0 3px rgba(0, 10, 24, 0.6);
}

[data-tile='Battery'] { align-items: center; justify-content: flex-end; text-align: center; }
[data-tile='Battery'] p { position: absolute; inset: 24px 0 auto; height: 262px; display: grid; place-content: center; }
[data-tile='Battery'] b { font-size: 104px; line-height: 0.8; }
.ring {
  position: absolute;
  top: 24px;
  width: 262px;
  height: 262px;
  border-radius: 50%;
  background: conic-gradient(var(--accent) calc(var(--fill) * 1turn), #ececf1 0);
  mask: radial-gradient(closest-side, transparent 85%, #000 85.6%, #000 99.4%, transparent);
}

.lanes { position: absolute; right: 22px; top: 26px; display: grid; gap: 8px; width: 150px; }
.lanes i {
  height: 9px;
  border-radius: 5px;
  background:
    linear-gradient(90deg, transparent, var(--accent)) calc(var(--fill) * 260px - 80px + var(--lane)) 0 / 70px 100% no-repeat,
    #ececf1;
}

[data-tile='Noise'] svg { position: absolute; right: 22px; top: 26px; width: 160px; height: 60px; }
[data-tile='Noise'] path { fill: none; stroke: var(--accent); stroke-width: 3; vector-effect: non-scaling-stroke; stroke-linecap: round; }
`
