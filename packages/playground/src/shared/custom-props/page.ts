/** One photo in three formats, each with the same words. */
export const formats = [
  // `anchor`: where in the format the focal point goes
  {name: 'banner', width: 780, height: 440, zoom: 1, anchor: {x: 0.7, y: 0.4}},
  {name: 'strip', width: 780, height: 180, zoom: 1, anchor: {x: 0.7, y: 0.5}},
  {name: 'story', width: 380, height: 640, zoom: 1, anchor: {x: 0.6, y: 0.3}},
]

export const markup = formats
  .map(
    ({name}) => `<article class="format ${name}">
      <div class="photo"></div>
      <div class="wash"></div>
      <div class="copy">
        <h2 class="headline"></h2>
        <p class="line"></p>
        <span class="button"></span>
      </div>
    </article>`,
  )
  .join('')

export const css = `
.pg-shell { background: var(--page); }
.format { position: absolute; translate: 30px 30px; overflow: hidden; isolation: isolate; border-radius: 6px; background: #000; }
.banner { left: 0; top: 0; width: 780px; height: 440px; --headline: 118px; --gap: 14px; }
.strip { left: 0; top: 460px; width: 780px; height: 180px; --headline: 62px; --gap: 12px 0; }
.story { left: 800px; top: 0; width: 380px; height: 640px; --headline: 82px; --gap: 12px; }
.pg-frame[data-portrait] .strip { top: 460px; }
.pg-frame[data-portrait] .story { left: 200px; top: 660px; }
.photo, .wash { position: absolute; inset: 0; background-repeat: no-repeat; }
.copy { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-start; gap: var(--gap); padding: 32px; }
.headline { margin: 0 0 0 -0.04em; font-size: calc(var(--headline) * var(--size, 1)); }
.line { margin: 0; font: 400 16px/1.4 var(--pg-font); white-space: pre-line; }
.button { padding: 9px 18px 10px; font: 600 14px/18px var(--pg-font); }
.strip .copy { display: grid; grid-template-columns: 1fr auto; align-items: center; align-content: center; padding: 0 32px; }
.strip .line { grid-row: 2; }
.strip .button { grid-area: 1 / 2 / 3 / 3; }
`
