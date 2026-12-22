export const markup = `
<div class="site">
  <nav>
    <span class="logo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1a11 11 0 1 0 11 11A8.4 8.4 0 0 1 12 1Z"/></svg>Nightshift</span>
    <span class="links"><span>Engines</span><span>Pricing</span><span>Docs</span></span>
    <span class="login">Sign in</span>
  </nav>
  <div class="copy">
    <h2><span class="line"><span></span></span><span class="line"><span></span></span></h2>
    <div class="row">
      <p></p>
      <span class="cta">Start a render</span>
    </div>
  </div>
</div>
`

/** Sizes are in container units, so the page fits whatever Studio leaves free. */
export const css = `
.pg-shell { background: #050507; }
.site {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: clamp(14px, 3.4cqh, 34px) clamp(18px, 3cqw, 56px) clamp(16px, 4.4cqh, 48px);
  box-sizing: border-box;
  color: #f4f2ee;
}
.site nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font: 500 clamp(12px, 1.25cqw, 15px)/1 var(--pg-font);
  opacity: var(--nav, 1);
}
.site .logo { display: flex; align-items: center; gap: 0.5em; font-weight: 600; letter-spacing: -0.01em; }
.site .logo svg { width: 1.25em; height: 1.25em; fill: currentColor; }
.site .links { display: flex; gap: 2.2em; color: rgba(244, 242, 238, 0.72); }
.site .login { color: rgba(244, 242, 238, 0.72); }
.site h2 {
  margin: 0;
  font-weight: 500;
  font-size: min(calc(var(--size) * 1cqw), 24cqh);
  line-height: 0.94;
  letter-spacing: calc(var(--tracking) * 1em);
}
/* Each line slides up from behind its own edge. */
.site .line { display: block; overflow: hidden; padding: 0.06em 0.08em 0.14em; margin: -0.06em -0.08em -0.14em; }
.site .line span { display: block; white-space: nowrap; will-change: transform; }
.site .row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 32px;
  margin-top: clamp(18px, 6cqh, 40px);
  opacity: var(--row, 1);
  transform: translateY(calc((1 - var(--row, 1)) * 16px));
}
.site p {
  max-width: 40ch;
  margin: 0;
  color: rgba(244, 242, 238, 0.86);
  text-shadow: 0 0 14px rgba(0, 0, 0, 0.75), 0 0 3px rgba(0, 0, 0, 0.5);
  font: 400 clamp(12px, 1.5cqw, 19px)/1.4 var(--pg-font);
  letter-spacing: -0.01em;
  text-wrap: pretty;
}
.site .cta {
  flex: none;
  padding: 0.85em 1.35em;
  border-radius: 99px;
  background: #f4f2ee;
  color: #0b0a0d;
  font: 500 clamp(12px, 1.3cqw, 16px)/1 var(--pg-font);
}
`
