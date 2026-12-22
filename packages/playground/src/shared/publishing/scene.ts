export const markup = `
<div class="envelope">
  <svg class="flap" viewBox="0 0 560 380" preserveAspectRatio="none"><path d="M0 0l280 190L560 0" /><path d="M0 380l212-236M560 380L348 144" /></svg>
  <div class="address"><b>Studio Dept.</b><span>Backstage Theatre</span><span>Third door on the left</span></div>
  <div class="stamp"><svg viewBox="0 0 96 112" width="96" height="112">
    <rect class="paper" width="96" height="112" rx="2" />
    <rect class="art" x="9" y="9" width="78" height="94" />
    <circle cx="48" cy="48" r="21" fill="#f5d36b" />
    <path d="M9 74c20-14 34-10 48-3s20 5 30-2v34H9z" fill="#2c4270" />
    <text x="16" y="97" fill="#fffaf0" font-size="13" font-weight="700">1st</text>
  </svg></div>
</div>
<div class="file pg-card">
  <header><span>state.json</span><span class="pg-label">what Publish writes</span></header>
  <pre></pre>
</div>
`

export const css = `
.envelope {
  position: absolute;
  left: 0;
  top: 0;
  width: 560px;
  height: 380px;
  overflow: hidden;
  border-radius: 12px;
  background: linear-gradient(#efe4d6, #dfd0bd);
  color: #3b3027;
}
.flap {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  fill: rgba(90, 66, 44, 0.05);
  stroke: rgba(90, 66, 44, 0.2);
  stroke-width: 1.5;
}
.flap path + path { fill: none; }
.address {
  position: absolute;
  left: 210px;
  top: 212px;
  display: flex;
  flex-direction: column;
  font: 500 17px/28px var(--pg-font);
}
.stamp {
  position: absolute;
  left: 0;
  top: 0;
  filter: drop-shadow(0 3px 5px rgba(59, 48, 39, 0.35));
}
.stamp svg {
  display: block;
  -webkit-mask: radial-gradient(circle at 6px 6px, transparent 3px, #000 3.5px) -6px -6px / 12px 12px, linear-gradient(#000 0 0) 5px 5px / calc(100% - 10px) calc(100% - 10px) no-repeat;
  mask: radial-gradient(circle at 6px 6px, transparent 3px, #000 3.5px) -6px -6px / 12px 12px, linear-gradient(#000 0 0) 5px 5px / calc(100% - 10px) calc(100% - 10px) no-repeat;
}
.stamp .paper { fill: #fffaf0; }
.stamp .art { fill: var(--color); }
.file {
  position: absolute;
  right: 0;
  top: 0;
  width: 360px;
  height: 380px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.file header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 11px 16px;
  border-bottom: 1px solid var(--pg-line);
  font-weight: 600;
}
.file pre {
  flex: 1;
  overflow: auto;
  margin: 0;
  padding: 14px 16px;
  color: var(--pg-text-2);
  font: 400 12.5px/19px var(--pg-mono);
}
`
