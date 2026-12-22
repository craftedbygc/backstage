export const ADMIN_CSS = `
:root {
  color-scheme: dark;
  --bg: #1a1b1e;
  --panel: #232428;
  --raised: #2b2c31;
  --border: #ffffff14;
  --border-strong: #ffffff26;
  --text: #e6e6e6;
  --muted: #9a9ca3;
  --accent: #4c8dff;
  --accent-hover: #6aa0ff;
  --danger: #e5534b;
  --success: #3fb950;
  --warn: #d29922;
  --radius: 6px;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
}
* { box-sizing: border-box; }
html, body { margin: 0; min-height: 100%; }
body {
  background: var(--bg);
  color: var(--text);
  font: 13px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
h1, h2, p, ul { margin: 0; }
h1 { font-size: 18px; font-weight: 600; }
h2 { font-size: 14px; font-weight: 600; }
a { color: inherit; text-decoration: none; }
code, pre, .mono { font-family: var(--mono); font-size: 12px; }
.muted { color: var(--muted); }
.pad { padding: 8px 12px; }
.spacer { flex: 1; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.topbar {
  display: flex; align-items: center; gap: 12px;
  height: 44px; padding: 0 16px;
  background: var(--panel); border-bottom: 1px solid var(--border);
}
.topbar .server { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.layout { display: grid; grid-template-columns: 240px 1fr; min-height: calc(100vh - 44px); }
.sidebar {
  padding: 12px; border-right: 1px solid var(--border);
  display: flex; flex-direction: column; gap: 8px; min-width: 0;
}
.side-title { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
.new-site { align-self: flex-start; }
.site-list { list-style: none; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.site-item {
  display: flex; flex-direction: column; padding: 6px 8px;
  border-radius: var(--radius); border: 1px solid transparent; min-width: 0;
}
.site-item:hover { background: var(--panel); }
.site-item.selected { background: var(--raised); border-color: var(--border-strong); }
.site-name, .site-id { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.site-id { font-size: 11px; }
.main { padding: 16px; display: flex; flex-direction: column; gap: 12px; min-width: 0; max-width: 960px; }
.site-view { display: flex; flex-direction: column; gap: 12px; }

.center { min-height: 100vh; display: grid; place-items: center; padding: 16px; }
.signin { width: 100%; max-width: 400px; display: flex; flex-direction: column; gap: 12px; }

.card {
  background: var(--panel); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 14px 16px;
  display: flex; flex-direction: column; gap: 10px; min-width: 0;
}
.card.empty { color: var(--muted); }
details.card { gap: 10px; }
details.card > summary { cursor: pointer; font-weight: 600; font-size: 14px; }
.form { max-width: 520px; }
.field { display: flex; flex-direction: column; gap: 4px; }
.field .label { font-weight: 500; }
.hint { color: var(--muted); font-size: 12px; }

input[type=text], input[type=password], textarea {
  width: 100%; background: var(--bg); color: var(--text);
  border: 1px solid var(--border-strong); border-radius: var(--radius);
  padding: 6px 8px; font: inherit;
}
input.mono, textarea.mono { font-family: var(--mono); font-size: 12px; }
textarea { resize: vertical; }
input:focus-visible, textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 0; border-color: var(--accent); }

.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.title-row { gap: 10px; }
.meta { color: var(--muted); }
.site-title { font-size: 16px; }
.title-row input { max-width: 320px; }

.btn {
  font: inherit; color: var(--text); background: var(--raised);
  border: 1px solid var(--border-strong); border-radius: var(--radius);
  padding: 5px 12px; cursor: pointer; line-height: 1.4;
}
.btn:hover:not(:disabled) { background: #34353b; }
.btn:disabled { opacity: .5; cursor: default; }
.btn.small { padding: 2px 9px; font-size: 12px; }
.btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.btn.primary:hover:not(:disabled) { background: var(--accent-hover); }
.btn.danger { background: var(--danger); border-color: var(--danger); color: #fff; }
.btn.danger:hover:not(:disabled) { background: #ec6a63; }
.btn.ghost { background: transparent; border-color: transparent; color: var(--muted); }
.btn.ghost:hover:not(:disabled) { color: var(--text); background: var(--raised); }
.link {
  font: inherit; background: none; border: 0; padding: 0; cursor: pointer;
  color: var(--accent); text-align: left;
}
.link:hover { text-decoration: underline; }

.inline-confirm { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.confirm-text { color: var(--warn); font-size: 12px; }

.error-line { color: var(--danger); min-height: 0; }
.error-line:empty { display: none; }
.note { padding: 6px 10px; border-radius: var(--radius); border: 1px solid var(--border-strong); }
.note.ok { color: var(--success); border-color: var(--success); }

.keybox {
  background: var(--bg); border: 1px solid var(--border-strong);
  border-radius: var(--radius); padding: 4px 8px;
  word-break: break-all; user-select: all;
}
.reveal {
  border: 1px solid var(--accent); background: #4c8dff14;
  border-radius: var(--radius); padding: 10px 12px;
  display: flex; flex-direction: column; gap: 8px;
}
.new-key input { max-width: 260px; }

.snippet { display: flex; flex-direction: column; gap: 4px; }
.snippet-head { gap: 8px; }
pre.code {
  margin: 0; background: var(--bg); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 10px 12px;
  overflow-x: auto; white-space: pre;
}
.origins { list-style: none; padding: 0; display: flex; flex-direction: column; gap: 2px; }

.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 6px 10px 6px 0; border-bottom: 1px solid var(--border); vertical-align: middle; }
th { font-weight: 500; font-size: 12px; color: var(--muted); }
tr:last-child td { border-bottom: 0; }
.struck { text-decoration: line-through; color: var(--muted); }

.badge {
  display: inline-block; margin-right: 6px; padding: 0 7px;
  border-radius: 999px; font-size: 11px; line-height: 18px;
  border: 1px solid var(--border-strong); color: var(--muted);
}
.badge.open { color: var(--accent); border-color: var(--accent); }
.badge.merged { color: var(--success); border-color: var(--success); }
.badge.deleted { color: var(--danger); border-color: var(--danger); margin-left: 6px; }

.toasts {
  position: fixed; right: 16px; bottom: 16px; z-index: 10;
  display: flex; flex-direction: column; gap: 6px; align-items: flex-end;
}
.switch { display: flex; align-items: flex-start; gap: 8px; cursor: pointer; }
.switch input { margin-top: 3px; }
.toast {
  background: var(--raised); border: 1px solid var(--border-strong);
  border-radius: var(--radius); padding: 6px 12px; max-width: 360px;
  box-shadow: 0 4px 16px #0006;
}
.toast.error { border-color: var(--danger); color: #ffb3ae; }

@media (max-width: 760px) {
  .layout { grid-template-columns: 1fr; min-height: 0; }
  .sidebar { border-right: 0; border-bottom: 1px solid var(--border); }
  .main { padding: 12px; }
  .topbar .server { display: none; }
}
`
