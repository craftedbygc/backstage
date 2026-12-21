const rgb = (r: number, g: number, b: number) => ({r, g, b, a: 1})

export const shapes = [
  {
    name: 'Sun',
    x: 356,
    y: 84,
    color: rgb(0.99, 0.89, 0.64),
    svg: `<svg width="120" height="120"><circle cx="60" cy="60" r="58" fill="currentColor"/></svg>`,
  },
  {
    name: 'Island',
    x: 300,
    y: 158,
    color: rgb(0.24, 0.33, 0.5),
    svg: `<svg width="330" height="110" viewBox="0 0 330 110"><path d="M0 110C40 70 62 74 92 40s44-44 70-10 40 6 66 26 40 20 102 54z" fill="currentColor"/></svg>`,
  },
  {
    name: 'Palm',
    x: 58,
    y: 66,
    color: rgb(0.24, 0.5, 0.42),
    svg: `<svg width="150" height="230" viewBox="0 0 150 230"><path d="M70 60c14 50 14 110-4 170h22c12-60 8-120-6-172z" fill="#6b4a3c"/><path d="M76 60C50 20 20 30 0 62c26-12 48-10 76-2zM76 60c26-40 56-30 74 6-26-14-48-14-74-6zM76 60C70 20 40 0 10 8c30 10 48 24 66 52zM76 60c6-40 36-58 66-48-30 8-48 22-66 48zM76 60c-30-2-52 18-56 54 16-26 32-42 56-54zM76 60c30 0 50 22 52 58-14-28-28-46-52-58z" fill="currentColor"/></svg>`,
  },
  {
    name: 'Boat',
    x: 470,
    y: 212,
    color: rgb(0.91, 0.52, 0.44),
    svg: `<svg width="100" height="90" viewBox="0 0 130 116"><path d="M62 0h5v82h-5z" fill="#5a4038"/><path d="M60 6v68H12z" fill="#fffaf0"/><path d="M70 16v58h40z" fill="#eaddcd"/><path d="M0 82h130c-6 22-18 34-34 34H34C18 116 6 104 0 82z" fill="currentColor"/></svg>`,
  },
]

export const markup = `
<div class="postcard">
  <div class="sea"></div>
  <div class="shapes"></div>
  <div class="vignette"></div>
  <div class="headline"></div>
</div>
<div class="key pg-card">
  <h2>Access key</h2>
  <p>Studio asks for the site’s key the first time you save or open versions. This demo’s key:<code></code></p>
  <div class="buttons">
    <button class="pg-btn use" data-primary>Sign in with it</button>
    <button class="pg-btn copy">Copy key</button>
  </div>
</div>
`

export const css = `
.postcard {
  position: absolute;
  left: 0;
  top: 0;
  width: 640px;
  height: 380px;
  box-sizing: border-box;
  overflow: hidden;
  border: 10px solid #fffaf0;
  border-radius: 6px;
  background: linear-gradient(var(--sky-top), var(--sky-horizon) 68%);
}
.sea {
  position: absolute;
  inset: 68% 0 0;
  background: linear-gradient(#2f6d92, #173a5c);
}
.shape, .headline {
  position: absolute;
  left: 0;
  top: 0;
}
.shape svg { display: block; }
.headline {
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.03em;
  white-space: nowrap;
  text-shadow: 0 2px 14px rgba(12, 30, 52, 0.45);
}
.vignette {
  position: absolute;
  inset: 0;
  opacity: var(--vignette);
  background: radial-gradient(transparent 45%, #000);
  pointer-events: none;
}
.key {
  position: absolute;
  right: 0;
  top: 0;
  width: 276px;
  box-sizing: border-box;
  padding: 18px;
}
.key h2 { margin: 0 0 4px; font: 600 14px/20px var(--pg-font); }
.key p { margin: 0; color: var(--pg-text-2); }
.pg-shell .key code {
  display: block;
  margin: 12px 0 14px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--pg-field);
  overflow-wrap: anywhere;
}
.key .buttons { display: flex; gap: 6px; }
`
