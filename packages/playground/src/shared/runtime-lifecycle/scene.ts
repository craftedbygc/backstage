const rgb = (r: number, g: number, b: number) => ({r, g, b, a: 1})

/** The set pieces. Each is drawn in `currentColor`, which its object sets. */
export const props: Record<
  string,
  {x: number; y: number; color: ReturnType<typeof rgb>; svg: string}
> = {
  Moon: {
    x: 300,
    y: 28,
    color: rgb(0.96, 0.83, 0.42),
    svg: `<svg width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r="40" fill="currentColor"/><g fill="#000" opacity=".12"><circle cx="30" cy="30" r="8"/><circle cx="54" cy="50" r="11"/><circle cx="32" cy="58" r="5"/></g></svg>`,
  },
  Pine: {
    x: 80,
    y: 82,
    color: rgb(0.36, 0.62, 0.5),
    svg: `<svg width="110" height="190" viewBox="0 0 110 190"><path d="M48 150h14v40H48z" fill="#5a4038"/><path d="M55 0l32 58H70l28 48H78l32 52H0l32-52H12l28-48H23z" fill="currentColor"/><path d="M55 0v158h55l-32-52h20L70 58h17z" fill="#000" opacity=".16"/></svg>`,
  },
  Oak: {
    x: 216,
    y: 118,
    color: rgb(0.91, 0.52, 0.44),
    svg: `<svg width="130" height="154" viewBox="0 0 130 154"><path d="M58 80h14v74H58z" fill="#5a4038"/><circle cx="65" cy="42" r="42" fill="currentColor"/><circle cx="34" cy="68" r="32" fill="currentColor"/><circle cx="96" cy="68" r="32" fill="currentColor"/><path d="M65 0a42 42 0 0137 36 32 32 0 01-6 64H72V80h-7z" fill="#000" opacity=".14"/></svg>`,
  },
  Sun: {
    x: 62,
    y: 40,
    color: rgb(0.96, 0.66, 0.42),
    svg: `<svg width="96" height="96" viewBox="0 0 96 96"><circle cx="48" cy="48" r="46" fill="currentColor"/></svg>`,
  },
  Lighthouse: {
    x: 336,
    y: 54,
    color: rgb(0.92, 0.87, 0.8),
    svg: `<svg width="76" height="196" viewBox="0 0 76 196"><path d="M24 44h28l12 152H12z" fill="currentColor"/><path d="M22 74h32l3 34H19zM17 142h42l3 34H14z" fill="#d9614e"/><path d="M18 40h40v8H18zM26 16h24v24H26z" fill="#2c2f3c"/><path d="M30 20h16v18H30z" fill="#f5d36b"/><path d="M22 16L38 0l16 16z" fill="#d9614e"/></svg>`,
  },
  Boat: {
    x: 160,
    y: 146,
    color: rgb(0.91, 0.52, 0.44),
    svg: `<svg width="130" height="116" viewBox="0 0 130 116"><path d="M62 0h5v82h-5z" fill="#5a4038"/><path d="M60 6v68H12z" fill="#fffaf0"/><path d="M70 16v58h40z" fill="#eaddcd"/><path d="M0 82h130c-6 22-18 34-34 34H34C18 116 6 104 0 82z" fill="currentColor"/></svg>`,
  },
}

export const css = `
.act {
  position: absolute;
  top: 0;
  width: 460px;
  height: 380px;
}
.set {
  position: absolute;
  inset: 0 0 44px;
  overflow: hidden;
  border-radius: 14px;
  background: #101012;
}
.act[data-loaded][data-act='Forest'] .set {
  background: linear-gradient(#182440, #34507a 78%, #22392f 78%);
}
.act[data-loaded][data-act='Harbour'] .set {
  background: linear-gradient(#4b6f9c, #f0c39a 71%, #2b5f86 71%, #1d4568);
}
.act:not([data-loaded]) .set {
  box-shadow: inset 0 0 0 1px var(--pg-line);
}
.struck {
  position: absolute;
  inset: 150px 0 auto;
  margin: 0;
  text-align: center;
  color: var(--pg-text-3);
}
.act[data-loaded] .struck { display: none; }
.prop {
  position: absolute;
  left: 0;
  top: 0;
  cursor: pointer;
  transform-origin: 0 0;
}
.prop svg { display: block; }
.act footer {
  position: absolute;
  inset: auto 0 0;
  display: flex;
  gap: 6px;
}
.act footer .pg-btn:last-child { margin-left: auto; }
.act footer .pg-btn[aria-pressed='false'] { color: var(--pg-text-3); }
`
