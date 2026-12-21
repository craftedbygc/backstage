export const markup = `
<div class="ticket">
  <div class="art"><svg viewBox="0 0 160 200" preserveAspectRatio="xMidYMid slice"><circle cx="84" cy="78" r="44" fill="#f3cf63"/><path d="M0 128c40-26 70-20 104 0s40 14 56 6v66H0z" fill="#26346b"/><path d="M0 156c50-20 90-12 160 6v38H0z" fill="#111d3c"/></svg></div>
  <div class="body">
    <span class="kicker">Admit one</span>
    <h2 class="title"></h2>
    <p>Row C, seat 14 · Doors 19:30</p>
  </div>
  <div class="stub"><span>C14</span></div>
</div>
<pre class="json pg-card" tabindex="0"></pre>
`

export const css = `
.ticket {
  position: absolute; left: 0; top: 0; display: flex; box-sizing: border-box; width: 560px; height: 220px;
  overflow: hidden; color: #1b1512; transform-origin: 0 0;
  box-shadow: 0 24px 50px rgba(0, 0, 0, 0.45);
}
.art { flex: none; width: 160px; }
.art svg { display: block; width: 100%; height: 100%; }
.ticket .body { flex: 1; display: flex; flex-direction: column; min-width: 0; padding: 22px 24px; }
.kicker { font: 500 12px/16px var(--pg-font); opacity: 0.7; }
.title { margin: 8px 0 auto; font: 600 38px/1.02 var(--pg-font); letter-spacing: -0.035em; overflow-wrap: anywhere; }
.ticket p { margin: 0; font: 500 13px/18px var(--pg-font); }
.stub { flex: none; width: 74px; border-left: 2px dashed rgba(27, 21, 18, 0.4); display: grid; place-items: center; }
.stub span { rotate: -90deg; font: 600 28px/1 var(--pg-mono); }
.ticket[data-variant='compact'] { flex-direction: column; width: 250px; height: 350px; }
.ticket[data-variant='compact'] .art { width: 100%; height: 130px; }
.ticket[data-variant='compact'] .title { font-size: 30px; }
.ticket[data-variant='compact'] .stub { display: none; }
.json {
  position: absolute; left: 600px; top: 80px; width: 340px; height: 440px; margin: 0; padding: 14px 16px;
  box-sizing: border-box; overflow: auto; color: var(--pg-text-2);
  font: 400 11.5px/17px var(--pg-mono); pointer-events: auto;
}
`
