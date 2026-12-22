import bloom from '../../public/art/bloom.jpg'
import contour from '../../public/art/contour.jpg'
import cover from '../../public/art/eclipse.jpg'
import fluted from '../../public/art/fluted.jpg'
import orb from '../../public/art/orb.jpg'

/** The covers the album art can be swapped for. */
export const COVERS = {eclipse: cover, bloom, contour, fluted, orb}

/** The design size of the phone, in pixels. It runs off the bottom of the page. */
export const PHONE = {width: 1240, height: 600}

export const markup = `
<div class="phone">
  <i class="key" style="top: 330px; height: 78px"></i>
  <i class="key" style="top: 460px; height: 140px"></i>
  <div class="screen">
    <div class="light"></div>
    <div class="spill"></div>
    <div class="status">
      <span class="carrier"></span>
      <svg width="150" height="34" viewBox="0 0 150 34" fill="currentColor" aria-hidden="true">
        <rect x="0" y="21" width="8" height="12" rx="2.5"/><rect x="13" y="15" width="8" height="18" rx="2.5"/><rect x="26" y="8" width="8" height="25" rx="2.5"/><rect x="39" y="1" width="8" height="32" rx="2.5"/>
        <rect x="74.5" y="2.5" width="62" height="29" rx="9.5" fill="none" stroke="currentColor" stroke-width="3" opacity=".5"/><rect x="80" y="8" width="42" height="18" rx="5"/><path d="M141 12c3 .6 5 2.5 5 5s-2 4.4-5 5z" opacity=".5"/>
      </svg>
    </div>
    <div class="clock"><span class="date"></span><b class="time"></b></div>

    <div class="dock"><button class="island" aria-label="Tap the island">
      <span class="black"><i class="body"></i><i class="bubble"></i></span>
      <i class="lens"></i>

      <span class="face music">
        <span class="cover"><img src="${cover}" alt="" /></span>
        <span class="track"><b class="title"></b><span class="artist"></span></span>
        <span class="bars">${'<i></i>'.repeat(9)}</span>
        <span class="scrub"><span class="elapsed"></span><i><i></i></i><span class="remaining"></span></span>
      </span>

      <span class="face ride">
        <span class="eta"><span class="minutes"><b>4</b><span class="unit"> min</span></span><span class="pickup"></span></span>
        <span class="road">
          <i class="done"></i>
          <svg class="car" width="92" height="46" viewBox="0 0 92 46" aria-hidden="true">
            <rect x="1" y="1" width="90" height="44" rx="17" fill="#fff"/>
            <path d="M58 6.5c7 0 12 1 15 3 2.5 3 3.5 8 3.5 13.5S75.5 33.5 73 36.5c-3 2-8 3-15 3 2-5 3-11 3-16.5s-1-11.5-3-16.5Z" fill="#15161a"/>
            <path d="M25 8c-3 .5-6 1.5-8 3-2 3-3 7.5-3 12s1 9 3 12c2 1.5 5 2.5 8 3-1.5-5-2-10-2-15s.5-10 2-15Z" fill="#15161a"/>
            <path d="M29 5.5h25M29 40.5h25" stroke="#15161a" stroke-width="3" stroke-linecap="round"/>
          </svg>
          <i class="pin"></i>
        </span>
        <span class="plate"></span>
      </span>

      <span class="face timer">
        <svg width="56" height="56" viewBox="0 0 56 56" fill="none" stroke-width="7" aria-hidden="true">
          <circle cx="28" cy="28" r="23" stroke="#ff9c2a" opacity=".28"/>
          <circle class="ring" cx="28" cy="28" r="23" stroke="#ff9c2a" stroke-linecap="round" pathLength="1" stroke-dasharray="1" transform="rotate(-90 28 28)"/>
        </svg>
        <b class="count"></b>
      </span>
      <span class="face transfer">
        <svg width="66" height="66" viewBox="0 0 66 66" fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="33" cy="33" r="28" stroke="#4fd6ff" opacity=".25"/>
          <circle class="ring" cx="33" cy="33" r="28" stroke="#4fd6ff" pathLength="1" stroke-dasharray="1" transform="rotate(-90 33 33)"/>
          <path d="M33 22v21M24.5 35l8.5 8.5 8.5-8.5" stroke="#4fd6ff" stroke-width="5.5"/>
        </svg>
      </span>
    </button></div>
  </div>
</div>
<svg width="0" height="0" style="position: absolute" aria-hidden="true">
  <!-- Blurs the black shapes together, then sharpens the edge again. -->
  <filter id="merge" x="-20%" y="-20%" width="140%" height="160%" color-interpolation-filters="sRGB">
    <feGaussianBlur stdDeviation="13"/>
    <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 30 -13"/>
  </filter>
</svg>
`

