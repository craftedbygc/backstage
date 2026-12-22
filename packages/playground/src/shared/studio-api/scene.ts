const svg = (body: string) =>
  `<svg width="92" height="92" viewBox="0 0 92 92">${body}</svg>`

/** Things on the shelf, each drawn in `currentColor`. */
export const shapes: Record<string, string> = {
  Crown: svg(
    `<path d="M8 24l20 22L46 14l18 32 20-22-7 54H15z" fill="currentColor"/><path d="M14 68h64l-1 10H15z" fill="#000" opacity=".2"/><circle cx="46" cy="56" r="5" fill="#fff" opacity=".7"/>`,
  ),
  Vase: svg(
    `<path d="M32 6h28v8c0 14 18 20 18 42 0 18-12 30-22 30H36C26 86 14 74 14 56c0-22 18-28 18-42z" fill="currentColor"/><path d="M15 50h62c1 6 1 10 0 14H15c-1-4-1-8 0-14z" fill="#000" opacity=".18"/>`,
  ),
  Drum: svg(
    `<path d="M8 28v40c0 8 17 16 38 16s38-8 38-16V28z" fill="currentColor"/><ellipse cx="46" cy="28" rx="38" ry="15" fill="#fffaf0"/><path d="M8 32l19 46 19-36 19 36 19-46" fill="none" stroke="#000" stroke-width="3" opacity=".25"/>`,
  ),
  Clock: svg(
    `<circle cx="46" cy="46" r="38" fill="currentColor"/><circle cx="46" cy="46" r="28" fill="#fffaf0"/><path d="M46 28v18l13 8" fill="none" stroke="#1c1712" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  ),
  Mug: svg(
    `<path d="M62 32h10a16 16 0 010 34H60v-9h11a7 7 0 000-16h-9z" fill="currentColor"/><path d="M14 20h50v46c0 10-8 18-18 18H32c-10 0-18-8-18-18z" fill="currentColor"/><path d="M14 20h50v12H14z" fill="#fff" opacity=".28"/>`,
  ),
  Lantern: svg(
    `<path d="M34 16a12 12 0 0124 0" fill="none" stroke="currentColor" stroke-width="5"/><path d="M22 18h48l-6 12H28zM20 76h52v10H20z" fill="currentColor"/><path d="M26 30h40v46H26z" fill="#f5d36b" opacity=".9"/><path d="M42 30h8v46h-8z" fill="currentColor"/>`,
  ),
  Boot: svg(
    `<path d="M24 8h30v42c14 4 28 8 28 22v6H24z" fill="currentColor"/><path d="M22 76h62v9H22z" fill="#000" opacity=".35"/><path d="M24 8h30v11H24z" fill="#fff" opacity=".25"/>`,
  ),
  Globe: svg(
    `<circle cx="46" cy="38" r="30" fill="currentColor"/><path d="M30 20c12-6 22 2 16 10s-16 2-22 12c-2-10 0-18 6-22zM52 44c8-6 18-2 20 2-4 10-10 16-18 20-4-6-8-16-2-22z" fill="#000" opacity=".2"/><path d="M42 68h8v10h16v8H26v-8h16z" fill="#8a6a55"/>`,
  ),
}

export const shuffleIcon =
  '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5h2.2c1 0 1.9.5 2.4 1.3l2.8 4.4c.5.8 1.4 1.3 2.4 1.3H14M2 11.5h2.2c1 0 1.9-.5 2.4-1.3M9.4 5.8c.5-.8 1.4-1.3 2.4-1.3H14M12 2.5l2 2-2 2M12 9.5l2 2-2 2"/></svg>'

export const css = `
.shelf {
  position: absolute;
  left: 0;
  top: 0;
  width: 580px;
  height: 380px;
  box-sizing: border-box;
  padding: 0 28px;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  grid-template-rows: 1fr 1fr;
  overflow: hidden;
  border-radius: 16px;
  background:
    linear-gradient(transparent 172px, #4a3327 172px 184px, rgba(0, 0, 0, 0.35) 184px, transparent 204px 358px, #4a3327 358px 370px, transparent 370px),
    linear-gradient(#2a2436, #221d2d);
}
.item {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 0 0 18px;
  border: 0;
  background: none;
  cursor: pointer;
}
.item:nth-child(n + 5) { padding-bottom: 22px; }
.item svg { transform-origin: 50% 90%; transition: transform 260ms cubic-bezier(0.34, 1.45, 0.64, 1); overflow: visible; }
.item:focus-visible { outline: none; }
.item:is([data-selected], :focus-visible) svg { filter: drop-shadow(0 0 0 #fff) drop-shadow(0 0 7px rgba(234, 221, 205, 0.75)); }
.calls {
  position: absolute;
  right: 0;
  top: 0;
  width: 344px;
  height: 380px;
  box-sizing: border-box;
  padding: 8px;
  display: flex;
  flex-direction: column;
}
.call {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 1px;
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--pg-text);
  font: 500 13px/18px var(--pg-font);
  text-align: left;
  cursor: pointer;
}
.call:hover { background: var(--pg-hover); }
.call:active { background: rgba(255, 255, 255, 0.1); }
.pg-shell .call code { padding: 0; background: none; color: var(--pg-text-3); }
`
