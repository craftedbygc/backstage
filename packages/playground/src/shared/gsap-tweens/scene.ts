import cover from '../../public/art/eclipse.jpg'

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
      <span>Fjord 5G</span>
      <svg width="150" height="34" viewBox="0 0 150 34" fill="currentColor" aria-hidden="true">
        <rect x="0" y="21" width="8" height="12" rx="2.5"/><rect x="13" y="15" width="8" height="18" rx="2.5"/><rect x="26" y="8" width="8" height="25" rx="2.5"/><rect x="39" y="1" width="8" height="32" rx="2.5"/>
        <rect x="74.5" y="2.5" width="62" height="29" rx="9.5" fill="none" stroke="currentColor" stroke-width="3" opacity=".5"/><rect x="80" y="8" width="42" height="18" rx="5"/><path d="M141 12c3 .6 5 2.5 5 5s-2 4.4-5 5z" opacity=".5"/>
      </svg>
    </div>
    <div class="clock"><span>Tuesday 22 December</span><b>9:41</b></div>

    <button class="island" aria-label="Tap the island">
      <span class="black"><i class="body"></i><i class="bubble"></i></span>
      <i class="lens"></i>

      <span class="face music">
        <span class="cover"><img src="${cover}" alt="" /></span>
        <span class="track"><b>Totality</b><span>Ines Varga</span></span>
        <span class="bars">${'<i></i>'.repeat(9)}</span>
        <span class="scrub"><span>1:12</span><i><i></i></i><span>−2:46</span></span>
      </span>

      <span class="face ride">
        <span class="eta"><span class="minutes"><b>4</b> min</span><span>Pick-up, Quay Street</span></span>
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
        <span class="plate">KV 408</span>
      </span>

      <span class="face timer">
        <svg width="56" height="56" viewBox="0 0 56 56" fill="none" stroke-width="7" aria-hidden="true">
          <circle cx="28" cy="28" r="23" stroke="#ff9c2a" opacity=".28"/>
          <circle class="ring" cx="28" cy="28" r="23" stroke="#ff9c2a" stroke-linecap="round" pathLength="1" stroke-dasharray="1" transform="rotate(-90 28 28)"/>
        </svg>
        <b>0:42</b>
      </span>
      <span class="face transfer">
        <svg width="66" height="66" viewBox="0 0 66 66" fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="33" cy="33" r="28" stroke="#4fd6ff" opacity=".25"/>
          <circle class="ring" cx="33" cy="33" r="28" stroke="#4fd6ff" pathLength="1" stroke-dasharray="1" transform="rotate(-90 33 33)"/>
          <path d="M33 22v21M24.5 35l8.5 8.5 8.5-8.5" stroke="#4fd6ff" stroke-width="5.5"/>
        </svg>
      </span>
    </button>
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
    radial-gradient(ellipse 70% 60% at 50% 0%, #f7f4ef, rgba(247, 244, 239, 0) 70%),
    #cfc9c0;
}
.pg-page { perspective: 2600px; }
/* Empty here, and it lies over the page. */
.pg-stage { pointer-events: none; }
.phone {
  position: absolute;
  inset: 34px 20px auto;
  height: 1900px;
  padding: 26px;
  box-sizing: border-box;
  border-radius: 196px;
  background: #050506;
  box-shadow:
    inset 0 0 0 2px #8d877e,
    inset 0 3px 3px 5px #fffdf9,
    inset 0 0 2px 9px #c9c2b7,
    inset 0 -2px 2px 11px #7a746b,
    inset 0 0 0 13px #1b1a19,
    0 0 0 1px rgba(40, 34, 28, 0.55),
    0 -2px 14px rgba(255, 255, 255, 0.9),
    0 60px 120px 10px rgba(74, 52, 34, 0.5),
    0 14px 30px rgba(74, 52, 34, 0.35);
  transform-origin: 50% 8%;
  will-change: transform;
}
.key {
  position: absolute;
  left: -8px;
  width: 9px;
  border-radius: 5px 0 0 5px;
  background: linear-gradient(90deg, #6d6a66, #d9d5cd 45%, #57544f);
}
.screen {
  position: absolute;
  inset: 26px;
  overflow: hidden;
  border-radius: 170px;
  background: #ff5a24;
  isolation: isolate;
}
/* Reeded glass over a slow light. */
.light {
  position: absolute;
  inset: 0;
  background:
    repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.2) 0 2px, rgba(255, 255, 255, 0) 20px 62px, rgba(120, 10, 0, 0.2) 80px 82px),
    radial-gradient(circle 420px at calc(var(--sun, 0.6) * 100%) 420px, #fff3d6 0 30%, rgba(255, 210, 130, 0.75) 62%, rgba(255, 170, 80, 0) 100%),
    radial-gradient(ellipse 900px 700px at 10% 0, #ffb27a, rgba(255, 178, 122, 0)),
    linear-gradient(#ff7a3c, #ff4a1c 420px, #c81d10 900px, #7c0a0c);
}
.spill {
  position: absolute;
  left: 50%;
  top: -180px;
  width: 1300px;
  height: 760px;
  margin-left: -650px;
  background: radial-gradient(closest-side, rgba(70, 6, 0, 0.85), rgba(70, 6, 0, 0));
  opacity: var(--spill, 0);
}
.status {
  position: absolute;
  inset: 48px 92px auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #fff;
  font: 600 32px/1 var(--pg-font);
  letter-spacing: -0.02em;
}
.clock {
  position: absolute;
  inset: 182px 0 auto;
  color: #fff;
  text-align: center;
  transform-origin: 50% 0;
}
.clock span { display: block; font: 600 40px/1 var(--pg-font); letter-spacing: -0.02em; }
.clock b {
  display: block;
  margin-top: 6px;
  font: 600 330px/0.92 var(--pg-font);
  letter-spacing: -0.065em;
  text-indent: -0.05em;
}
.island {
  all: unset;
  position: absolute;
  left: 50%;
  top: 24px;
  width: 0;
  height: 104px;
  color: #fff;
  font: 500 32px/1 var(--pg-font);
  letter-spacing: -0.02em;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.island i, .island span, .island svg, .island b { position: absolute; }
.black { inset: 0; filter: url(#merge) drop-shadow(0 26px 34px rgba(60, 6, 0, 0.32)); }
.black i { left: 0; top: 0; background: #000; }
.body { width: 320px; height: 104px; border-radius: 52px; }
.bubble { width: 104px; height: 104px; border-radius: 52px; }
.lens {
  left: 98px;
  top: 34px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background:
    radial-gradient(circle at 36% 32%, rgba(150, 190, 255, 0.85) 0 5%, rgba(150, 190, 255, 0) 14%),
    radial-gradient(circle at 60% 66%, #2a3a78, #0d1230 48%, #06070d 70%);
  box-shadow: 0 0 0 2px #101116;
}
.face { left: 0; top: 0; transform-origin: 50% 0; visibility: hidden; }
.music { width: 1000px; height: 356px; margin-left: -500px; }
.cover {
  left: 40px;
  top: 40px;
  width: 196px;
  height: 196px;
  overflow: hidden;
  border-radius: 46px;
  box-shadow: 0 0 calc(var(--glow, 0) * 120px) rgba(255, 140, 60, calc(var(--glow, 0) * 0.75));
}
.cover img { width: 100%; height: 150%; object-fit: cover; object-position: 50% 0; }
.track { left: 272px; top: 84px; width: 400px; }
.track b { left: 0; top: 0; font: 600 58px/1 var(--pg-font); letter-spacing: -0.045em; }
.track span { left: 2px; top: 72px; color: #97928d; font-size: 38px; white-space: nowrap; }
.bars { right: 52px; top: 82px; width: 206px; height: 112px; }
.bars i {
  top: 0;
  width: 14px;
  height: 112px;
  border-radius: 7px;
  background: linear-gradient(#ffd9a0, #ff7a2f);
  transform: scaleY(0.125);
}
${Array.from(
  {length: 9},
  (_, i) => `.bars i:nth-child(${i + 1}) { left: ${i * 24}px; }`,
).join('\n')}
.scrub { left: 46px; right: 46px; top: 276px; height: 36px; color: #97928d; font: 500 28px/36px var(--pg-font); font-variant-numeric: tabular-nums; }
.scrub span:first-child { left: 0; }
.scrub span:last-child { right: 0; }
.scrub > i { left: 84px; right: 112px; top: 12px; height: 12px; overflow: hidden; border-radius: 6px; background: #35322f; }
.scrub > i > i { inset: 0; border-radius: 6px; background: #fff; transform: scaleX(0.3); transform-origin: 0 50%; }
.ride { width: 960px; height: 196px; margin-left: -480px; }
.eta { left: 56px; top: 42px; }
.minutes { left: 0; top: 0; font: 600 68px/1 var(--pg-font); letter-spacing: -0.05em; white-space: nowrap; }
.island .minutes b { position: static; font-weight: 600; font-variant-numeric: tabular-nums; }
.eta > span:last-child { left: 2px; top: 82px; color: #97928d; font-size: 30px; white-space: nowrap; }
.road { left: 368px; top: 98px; width: 360px; height: 0; }
.road::before { content: ''; position: absolute; left: 0; right: 0; top: -5px; height: 10px; border-radius: 5px; background: #35322f; }
.done { left: 0; top: -5px; width: 360px; height: 10px; border-radius: 5px; background: #ffc400; transform: scaleX(0.05); transform-origin: 0 50%; }
.car { left: -40px; top: -23px; filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.6)); }
.pin { right: -13px; top: -13px; width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 7px #000, 0 0 0 5px #fff; }
.plate {
  right: 52px;
  top: 66px;
  padding: 0 16px;
  border-radius: 13px;
  background: #ffc400;
  color: #15161a;
  font: 700 34px/62px var(--pg-font);
  letter-spacing: 0;
  white-space: nowrap;
}
.timer { width: 320px; height: 104px; margin-left: -240px; }
.timer svg { left: 25px; top: 24px; }
.timer b { right: 34px; top: 30px; color: #ff9c2a; font: 600 44px/1 var(--pg-font); font-variant-numeric: tabular-nums; letter-spacing: -0.03em; }
.transfer { width: 104px; height: 104px; margin-left: 138px; }
.transfer svg { left: 19px; top: 19px; }
`
