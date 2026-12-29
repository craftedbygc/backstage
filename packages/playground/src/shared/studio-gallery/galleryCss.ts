/** The gallery's own layout. Scoped to the shadow root; it uses Studio's tokens. */
export const galleryCss = `
.gallery-root {
  display: flex;
  gap: 8px;
  height: 100vh;
  padding: 8px;
  box-sizing: border-box;
  background: var(--studio-bg);
  color: var(--studio-text);
  font-family: var(--studio-font);
  font-size: var(--studio-fs);
  line-height: var(--studio-lh);
}
.gallery-root *, .gallery-root *::before, .gallery-root *::after {
  box-sizing: border-box;
}
.g-panel {
  flex: none;
  width: 300px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.g-specimens {
  flex: 1;
  min-width: 0;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.g-card {
  background: var(--studio-panel);
  border-radius: var(--studio-pane-r);
  box-shadow: var(--studio-edge);
  padding: 14px;
  flex: none;
}
.g-card h1 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
}
.g-card h2 {
  margin: 0 0 2px;
  font-size: 13px;
  font-weight: 600;
}
.g-card h3 {
  margin: 0 0 10px;
  font-size: var(--studio-fs-sm);
  font-weight: 500;
  color: var(--studio-text-2);
  text-transform: uppercase;
  letter-spacing: .06em;
}
.g-note {
  margin: 0 0 12px;
  color: var(--studio-text-3);
  font-size: var(--studio-fs-sm);
}
.g-problem { margin: 8px 0 0; color: var(--studio-danger); }
.g-internal { margin: 8px 14px 0; }
.g-section h2 + .g-gridwrap, .g-section h2 + .g-stage { margin-top: 12px; }
.g-gridwrap { overflow-x: auto; padding-bottom: 4px; }
.g-grid {
  display: grid;
  column-gap: 14px;
  row-gap: 10px;
  align-items: center;
}
.g-head, .g-rowlabel, .g-caption {
  color: var(--studio-text-3);
  font-size: var(--studio-fs-sm);
}
.g-head { text-transform: capitalize; }
.g-cell { min-width: 0; display: flex; align-items: center; }
.g-cell > * { max-width: 100%; }
.g-empty { color: var(--studio-text-4); }
.g-stack { display: flex; flex-direction: column; gap: 6px; width: 100%; min-width: 150px; }
.g-stage {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 48px;
  align-items: flex-start;
}
.g-tipcell {
  width: 240px;
  min-height: 130px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.g-menustage { min-height: 470px; }
.g-live {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--studio-line-soft);
}
.g-live .g-caption { width: 100%; }
.g-rclick {
  border: 1px dashed var(--studio-line-strong);
  border-radius: var(--studio-radius);
  padding: 18px 28px;
  color: var(--studio-text-3);
}
.g-popstatic { width: 318px; }
.g-kbds { display: flex; gap: 12px; align-items: center; }

.g-ctl { display: grid; gap: 4px; margin-bottom: 10px; }
.g-ctl:last-child { margin-bottom: 0; }
.g-colour { display: flex; gap: 8px; align-items: center; }
.g-colour input[type='color'] {
  flex: none;
  width: var(--studio-ctl);
  height: var(--studio-ctl);
  padding: 0;
  border: 1px solid var(--studio-field-line);
  border-radius: var(--studio-radius);
  background: var(--studio-field);
  cursor: pointer;
}
.g-colour input[type='color']::-webkit-color-swatch-wrapper { padding: 3px; }
.g-colour input[type='color']::-webkit-color-swatch {
  border: 0;
  border-radius: var(--studio-r-xs);
}
.g-ctl input[type='range'] {
  width: 100%;
  margin: 0;
  accent-color: var(--studio-accent);
}
.g-ctl select {
  height: var(--studio-ctl);
  padding: 0 8px;
  color: var(--studio-text);
  background: var(--studio-field);
  border: 1px solid var(--studio-field-line);
  border-radius: var(--studio-radius);
  font: inherit;
}
.g-actions { display: flex; gap: 8px; }
.g-pre {
  margin: 0 0 10px;
  padding: 8px;
  max-height: 260px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  user-select: text;
  color: var(--studio-text-2);
  background: var(--studio-field);
  border-radius: var(--studio-radius);
  font-family: var(--studio-mono);
  font-size: var(--studio-fs-mono);
}

/* A stand-in for the Details row's chip (tray.css .chip), for prop controls */
.g-props { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px 24px; }
.g-prop { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.g-chip {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: var(--studio-row);
  padding: 0 10px;
  overflow: hidden;
  border-radius: var(--studio-radius);
  background: var(--studio-chip);
  box-shadow: var(--studio-chip-ring);
  transition: background-color var(--studio-t-fast) var(--studio-ease), box-shadow var(--studio-t-fast) var(--studio-ease);
}
.g-chip:hover { background: var(--studio-chip-hover); box-shadow: var(--studio-chip-ring-hover); }
.g-chip[data-flush] { padding: 0; }
.g-chip[data-drop] {
  background: var(--studio-accent-soft);
  box-shadow: inset 0 0 0 1px var(--studio-accent-line), 0 0 0 3px var(--studio-accent-soft);
}
.g-chip:focus-within:not([data-flush]) {
  background: var(--studio-field);
  box-shadow: inset 0 0 0 1px var(--studio-accent-line);
}
.g-lbl { flex: none; color: var(--studio-text-2); }
.g-popbox { display: inline-block; width: 260px; border-radius: var(--studio-radius); background: var(--studio-pop); box-shadow: inset 0 0 0 1px var(--studio-pop-line), var(--studio-pop-shadow); }
/* PointerEventsHandler gives drag controls their context; keep it in the flow here */
.g-section #pointer-root, .g-section #pointer-root > div { position: static; pointer-events: auto; }
`