export const css = `
.pg-shell {
  background:
    radial-gradient(ellipse 70% 60% at var(--page-x, 50%) var(--page-y, 0%), var(--page-glow, #f7f4ef), transparent 70%),
    var(--page-bg, #cfc9c0);
}
.pg-page { perspective: 2600px; }
/* Empty here, and it lies over the page. */
.pg-stage { pointer-events: none; }
.phone {
  position: absolute;
  inset: var(--top, 34px) var(--side, 20px) auto;
  height: 1900px;
  padding: var(--bezel, 26px);
  box-sizing: border-box;
  border-radius: var(--radius, 196px);
  background: var(--body, #050506);
  box-shadow:
    inset 0 0 0 2px var(--rim-dark, #8d877e),
    inset 0 3px 3px 5px var(--rim-light, #fffdf9),
    inset 0 0 2px 9px var(--frame, #c9c2b7),
    inset 0 -2px 2px 11px var(--frame-shade, #7a746b),
    inset 0 0 0 13px var(--edge, #1b1a19),
    0 0 0 1px rgba(40, 34, 28, 0.55),
    0 -2px 14px rgba(255, 255, 255, 0.9),
    0 60px 120px 10px var(--drop, rgba(74, 52, 34, 0.5)),
    0 14px 30px rgba(74, 52, 34, 0.35);
  transform-origin: 50% var(--origin, 8%);
  will-change: transform;
}
.key {
  position: absolute;
  left: -8px;
  width: 9px;
  border-radius: 5px 0 0 5px;
  background: linear-gradient(90deg, #6d6a66, var(--buttons, #d9d5cd) 45%, #57544f);
}
.screen {
  position: absolute;
  inset: var(--bezel, 26px);
  overflow: hidden;
  border-radius: var(--screen-r, 170px);
  background: var(--screen, #ff5a24);
  isolation: isolate;
}
/* Reeded glass over a slow light. */
.light {
  position: absolute;
  inset: 0;
  background:
    repeating-linear-gradient(90deg, rgb(255 255 255 / calc(0.2 * var(--rib, 1))) 0 2px, rgba(255, 255, 255, 0) 20px calc(var(--rib-pitch, 62px)), rgb(120 10 0 / calc(0.2 * var(--rib, 1))) calc(var(--rib-pitch, 62px) + 18px) calc(var(--rib-pitch, 62px) + 20px)),
    radial-gradient(circle var(--sun-size, 420px) at calc(var(--sun, 0.6) * 100%) var(--sun-y, 420px), var(--sun-core, #fff3d6) 0 30%, var(--sun-mid, rgba(255, 210, 130, 0.75)) 62%, transparent 100%),
    radial-gradient(ellipse 900px 700px at 10% 0, var(--corner, #ffb27a), transparent),
    linear-gradient(var(--angle, 180deg), var(--wall-1, #ff7a3c), var(--wall-2, #ff4a1c) var(--mid-at, 420px), var(--wall-3, #c81d10) var(--low-at, 900px), var(--wall-4, #7c0a0c));
}
.spill {
  position: absolute;
  left: 50%;
  top: -180px;
  width: 1300px;
  height: 760px;
  margin-left: -650px;
  background: radial-gradient(closest-side, var(--shade, rgba(70, 6, 0, 0.85)), transparent);
  opacity: var(--spill, 0);
}
.status {
  position: absolute;
  inset: var(--status-y, 48px) var(--status-x, 92px) auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.status > span { font-size: calc(32px * var(--size, 1)); }
.status svg { color: var(--icons, #fff); scale: var(--icon-scale, 1); transform-origin: 100% 50%; }
.clock {
  position: absolute;
  inset: var(--clock-top, 182px) 0 auto;
  text-align: center;
  transform-origin: 50% 0;
}
.clock span { display: block; font-size: calc(40px * var(--size, 1)); }
.clock b {
  display: block;
  margin-top: 6px;
  font-size: calc(330px * var(--size, 1));
  text-indent: -0.05em;
}
.island {
  all: unset;
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 104px;
  color: #fff;
  font: 500 32px/1 var(--pg-font);
  letter-spacing: -0.02em;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.dock { position: absolute; left: 50%; top: var(--island-top, 24px); width: 0; height: 104px; transform-origin: 50% 0; }
.island i, .island span, .island svg, .island b { position: absolute; }
.black { inset: 0; filter: url(#merge) drop-shadow(0 var(--drop-y, 26px) var(--drop-blur, 34px) var(--drop, rgba(60, 6, 0, 0.32))); }
.black i { left: 0; top: 0; background: var(--island, #000); }
.body { width: 320px; height: 104px; border-radius: 52px; }
.bubble { width: 104px; height: 104px; border-radius: 52px; }
.lens {
  left: var(--lens-x, 98px);
  top: var(--lens-y, 34px);
  width: var(--lens-size, 36px);
  height: var(--lens-size, 36px);
  border-radius: 50%;
  background:
    radial-gradient(circle at 36% 32%, var(--lens-glint, rgba(150, 190, 255, 0.85)) 0 5%, transparent 14%),
    radial-gradient(circle at 60% 66%, var(--lens, #2a3a78), #0d1230 48%, #06070d 70%);
  box-shadow: 0 0 0 2px var(--lens-ring, #101116);
}
.face { left: 0; top: 0; transform-origin: 50% 0; visibility: hidden; }
.music { width: 1000px; height: 356px; margin-left: -500px; }
.cover {
  left: var(--art-x, 40px);
  top: var(--art-y, 40px);
  width: var(--art-size, 196px);
  height: var(--art-size, 196px);
  overflow: hidden;
  border-radius: var(--art-r, 46px);
  box-shadow: 0 0 calc(var(--glow, 0) * 120px) rgb(var(--glow-rgb, 255 140 60) / calc(var(--glow, 0) * 0.75));
}
.cover img { width: 100%; height: 150%; object-fit: cover; object-position: var(--art-focus, 50%) 0; }
.track { left: 272px; top: 84px; width: 400px; }
.track b { left: 0; top: 0; font-size: calc(58px * var(--size, 1)); }
.track span { left: 2px; top: 72px; font-size: calc(38px * var(--size, 1)); white-space: nowrap; }
.bars { right: 52px; top: 82px; width: 206px; height: 112px; }
.bars i {
  top: 0;
  width: var(--bar-w, 14px);
  height: 112px;
  border-radius: var(--bar-r, 7px);
  background: linear-gradient(var(--bar-top, #ffd9a0), var(--bar-bottom, #ff7a2f));
  transform: scaleY(0.125);
}
${Array.from(
  {length: 9},
  (_, i) =>
    `.bars i:nth-child(${i + 1}) { left: calc(${i} * var(--bar-gap, 24px)); }`,
).join('\n')}
.scrub { left: 46px; right: 46px; top: 276px; height: 36px; font-variant-numeric: tabular-nums; }
.scrub > span { font-size: calc(28px * var(--size, 1)); }
.scrub span:first-child { left: 0; }
.scrub span:last-child { right: 0; }
.scrub > i { left: 84px; right: 112px; top: 12px; height: 12px; overflow: hidden; border-radius: var(--scrub-r, 6px); background: var(--scrub-track, #35322f); }
.scrub > i > i { inset: 0; border-radius: var(--scrub-r, 6px); background: var(--scrub-fill, #fff); transform: scaleX(0.3); transform-origin: 0 50%; }
.ride { width: 960px; height: 196px; margin-left: -480px; }
.eta { left: 56px; top: 42px; }
.minutes { left: 0; top: 0; font-size: calc(68px * var(--size, 1)); white-space: nowrap; }
.island .minutes b, .island .minutes .unit { position: static; font-variant-numeric: tabular-nums; }
.island .minutes b { font-weight: inherit; }
.eta > span:last-child { left: 2px; top: 82px; font-size: calc(30px * var(--size, 1)); white-space: nowrap; }
.road { left: 368px; top: 98px; width: 360px; height: 0; }
.road::before { content: ''; position: absolute; left: 0; right: 0; top: -5px; height: var(--road-h, 10px); border-radius: 5px; background: var(--road, #35322f); }
.done { left: 0; top: -5px; width: 360px; height: var(--road-h, 10px); border-radius: 5px; background: var(--accent, #ffc400); transform: scaleX(0.05); transform-origin: 0 50%; }
.car { left: -40px; top: -23px; filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.6)); }
.car rect { fill: var(--car, #fff); }
.car path:not([stroke]) { fill: var(--car-glass, #15161a); }
.pin { right: -13px; top: -13px; width: 26px; height: 26px; border-radius: 50%; background: var(--pin, #fff); box-shadow: inset 0 0 0 7px #000, 0 0 0 5px var(--pin, #fff); }
.plate {
  right: 52px;
  top: 66px;
  padding: 0 16px;
  border-radius: var(--plate-r, 13px);
  background: var(--accent, #ffc400);
  font-size: calc(34px * var(--size, 1));
  white-space: nowrap;
}
.timer { width: 320px; height: 104px; margin-left: -240px; }
.timer svg { left: 25px; top: 24px; }
.timer circle { stroke: var(--timer, #ff9c2a); stroke-width: var(--timer-w, 7px); }
.timer b { right: 34px; top: 30px; font-size: calc(44px * var(--size, 1)); font-variant-numeric: tabular-nums; }
.transfer { width: 104px; height: 104px; margin-left: 138px; }
.transfer svg { left: 19px; top: 19px; }
.transfer circle { stroke: var(--transfer, #4fd6ff); stroke-width: var(--transfer-w, 7px); }
.transfer path { stroke: var(--transfer, #4fd6ff); }
`
