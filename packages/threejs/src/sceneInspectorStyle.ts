// Styles of the scene inspector pane. Plain CSS in a string (the pane is plain
// DOM, no CSS modules): `bs3-` classes on Studio's `--studio-*` tokens. The
// tree rules mirror `OutlinePanel.module.css` (`.row .tw .ic .label .end .dim`).

export const STYLE = `
.bs3-root{position:absolute;inset:0;display:flex;flex-direction:column;min-height:0;font-family:var(--studio-font);font-size:var(--studio-fs);line-height:var(--studio-lh);color:var(--studio-text);-webkit-font-smoothing:antialiased;user-select:none}
.bs3-root *{box-sizing:border-box}
.bs3-root [hidden]{display:none!important}
.bs3-root button{font:inherit}
.bs3-views{flex:none;display:flex;margin:8px 8px 0}
.bs3-seg{flex:1;display:flex;padding:2px;gap:2px;border-radius:var(--studio-r-sm);background:var(--studio-seg-bg);box-shadow:inset 0 0 0 1px var(--studio-line-soft)}
.bs3-seg button{flex:1;height:24px;margin:0;padding:0 8px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:calc(var(--studio-r-sm) - 2px);background:none;color:var(--studio-text-3);cursor:pointer;white-space:nowrap;transition:background-color var(--studio-t-fast) var(--studio-ease),color var(--studio-t-fast) var(--studio-ease)}
.bs3-seg button:hover{color:var(--studio-text)}
.bs3-seg button:active{background:var(--studio-hover);color:var(--studio-text)}
.bs3-seg button:focus-visible{outline:1.5px solid var(--studio-accent-ring);outline-offset:1px}
.bs3-seg button.bs3-seg-on,.bs3-seg button[aria-pressed=true]{background:var(--studio-seg-on);color:var(--studio-text);box-shadow:var(--studio-chip-ring)}
.bs3-errbar{flex:none;margin:8px 8px 0;display:flex;align-items:center;gap:8px;height:var(--studio-ctl,28px);padding:0 10px;border:0;border-radius:var(--studio-r-sm);background:var(--studio-danger-soft);color:var(--studio-danger);text-align:left;cursor:pointer}
.bs3-errbar:focus-visible{outline:1.5px solid var(--studio-accent-ring);outline-offset:1px}
.bs3-errlist{flex:none;max-height:40%;overflow:auto;margin:4px 8px 0;padding:6px 4px;border-radius:var(--studio-r-sm);background:var(--studio-danger-soft);scrollbar-width:thin}
.bs3-errlist button{display:block;width:100%;padding:3px 6px;border:0;border-radius:var(--studio-r-sm);background:transparent;color:var(--studio-text);text-align:left;cursor:pointer}
.bs3-errlist button:hover{background:var(--studio-hover)}
.bs3-errlist small{display:block;color:var(--studio-text-3);font-size:var(--studio-fs-sm)}
.bs3-search{flex:none;margin:8px 8px 6px;height:var(--studio-ctl,28px);display:flex;align-items:center;padding:0 8px;border-radius:var(--studio-r-sm);background:var(--studio-field);box-shadow:inset 0 0 0 1px var(--studio-field-line);transition:box-shadow var(--studio-t-fast) var(--studio-ease)}
.bs3-search:hover{box-shadow:inset 0 0 0 1px var(--studio-field-line-hover)}
.bs3-search:focus-within{box-shadow:inset 0 0 0 1px var(--studio-accent-line),0 0 0 3px var(--studio-accent-soft)}
.bs3-search input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--studio-text);font:inherit;user-select:text}
.bs3-search input::placeholder{color:var(--studio-text-3)}
.bs3-search input::-webkit-search-cancel-button{display:none}
.bs3-pane{min-height:0;overflow-x:hidden;overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--studio-line-strong) transparent}
.bs3-treewrap{flex:55 1 0}
.bs3-details{flex:45 1 0;border-top:1px solid var(--studio-line-soft);padding-bottom:8px}
.bs3-details:has(>.bs3-empty){flex:none}
.bs3-tree{padding:0 6px 8px;display:flex;flex-direction:column;gap:1px;outline:0}
.bs3-row{position:relative;height:var(--studio-tree-row);flex:none;display:flex;align-items:center;gap:6px;padding-left:calc(4px + var(--depth,0) * 14px);padding-right:8px;border-radius:var(--studio-r-sm);color:var(--studio-text-2);white-space:nowrap;cursor:default;outline:0;transition:background-color var(--studio-t-fast) var(--studio-ease),color var(--studio-t-fast) var(--studio-ease)}
.bs3-row::before{content:'';position:absolute;left:9.5px;top:-1px;bottom:0;width:calc(var(--depth,0) * 14px);background:linear-gradient(to right,var(--studio-line) 1px,transparent 1px) 0 0 / 14px 100% repeat-x;pointer-events:none}
.bs3-row:hover{background:var(--studio-hover);color:var(--studio-text)}
.bs3-row:active{background:var(--studio-press);color:var(--studio-text)}
.bs3-row:focus-visible{box-shadow:inset 0 0 0 1px var(--studio-accent-line)}
.bs3-row.bs3-row[data-selected]{background:var(--studio-accent-soft);color:var(--studio-accent-text)}
.bs3-row[data-hidden]:not([data-selected]){color:var(--studio-text-4)}
.bs3-row[data-hidden] .bs3-name,.bs3-row[data-hidden] .bs3-type{opacity:.55}
.bs3-tw{width:12px;flex:none;display:grid;place-items:center;color:var(--studio-text-3);cursor:pointer}
.bs3-tw[data-leaf]{visibility:hidden;cursor:default}
.bs3-tw svg,.bs3-chev svg{transition:transform var(--studio-t-fast) var(--studio-ease)}
.bs3-tw[data-collapsed] svg{transform:rotate(-90deg)}
.bs3-ic{flex:none;display:grid;place-items:center;color:var(--studio-text-3)}
.bs3-row[data-selected] .bs3-ic{color:var(--studio-accent-text)}
.bs3-name{min-width:0;overflow:hidden;text-overflow:ellipsis}
.bs3-name[data-unnamed]{color:var(--studio-text-3);font-style:italic}
.bs3-mark{color:var(--studio-accent-text);text-decoration:underline;text-underline-offset:2px}
.bs3-dot{width:6px;height:6px;flex:none;border-radius:50%;background:var(--studio-accent)}
.bs3-dot[data-error]{background:var(--studio-danger)}
.bs3-end{margin-left:auto;display:flex;flex:0 1000 auto;min-width:0;align-items:center;gap:6px}
.bs3-type{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--studio-text-3)}
.bs3-actions{display:none;flex:none;align-items:center;gap:1px}
.bs3-row:hover .bs3-actions,.bs3-row[data-selected] .bs3-actions,.bs3-row:focus-within .bs3-actions,.bs3-actions:has([data-active]){display:flex}
.bs3-btn{width:20px;height:20px;flex:none;display:grid;place-items:center;padding:0;border:0;border-radius:var(--studio-r-sm);background:transparent;color:inherit;cursor:pointer}
.bs3-btn:hover{background:var(--studio-press);color:var(--studio-text)}
.bs3-btn:focus-visible{outline:0;box-shadow:inset 0 0 0 1px var(--studio-accent-line)}
.bs3-btn[data-active]{color:var(--studio-accent-text)}
.bs3-btn svg{width:14px;height:14px}
.bs3-more{height:var(--studio-tree-row);display:flex;align-items:center;padding-left:8px;color:var(--studio-text-3)}
.bs3-empty{padding:10px 14px;color:var(--studio-text-3)}
.bs3-sect{padding:10px 14px 4px;color:var(--studio-text-3);font-size:var(--studio-fs-sm);letter-spacing:.02em}
.bs3-fold{display:flex;align-items:center;gap:6px;width:100%;margin:4px 0 0;padding:4px 14px 4px 8px;border:0;background:transparent;color:var(--studio-text-2);text-align:left;cursor:pointer}
.bs3-fold:hover{color:var(--studio-text)}
.bs3-fold:focus-visible{outline:0;box-shadow:inset 0 0 0 1px var(--studio-accent-line)}
.bs3-chev{width:12px;flex:none;display:grid;place-items:center;color:var(--studio-text-3)}
.bs3-fold[aria-expanded=false] .bs3-chev svg{transform:rotate(-90deg)}
.bs3-sub{padding:6px 14px 2px;color:var(--studio-text-2)}
.bs3-kv{display:flex;gap:10px;padding:1px 14px;min-height:20px;align-items:baseline}
.bs3-k{flex:none;width:92px;color:var(--studio-text-3);font-size:var(--studio-fs-sm)}
.bs3-v{min-width:0;flex:1;overflow-wrap:anywhere;color:var(--studio-text);user-select:text}
.bs3-v[data-mono]{font-family:var(--studio-mono)}
.bs3-link{padding:0;border:0;background:none;color:var(--studio-accent-text);text-align:left;cursor:pointer}
.bs3-link:hover{text-decoration:underline}
.bs3-tools{display:flex;gap:6px;padding:8px 14px 2px}
.bs3-tool{height:24px;padding:0 8px;border:0;border-radius:var(--studio-r-sm);background:var(--studio-field);box-shadow:inset 0 0 0 1px var(--studio-field-line);color:var(--studio-text-2);font-size:var(--studio-fs-sm);cursor:pointer}
.bs3-tool:hover{color:var(--studio-text);box-shadow:inset 0 0 0 1px var(--studio-field-line-hover)}
.bs3-tool:focus-visible{outline:0;box-shadow:inset 0 0 0 1px var(--studio-accent-line)}
.bs3-tool[aria-pressed=true]{color:var(--studio-accent-text);box-shadow:inset 0 0 0 1px var(--studio-accent-line)}
.bs3-tool:disabled{opacity:.5;cursor:default}
.bs3-footer{flex:none;padding:6px 12px;border-top:1px solid var(--studio-line-soft);color:var(--studio-text-3);font-family:var(--studio-mono);font-size:var(--studio-fs-sm)}
.bs3-shader{padding:2px 14px 6px 26px}
.bs3-shader-bar{display:flex;align-items:center;gap:6px;margin-bottom:6px}
.bs3-shader-bar .bs3-tool[data-last]{margin-left:auto}
.bs3-note{color:var(--studio-text-3);padding:4px 0}
.bs3-code{max-height:260px;overflow:auto;border-radius:var(--studio-r-sm);background:var(--studio-field);box-shadow:inset 0 0 0 1px var(--studio-field-line);font-family:var(--studio-mono);font-size:var(--studio-fs-mono,11px);line-height:1.5;scrollbar-width:thin;user-select:text}
.bs3-code-inner{display:table;min-width:100%;padding:4px 0}
.bs3-ln{display:table-row;white-space:pre}
.bs3-ln>b{display:table-cell;padding:0 8px;text-align:right;color:var(--studio-text-4);font-weight:400;user-select:none;position:sticky;left:0;background:var(--studio-field)}
.bs3-ln>span{display:table-cell;padding-right:12px;color:var(--studio-text-2)}
.bs3-ln[data-error]{background:var(--studio-danger-soft)}
.bs3-ln[data-error]>b{color:var(--studio-danger);background:var(--studio-danger-soft)}
.bs3-ln[data-error]>span{color:var(--studio-text)}
.bs3-errlog{margin:0 0 8px;padding:6px 8px;border-radius:var(--studio-r-sm);background:var(--studio-danger-soft);color:var(--studio-text);font-family:var(--studio-mono);font-size:var(--studio-fs-mono,11px);white-space:pre-wrap;overflow-wrap:anywhere;user-select:text}
.bs3-errlog-title{color:var(--studio-danger);font-family:var(--studio-font);font-size:var(--studio-fs);margin-bottom:4px}
.bs3-texhead{flex:none;padding:10px 14px 6px;color:var(--studio-text-2)}
.bs3-texhead small{color:var(--studio-text-3)}
.bs3-texlist{flex:1 1 0;padding:0 6px 8px;display:flex;flex-direction:column;gap:1px}
.bs3-tex{display:flex;flex-direction:column;gap:1px;width:100%;flex:none;padding:5px 8px;border:0;border-radius:var(--studio-r-sm);background:transparent;color:var(--studio-text-2);text-align:left;cursor:pointer}
.bs3-tex:hover{background:var(--studio-hover);color:var(--studio-text)}
.bs3-tex:focus-visible{outline:0;box-shadow:inset 0 0 0 1px var(--studio-accent-line)}
.bs3-tex-top{display:flex;align-items:baseline;gap:8px;min-width:0}
.bs3-tex-top>span:first-child{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--studio-text)}
.bs3-tex-mb{flex:none;font-family:var(--studio-mono);font-size:var(--studio-fs-sm)}
.bs3-tex-sub{color:var(--studio-text-3);font-size:var(--studio-fs-sm);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs3-viewer{flex:1 1 0;display:flex;flex-direction:column;min-height:0}
.bs3-viewer-bar{flex:none;display:flex;align-items:center;gap:8px;padding:8px 8px 4px}
.bs3-viewer-title{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--studio-text)}
.bs3-viewer-ctl{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:4px 8px}
.bs3-viewer-ctl .bs3-seg{flex:none}
.bs3-viewer-ctl .bs3-seg button{flex:none;min-width:30px}
.bs3-step{display:flex;align-items:center;gap:4px;color:var(--studio-text-3);font-size:var(--studio-fs-sm)}
.bs3-step .bs3-tool{width:24px;padding:0}
.bs3-viewer-stage{flex:1 1 0;min-height:80px;display:grid;place-items:center;padding:8px;overflow:auto}
.bs3-viewer-stage canvas{width:100%;height:auto;max-height:100%;object-fit:contain;image-rendering:pixelated;border-radius:var(--studio-r-sm);box-shadow:0 0 0 1px var(--studio-line)}
.bs3-viewer-info{flex:none;padding:4px 12px 8px;color:var(--studio-text-3);font-size:var(--studio-fs-sm);overflow-wrap:anywhere}
`
