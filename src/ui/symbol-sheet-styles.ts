/** 0.13 symbol sheet: icon, name and space in the head; switches, sliders with their %,
 * shapes and colours as drawings; modules as cards with chips to add more. */
export const symbolSheetStyles = `
.symhead{position:sticky;top:-14px;z-index:3;display:flex;align-items:center;gap:10px;margin:-2px 0 10px;padding:6px 0 10px;background:var(--hm-bg);border-bottom:1px solid var(--hm-line)}
.symhead homemanager-icon-picker{flex:none}
.titlebox{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.title-in{width:100%;min-height:38px;padding:2px 8px;margin-left:-8px;border:0;border-radius:8px;background:transparent;font-size:18px;font-weight:500;color:var(--hm-ink)}
.title-in:hover{background:var(--hm-surface-2)}.title-in:focus{background:var(--hm-surface);box-shadow:0 0 0 2px var(--hm-brand)}
.spacepick{display:inline-flex;align-items:center;gap:4px;width:max-content;max-width:100%;padding:0 4px;margin-left:-6px;border-radius:8px;color:var(--hm-muted);font-size:13px}
.spacepick:hover{background:var(--hm-surface-2)}.spacepick hm-icon{--mdc-icon-size:16px}
.spacepick select{width:auto;min-height:30px;padding:0 4px;border:0;background:transparent;color:inherit;font-size:13px}
.switch-row{display:grid;grid-template-columns:24px 1fr auto;align-items:center;gap:10px;min-height:44px;color:var(--hm-ink)}
.switch-row hm-icon{--mdc-icon-size:20px;color:var(--hm-muted)}
input[role=switch]{appearance:none;width:40px;height:24px;min-height:24px;margin:0;padding:0;border:0;border-radius:12px;background:color-mix(in srgb,var(--hm-ink) 22%,transparent);position:relative;cursor:pointer;transition:background .15s}
input[role=switch]::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:var(--hm-surface);box-shadow:0 1px 2px rgba(0,0,0,.25);transition:left .15s}
input[role=switch]:checked{background:var(--hm-brand)}input[role=switch]:checked::after{left:19px}
.lbl{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:11.5px;font-weight:500;letter-spacing:.07em;text-transform:uppercase;color:var(--hm-muted)}.lbl .grow{flex:1;height:1px;background:var(--hm-line)}
.look-fields{display:grid;gap:8px}
.look-row{display:grid;grid-template-columns:24px minmax(0,1fr) auto;align-items:center;gap:10px}
.look-row.top{align-items:start}.look-row>hm-icon{--mdc-icon-size:20px;color:var(--hm-muted)}
.look-row input[type=range]{min-height:32px;padding:0;border:0;background:transparent;accent-color:var(--hm-brand)}
.num{display:inline-flex;align-items:center;gap:2px;padding:0 8px;border:1px solid color-mix(in srgb,var(--hm-ink) 24%,transparent);border-radius:10px;background:var(--hm-surface);font-size:12px;color:var(--hm-muted)}
.num input{width:48px;min-height:34px;border:0;padding:0;background:transparent;text-align:right}
.seg{display:inline-flex;gap:2px;padding:3px;border-radius:12px;background:var(--hm-surface-2);width:max-content}
.ib{display:grid;place-items:center;width:38px;height:36px;min-height:36px;padding:0;border:0;border-radius:9px;background:transparent;color:var(--hm-ink)}
.ib hm-icon{--mdc-icon-size:20px}.ib:hover:not(:disabled){background:var(--hm-surface-2)}
.seg .ib[aria-checked=true],.ib[aria-pressed=true]{background:var(--hm-surface);color:var(--hm-brand);box-shadow:0 1px 2px rgba(0,0,0,.12)}
.colors{display:grid;gap:8px;grid-column:2/-1}
.swatches{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.sw{width:26px;height:26px;min-height:26px;padding:0;border-radius:50%;border:1px solid color-mix(in srgb,var(--hm-ink) 18%,transparent);background:var(--c)}@media(pointer:coarse){.sw{width:32px;height:32px;min-height:32px}}
.sw[aria-pressed=true]{box-shadow:0 0 0 2px var(--hm-surface),0 0 0 4px var(--hm-brand)}
.sw.custom{position:relative;overflow:hidden;background:conic-gradient(#D0453A,#D98B1F,#4F7A5A,#4F8FBF,#6F6BB8,#D0453A)}
.sw.custom input{position:absolute;inset:0;width:100%;height:100%;min-height:0;padding:0;opacity:0;cursor:pointer}
.swatches .ib{width:30px;height:30px;min-height:30px;border-radius:50%}
.palsel{display:flex;align-items:center;gap:6px}.palsel select{width:auto;min-height:34px;padding:0 8px}
.module-card .section>summary{min-height:52px}
.look-row output{min-width:52px;text-align:right;font-variant-numeric:tabular-nums;color:var(--hm-ink);font-size:13px}
.view-row{display:flex;align-items:center;gap:4px}.view-state{display:grid;place-items:center;width:38px;height:38px;color:var(--hm-brand)}
.module-foot{display:flex;justify-content:flex-end}
.module-foot .ib{color:var(--hm-muted)}.module-foot .ib:hover{color:var(--hm-alert)}
.addmods{display:flex;flex-wrap:wrap;gap:6px}
.addmods button{display:inline-flex;align-items:center;gap:4px;min-height:36px;padding:6px 10px;border:1px dashed var(--hm-line);border-radius:10px;background:transparent;color:var(--hm-muted);font-size:13px}
.addmods button hm-icon{--mdc-icon-size:16px}
.addmods button:hover:not(:disabled){border-color:var(--hm-brand);color:var(--hm-brand)}

/* —— 0.15 (mockup v18): the sheet as the mockup —— */
.symhead{position:sticky;top:-14px;display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:12px;margin:-14px -16px 6px;padding:14px 16px;background:var(--hm-surface);border-bottom:1px solid var(--hm-line)}
.symhead .hbtns{display:flex;align-items:center;gap:2px}
.symhead .hbtns .hm-icon-button{width:34px;height:34px;min-height:34px;border:0;background:transparent;border-radius:9px}
.title-in{min-height:32px;height:32px;margin-left:-7px;padding:0 6px;border:1px solid transparent;font-size:18px}
.symhead .title-in:hover{background:transparent;border-color:var(--hm-line)}.symhead .title-in:focus{box-shadow:none;background:transparent;border-color:var(--hm-line)}
.spacepick{margin-left:-4px;gap:4px;color:var(--hm-muted)}.spacepick select{min-height:26px;height:26px;color:color-mix(in srgb,var(--hm-ink) 80%,var(--hm-muted))}
.switch-row{grid-template-columns:20px minmax(0,1fr) auto;column-gap:10px;min-height:40px;font-size:14px}.switch-row hm-icon{--mdc-icon-size:17px}
.sec,.lbl{display:flex;align-items:center;gap:6px;min-height:28px;margin-top:4px;font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--hm-muted)}.lbl .grow{flex:1;height:auto;background:none}
.module-card{margin-top:10px}
.module-card>.section{margin:0;border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface);overflow:visible}
.module-card>.section[open]{border-color:color-mix(in srgb,var(--hm-brand) 30%,var(--hm-line));box-shadow:0 1px 4px rgba(31,42,36,.06)}
.module-card>.section>summary{display:grid;grid-template-columns:32px minmax(0,1fr) 18px;align-items:center;gap:10px;min-height:54px;padding:8px 12px;list-style:none;cursor:pointer}
.module-card>.section>summary::-webkit-details-marker{display:none}
.module-card>.section>summary::after{content:"";width:8px;height:8px;margin:0 4px 4px;border-right:2px solid var(--hm-muted);border-bottom:2px solid var(--hm-muted);transform:rotate(45deg);justify-self:center}
.module-card>.section[open]>summary::after{transform:rotate(-135deg);margin:4px 4px 0}
.module-icon{display:grid;place-items:center;width:32px;height:32px;border-radius:9px;background:color-mix(in srgb,var(--hm-brand) 14%,var(--hm-surface));color:var(--hm-brand);--mdc-icon-size:17px}
.module-text{display:flex;flex-direction:column;gap:1px;min-width:0}
.module-name{font-size:14px;font-weight:500;color:var(--hm-ink)}
.module-sum{font-size:12px;color:var(--hm-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.module-card>.section>.section-body{border-top:1px solid color-mix(in srgb,var(--hm-line) 70%,transparent);padding:10px 12px 6px;display:flex;flex-direction:column;gap:6px;background:color-mix(in srgb,var(--hm-ink) 1.5%,var(--hm-surface));border-radius:0 0 12px 12px}
.module-foot{min-height:34px;margin-top:2px;border-top:1px solid color-mix(in srgb,var(--hm-line) 60%,transparent);padding-top:2px}
.look-row{grid-template-columns:20px minmax(0,1fr) auto;column-gap:10px;min-height:40px}.look-row>hm-icon{--mdc-icon-size:17px}
.num{padding:0;border:0;background:transparent;gap:3px}.num input{width:56px;min-height:30px;height:30px;border:1px solid var(--hm-line);border-radius:8px;padding:0 6px;background:var(--hm-surface);font-size:12.5px}
.seg{display:inline-grid;grid-auto-flow:column;gap:2px;padding:3px;border-radius:10px;background:color-mix(in srgb,var(--hm-ink) 6%,transparent)}
.seg .ib{width:auto;min-width:36px;height:30px;min-height:30px;border-radius:7px;color:color-mix(in srgb,var(--hm-ink) 70%,var(--hm-muted))}
.seg .ib[aria-checked=true]{background:var(--hm-surface);color:var(--hm-ink);box-shadow:0 1px 2px rgba(0,0,0,.16)}
.stpick2{display:flex;align-items:center;gap:3px;flex-wrap:nowrap;min-width:0;grid-column:2/-1}
.stp2{position:relative;width:33px;height:30px;min-height:30px;padding:0;border:1px solid var(--hm-line);border-radius:8px;background:var(--hm-surface);display:grid;place-items:center;cursor:pointer;flex:none}
.stp2[aria-checked=true]{border-color:var(--hm-brand);box-shadow:0 0 0 1px var(--hm-brand)}
.stp-sw{display:flex;gap:2px;padding:3px 4px;border-radius:6px;background:#2A302C}.stp-sw i{width:9px;height:9px;border-radius:4px;background:#3B433E;box-shadow:inset 0 0 0 1px rgba(255,255,255,.15)}.stp-sw i+i{background:#8FD19E}
.stp-sw.st-digital{background:#070B0C}.stp-sw.st-digital i{border-radius:2px;background:#3FE0D0;box-shadow:0 0 4px rgba(63,224,208,.7)}.stp-sw.st-digital i+i{background:#7DF9EA}
.stp-sw.st-retro{background:#E2D5B6}.stp-sw.st-retro i{border-radius:50%;background:#C8552B;box-shadow:0 2px 0 #A8956C}.stp-sw.st-retro i+i{background:#4A3524}
.stp-sw.st-color{background:#FFF7EE}.stp-sw.st-color i{border-radius:50%;background:#5B8DEF}.stp-sw.st-color i+i{background:#FFC14D}
.stp-sw.st-glass{background:linear-gradient(135deg,#7F9CF5,#B794F4,#F6AD55)}.stp-sw.st-glass i{opacity:.75;background:#FFFFFF;box-shadow:inset 0 0 0 1px rgba(255,255,255,.85)}.stp-sw.st-glass i+i{background:#C9A7F5}
.inh-mark{position:absolute;right:-4px;top:-4px;width:14px;height:14px;border-radius:50%;background:var(--hm-surface);border:1px solid var(--hm-line);display:grid;place-items:center;font-style:normal;--mdc-icon-size:9px;color:var(--hm-muted)}
.stp2-n{font-size:12px;color:var(--hm-muted);margin-left:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.colpick{grid-column:2/-1;min-width:0}
.colbtn{height:34px;display:grid;grid-template-columns:22px minmax(0,1fr) 18px;gap:8px;align-items:center;padding:0 8px;border:1px solid var(--hm-line);border-radius:8px;background:var(--hm-surface);font-size:13px;color:var(--hm-ink);cursor:pointer;list-style:none}
.colbtn::-webkit-details-marker{display:none}.colbtn hm-icon{--mdc-icon-size:16px;color:var(--hm-muted)}.colpick[open] .colbtn hm-icon{transform:rotate(180deg)}
.cdot{width:22px;height:22px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}.cdot.auto{background:conic-gradient(#4F7A5A,#D98B1F,#4F8FBF,#B2577F,#4F7A5A)}
.subpanel{display:flex;flex-direction:column;gap:10px;padding:10px;margin:6px 0;border:1px solid var(--hm-line);border-radius:10px;background:var(--hm-surface);box-shadow:0 4px 14px rgba(31,42,36,.08)}
.subpanel .swatches{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:9px;padding:3px}
.subpanel .sw{width:100%;height:auto;min-height:0;aspect-ratio:1}.subpanel .swatches .ib{width:100%;height:auto;min-height:0;aspect-ratio:1;border:1px dashed var(--hm-line)}
.gsub{display:flex;flex-direction:column;gap:8px;padding:10px;border:1px solid color-mix(in srgb,var(--hm-line) 80%,transparent);border-radius:12px;background:color-mix(in srgb,var(--hm-ink) 1.5%,var(--hm-surface));margin-bottom:6px}
.gsub-h{display:grid;grid-template-columns:20px auto minmax(0,1fr);gap:8px;align-items:center}.gsub-h hm-icon{--mdc-icon-size:17px}.gsub-h b{font-weight:500}.gsub-h .sub{text-align:right;font-size:12px;color:var(--hm-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gsub-g{display:flex;flex-direction:column;gap:4px}.gsub{gap:4px}.gsub .mini{margin-top:2px}
.mini{font-size:10.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--hm-muted)}
.tiles{display:flex;align-items:center;gap:4px;min-width:0;flex-wrap:wrap}
.tl{position:relative;width:36px;height:32px;min-height:32px;flex:none;padding:0;border:1px solid var(--hm-line);border-radius:8px;background:var(--hm-surface);display:grid;place-items:center;cursor:pointer;color:var(--hm-ink)}.tl hm-icon{--mdc-icon-size:17px}
.tl:hover{border-color:var(--hm-brand)}
.tsaid{margin-left:6px;font-size:12px;color:var(--hm-muted)}.tl[aria-checked=true]{border-color:var(--hm-brand);background:color-mix(in srgb,var(--hm-brand) 14%,var(--hm-surface));color:var(--hm-brand);box-shadow:inset 0 0 0 1px var(--hm-brand)}
.size-row{grid-template-columns:20px 120px minmax(0,1fr) 52px}.size-row .rl{font-size:14px}
.sec .grow{flex:1}
.viewcard{display:grid;grid-template-columns:44px minmax(0,1fr);gap:12px;align-items:center;padding:12px;border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface)}
.vtile{width:44px;height:44px;border-radius:10px;background:color-mix(in srgb,var(--hm-brand) 14%,var(--hm-surface));color:var(--hm-brand);display:grid;place-items:center}.vtile hm-icon{--mdc-icon-size:20px}
.vtx{display:flex;flex-direction:column;gap:2px;min-width:0}.vtx b{font-weight:500}.vtx span{font-size:12.5px;color:var(--hm-muted)}
.vtools{display:flex;justify-content:center;gap:8px;margin-top:2px}
.vbtn{width:52px;height:38px;min-height:38px;border:1px solid var(--hm-line);border-radius:10px;background:var(--hm-surface);display:grid;place-items:center;padding:0;color:var(--hm-ink)}.vbtn hm-icon{--mdc-icon-size:18px}.vbtn:hover:not(:disabled){border-color:var(--hm-brand)}
.conn{display:flex;flex-direction:column;gap:4px;margin-top:6px}
.crow{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:44px;padding:4px 10px;border:1px solid var(--hm-line);border-radius:10px;background:var(--hm-surface)}.crow hm-icon{--mdc-icon-size:16px;color:var(--hm-muted)}
.ctx{display:flex;flex-direction:column;min-width:0}.ctx b{font-weight:500;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ctx small{font-size:11.5px;color:var(--hm-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ctag{font-size:11px;font-weight:600;padding:2px 9px;border-radius:999px;white-space:nowrap}.ctag.ok{background:color-mix(in srgb,var(--hm-brand) 16%,var(--hm-surface));color:var(--hm-brand)}.ctag.off{background:#F8DEDA;color:#A3291E}.ctag.note{background:color-mix(in srgb,var(--hm-ink) 7%,var(--hm-surface));color:var(--hm-muted)}.ctag.warn{background:#FBEBD3;color:#8A520B}
.addhead{display:grid;grid-template-columns:52px minmax(0,1fr) 34px;gap:12px;align-items:center;padding:14px 16px;border-bottom:1px solid var(--hm-line);background:var(--hm-surface)}
.addhead .col{display:flex;flex-direction:column;min-width:0}.addhead h2{margin:0;font-size:17px;font-weight:500}.addhead .sub{font-size:12px;color:var(--hm-muted)}
.addhead .sym-icon-btn{width:52px;height:52px;border:1px solid var(--hm-line);border-radius:14px;display:grid;place-items:center;background:color-mix(in srgb,var(--hm-ink) 3%,var(--hm-surface))}
.addbody{display:flex;flex-direction:column;gap:8px}.addbody>*{flex-shrink:0}
.adsearch{display:flex;align-items:center;gap:8px;height:40px;padding:0 10px;border:1px solid var(--hm-line);border-radius:10px;background:var(--hm-surface)}.adsearch hm-icon{--mdc-icon-size:16px;color:var(--hm-muted)}.adsearch input{border:0;min-height:0;height:36px;padding:0;background:transparent;flex:1}
.adg{display:flex;flex-direction:column;gap:6px}
.adlist{border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface);overflow:hidden}
.adrow{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:50px;padding:4px 8px 4px 10px;border-top:1px solid var(--hm-line)}.adrow:first-child{border-top:0}.adrow[hidden]{display:none}
.adic{width:30px;height:30px;border-radius:8px;background:color-mix(in srgb,var(--hm-ink) 6%,var(--hm-surface));display:grid;place-items:center}.adic hm-icon{--mdc-icon-size:16px}
.adtx{display:flex;flex-direction:column;min-width:0}.adtx b{font-weight:500;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.adtx small{font-size:12px;color:var(--hm-muted)}
.adtag{font-size:11px;font-weight:600;padding:2px 9px;border-radius:999px;background:color-mix(in srgb,var(--hm-brand) 14%,var(--hm-surface));color:var(--hm-brand);white-space:nowrap}

/* —— 0.15 (mockup v18): «?», labelled rows, the device card and More options —— */
.module-card>.section.has-help>summary{grid-template-columns:32px minmax(0,1fr) 18px 24px}
.module-card>.section>summary::after{order:2}.module-card>.section>summary .hq{order:3}
.hq{width:24px;height:24px;min-height:24px;display:grid;place-items:center;border:0;border-radius:50%;background:transparent;color:var(--hm-muted);cursor:pointer;padding:0;flex:none}
.hq hm-icon{--mdc-icon-size:16px}.hq:hover{background:color-mix(in srgb,var(--hm-brand) 12%,var(--hm-surface));color:var(--hm-brand)}
.hq.on,.hq[aria-expanded=true]{background:var(--hm-brand);color:#fff}
details.section:not([open])>summary .hq{visibility:hidden}
.switch-row:has(.hq){grid-template-columns:20px minmax(0,1fr) auto 24px}
.mhelp{display:grid;grid-template-columns:18px minmax(0,1fr) 28px;gap:8px;align-items:start;padding:10px 6px 10px 10px;border-radius:10px;background:color-mix(in srgb,var(--hm-brand) 10%,var(--hm-surface));color:color-mix(in srgb,var(--hm-brand) 60%,var(--hm-ink));font-size:12.5px;line-height:1.45;white-space:pre-line;margin:2px 0 4px}
.mhelp>hm-icon{--mdc-icon-size:16px;margin-top:1px}.mhelp .ib{width:28px;height:28px;min-height:28px}.mhelp .ib hm-icon{--mdc-icon-size:14px}
.look-row.lab{grid-template-columns:20px 92px minmax(0,1fr) auto}
.look-row.lab .stpick2{gap:3px}.look-row.lab .stp2{width:30px}
.look-row.lab .seg .ib{min-width:32px}
.look-row.lab .rl{font-size:13.5px;color:var(--hm-ink);line-height:1.2}
.look-row.lab>.seg,.look-row.lab>.stpick2,.look-row.lab>.colpick{grid-column:3/-1;justify-self:start}
.look-row.lab>.colpick{justify-self:stretch}
.look-row.lab .stp2-n{display:none}
.look-row.lab.mrow>:last-child{grid-column:3/-1;min-width:0}
.tx{width:100%;min-height:34px;height:34px;padding:0 10px;border:1px solid var(--hm-line);border-radius:8px;background:var(--hm-surface);color:var(--hm-ink);font-size:13px;box-sizing:border-box}
.tx[readonly]{background:color-mix(in srgb,var(--hm-ink) 4%,var(--hm-surface));color:var(--hm-muted)}
.xy{display:flex;align-items:center;gap:6px;min-width:0}.xy>span{font-size:12px;color:var(--hm-muted)}.xy .tx.n{width:64px;flex:1;min-width:0;text-align:center}
.tseg{display:inline-flex}.tseg label{position:relative;display:grid;place-items:center;min-width:44px;height:30px;padding:0 10px;border-radius:7px;font-size:12.5px;color:color-mix(in srgb,var(--hm-ink) 70%,var(--hm-muted));cursor:pointer}
.tseg label input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer;min-height:0;width:100%;height:100%}
.tseg label:has(input:checked){background:var(--hm-surface);color:var(--hm-ink);box-shadow:0 1px 2px rgba(0,0,0,.16)}
.tseg.icons label{min-width:40px;padding:0}.tseg.icons hm-icon{--mdc-icon-size:17px}
.mact{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:6px}
.mact .primary{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 14px;border-radius:10px}
.mact .primary hm-icon{--mdc-icon-size:16px}
.devfield{display:flex;flex-direction:column;gap:4px}
.devcard{display:grid;grid-template-columns:36px minmax(0,1fr) 36px;gap:10px;align-items:center;padding:10px;border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface)}
.dc-tile{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;background:color-mix(in srgb,var(--hm-brand) 14%,var(--hm-surface));color:var(--hm-brand)}.dc-tile hm-icon{--mdc-icon-size:17px}
.dc-tx{display:flex;flex-direction:column;min-width:0}.dc-tx b{font-weight:600;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dc-tx small{font-size:12px;color:var(--hm-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.more-card #state-form{display:flex;flex-direction:column;gap:6px}
`;
