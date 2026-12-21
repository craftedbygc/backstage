export const css = `
.foyer {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 16px;
  perspective: 900px;
}
.foyer::before {
  content: '';
  position: absolute;
  inset: auto 0 0;
  height: 26px;
  background: rgba(0, 0, 0, 0.32);
  box-shadow: 0 -1px 0 rgba(255, 255, 255, 0.08);
  pointer-events: none;
}
.foyer-light {
  position: absolute;
  inset: 0;
  opacity: var(--lamp);
  background: radial-gradient(ellipse 62% 105% at 50% -8%, rgba(255, 236, 200, 0.55), rgba(255, 236, 200, 0) 75%);
}
.poster {
  position: absolute;
  left: 0;
  top: 0;
  box-sizing: border-box;
  width: 234px;
  height: 326px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  border-radius: 4px;
  box-shadow: 0 1px 0 rgba(255, 255, 255, 0.25) inset, 0 18px 36px rgba(0, 0, 0, 0.45);
  user-select: none;
}
.poster[data-selected] {
  outline: 2px solid var(--pg-accent);
  outline-offset: 5px;
}
.poster img {
  width: 100%;
  flex: 1;
  min-height: 0;
  object-fit: contain;
}
.poster-title {
  overflow: hidden;
  margin: 8px 0 10px;
  font-weight: 800;
  line-height: 1.02;
  overflow-wrap: break-word; hyphens: auto;
  max-height: 3.06em;
}
.poster-ticket {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding-top: 9px;
  border-top: 1.5px solid currentColor;
  font: 600 12px/16px var(--pg-font);
}
.poster-ticket span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.poster[data-theme='dark']::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(rgba(0, 0, 0, 0.1), rgba(0, 0, 0, 0.55));
}
.poster > * { position: relative; }
.poster[data-layout='framed'] {
  border: 9px solid rgba(255, 255, 255, 0.92);
  padding: 14px 12px;
}
.poster[data-layout='split'] img {
  order: 2;
  margin: 0 -16px -16px;
  width: calc(100% + 32px);
  object-fit: cover;
}
.poster[data-layout='split'] .poster-ticket { margin-bottom: 14px; }
.poster-stamp {
  position: absolute;
  right: 10px;
  top: 14px;
  padding: 3px 9px;
  border: 2px solid var(--pg-coral);
  border-radius: 5px;
  color: var(--pg-coral);
  background: rgba(9, 9, 10, 0.55);
  font: 700 12px/16px var(--pg-font);
  transform: rotate(8deg);
}
`
