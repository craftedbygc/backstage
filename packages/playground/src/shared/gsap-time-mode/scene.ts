const tracks: Array<[title: string, artist: string, length: string]> = [
  ['House Lights', 'The Understudies', '3:12'],
  ['Trapdoor', 'Fly Tower', '4:05'],
  ['Cue 47', 'Prompt Side', '2:48'],
  ['Green Room', 'Matinee Idols', '3:39'],
  ['Curtain Call', 'The Understudies', '5:01'],
]

export const markup = `
<div class="player pg-card">
  <div class="cover"><svg viewBox="0 0 200 200"><rect width="200" height="200" fill="#22345a"/><circle cx="100" cy="92" r="56" fill="#f5d36b"/><path d="M0 128c40-22 66-18 104-2s66 10 96-10v84H0z" fill="#e8846f"/><path d="M0 158c44-16 82 6 116 4s56-16 84-12v50H0z" fill="#111d38"/></svg></div>
  <div class="track">
    <b>House Lights</b>
    <span>The Understudies</span>
    <div class="bars">${'<i></i>'.repeat(30)}</div>
    <div class="controls">
      <svg width="22" height="22" viewBox="0 0 22 22"><path d="M18 4v14L8 11zM4 4h2.5v14H4z" fill="currentColor"/></svg>
      <div class="play"><svg width="22" height="22" viewBox="0 0 22 22"><path d="M7 4l11 7-11 7z" fill="currentColor"/></svg></div>
      <svg width="22" height="22" viewBox="0 0 22 22"><path d="M4 4v14l10-7zM15.5 4H18v14h-2.5z" fill="currentColor"/></svg>
    </div>
  </div>
</div>
<div class="queue pg-card">
  <h2>Up next</h2>
  ${tracks
    .map(
      ([title, artist, length]) =>
        `<div class="row"><div><b>${title}</b><span>${artist}</span></div><time>${length}</time></div>`,
    )
    .join('')}
</div>
`

export const css = `
.player {
  position: absolute;
  left: 0;
  top: 30px;
  width: 590px;
  height: 320px;
  box-sizing: border-box;
  padding: 40px;
  display: flex;
  align-items: center;
  gap: 40px;
  border-radius: 20px;
  z-index: 1;
}
.cover {
  flex: none;
  width: 220px;
  height: 220px;
  overflow: hidden;
  border-radius: 22px;
  box-shadow: 0 0 80px rgba(232, 132, 111, calc(var(--glow) * 0.8));
}
.cover svg { display: block; }
.track {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.track > b { font: 700 25px/30px var(--pg-font); letter-spacing: -0.02em; }
.track > span { color: var(--pg-text-2); font-size: 14px; }
.bars {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  height: 64px;
  margin: 18px 0 20px;
}
.bars i {
  width: 5px;
  height: 100%;
  border-radius: 3px;
  background: var(--pg-coral);
  transform: scaleY(0.12);
  transform-origin: 50% 100%;
}
.controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 26px;
  color: var(--pg-text-2);
}
.play {
  display: grid;
  place-items: center;
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: var(--pg-accent);
  color: var(--pg-accent-ink);
}
.queue {
  position: absolute;
  right: 0;
  top: 30px;
  width: 330px;
  height: 320px;
  box-sizing: border-box;
  padding: 20px 22px;
  border-radius: 20px;
}
.queue h2 { margin: 0 0 8px; font: 600 14px/20px var(--pg-font); }
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 0;
}
.row b, .row span { display: block; font-size: 13px; line-height: 17px; }
.row b { font-weight: 550; }
.row span, .row time { color: var(--pg-text-3); font-size: 12px; }
.row time { font-variant-numeric: tabular-nums; }
`
