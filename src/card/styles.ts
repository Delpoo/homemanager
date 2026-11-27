import { insightsLayoutStyles } from '../ui/device-components.js';
import { alertComponentStyles } from '../ui/alert-components.js';
import { controlViewStyles } from '../ui/control-view.js';
import { tokens } from '../ui/theme.js';
import { iconButtonStyles } from '../ui/icon-button.js';
import { fabStyles } from '../ui/fab.js';
import { topBarStyles } from '../shell/top-bar.js';
import { roomRailStyles } from '../shell/room-rail.js';
import { layerStyles } from '../shell/layers.js';
import { editorDockStyles } from '../ui/editor-components.js';

export const styles = `${tokens}${iconButtonStyles}${fabStyles}${controlViewStyles}${alertComponentStyles}
:host{display:block}
.shell{position:relative;height:var(--hm-shell-height,auto);box-sizing:border-box;grid-template-rows:auto auto minmax(0,1fr);background:var(--hm-bg);border:1px solid var(--hm-line);border-radius:var(--hm-radius);overflow:hidden;box-shadow:var(--ha-card-box-shadow,none);display:grid;grid-template-columns:72px minmax(0,1fr);grid-template-areas:"header header" "edit edit" "rooms workspace" "selection selection" "status status"}
.header{display:flex;align-items:center;gap:8px;padding:10px 10px 6px 16px}
h1{font-size:18px;line-height:1.3;margin:0;font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.logo{font-size:20px;color:var(--hm-accent)}
.header h1,.header .logo{display:var(--hm-title-display,block)}
.header .icon:first-of-type{margin-left:auto}
.icon{width:var(--hm-touch);min-width:var(--hm-touch);flex:0 0 var(--hm-touch);font-size:19px;display:inline-grid;place-items:center;padding:0;border-radius:50%;border-color:transparent;background:transparent}
.icon[aria-pressed=true]{background:var(--hm-accent);color:var(--hm-on-accent)}
.rooms{display:flex;gap:6px;overflow-x:auto;padding:4px 12px 10px;scrollbar-width:none;scroll-snap-type:x proximity}
.rooms::-webkit-scrollbar{display:none}
.rooms button{flex:0 0 auto;min-height:36px;border-radius:18px;padding:0 14px;font-size:14px;background:var(--hm-surface);border-color:transparent;white-space:nowrap;scroll-snap-align:start}
.rooms button[aria-pressed=true]{background:var(--hm-accent);color:var(--hm-on-accent)}
.rooms .all{font-weight:600}
.workspace{position:relative;grid-area:workspace;min-width:0;min-height:0}
.viewport{height:var(--hm-viewport-height,clamp(420px,66vh,920px));min-width:0;position:relative;overflow:clip;background:var(--hm-surface);touch-action:none;outline-offset:-3px;user-select:none;-webkit-user-select:none}
.architecture{position:absolute;inset:0 auto auto 0;transform-origin:0 0;pointer-events:none}
.overlay{position:absolute;inset:0;pointer-events:none}
.room-highlight{position:absolute;border:2px solid var(--hm-accent);border-radius:12px;background:color-mix(in srgb,var(--hm-accent) 7%,transparent);pointer-events:none}
.marker{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;width:44px;height:44px;touch-action:none}
.marker[hidden]{display:none}
.marker .primary{width:44px;height:44px;min-height:44px;border-radius:50%;display:grid;place-items:center;padding:0;background:var(--hm-bg);color:var(--hm-text);font-size:20px;border:1.5px solid var(--hm-line);box-shadow:var(--hm-shadow)}
.marker .primary ha-icon{--mdc-icon-size:22px;color:var(--hm-muted)}
.marker[data-active=true] .primary{background:color-mix(in srgb,var(--hm-active) 22%,var(--hm-bg));border-color:var(--hm-active)}
.marker[data-active=true] .primary ha-icon{color:var(--hm-active)}
.marker .primary:disabled{opacity:.55}
.marker.size-s,.marker.size-s .primary{width:36px;height:36px;min-height:36px}.marker.size-s .primary ha-icon{--mdc-icon-size:18px}
.marker.size-l,.marker.size-l .primary{width:58px;height:58px;min-height:58px}.marker.size-l .primary ha-icon{--mdc-icon-size:30px}
.marker .pins{position:absolute;left:calc(100% + 6px);top:50%;transform:translateY(-50%);display:flex;gap:4px;align-items:center;padding:4px;border-radius:18px;background:var(--hm-bg);border:1px solid var(--hm-line);box-shadow:var(--hm-shadow);white-space:nowrap}
.is-editing:not(.use-mode) .marker .pins{pointer-events:none;opacity:.7}
.sent-note{position:absolute;z-index:6;transform:translate(-50%,calc(-100% - 30px));padding:6px 12px;border-radius:999px;background:var(--hm-text);color:var(--hm-bg);font-size:12px;font-weight:600;white-space:nowrap;pointer-events:none;box-shadow:var(--hm-shadow)}
.sent-note.failed{background:var(--hm-error)}
.state-dot{position:absolute;width:11px;height:11px;border-radius:50%;bottom:1px;right:1px;border:2px solid var(--hm-bg);background:var(--hm-unknown);pointer-events:none}
.marker[data-confidence=confirmed] .state-dot{background:var(--hm-confirmed)}
.marker[data-confidence=estimated] .state-dot{background:var(--hm-estimated)}
.marker[data-confidence=sent] .state-dot{background:var(--hm-sent)}
.marker[data-confidence=error] .state-dot{background:var(--hm-error)}
.marker.selected .primary{box-shadow:0 0 0 3px var(--hm-accent),var(--hm-shadow)}
.marker.editable{cursor:grab}.marker.dragging{cursor:grabbing;z-index:5}
.cluster{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;min-width:44px;height:44px;min-height:44px;border-radius:22px;padding:0 12px;background:var(--hm-surface);color:var(--hm-ink);border:1px solid var(--hm-line);font-weight:700;font-size:15px;box-shadow:var(--hm-shadow);display:flex;align-items:center;gap:4px}
.cluster[data-active=true]{box-shadow:0 0 0 3px var(--hm-active),var(--hm-shadow)}
.zoom{position:absolute;bottom:12px;right:12px;display:flex;flex-direction:column;gap:6px;z-index:3}
.zoom .icon,.layers .icon{background:var(--hm-bg);border:1px solid var(--hm-line);box-shadow:var(--hm-shadow)}
.layers{position:absolute;top:12px;right:12px;display:flex;flex-direction:column;gap:6px;z-index:3}
.layers .icon[aria-pressed=false]{opacity:.55}
.layers .icon[aria-pressed=true]{background:var(--hm-accent);color:var(--hm-on-accent);border-color:var(--hm-accent)}
.placing-hint{position:absolute;left:50%;top:12px;transform:translateX(-50%);background:var(--hm-text);color:var(--hm-bg);padding:8px 14px;border-radius:18px;font-size:13px;z-index:4;pointer-events:none;max-width:calc(100% - 120px);text-align:center}
.editor-wrap{grid-area:edit;border-top:1px solid var(--hm-line);background:var(--hm-bg)}
.editbar{display:flex;gap:8px;align-items:center;padding:10px 12px;flex-wrap:wrap;position:sticky;top:0;background:var(--hm-bg);z-index:2}
.editbar .space{flex:1}
.editbar .save{font-weight:600}
.editbar .save[data-dirty=true]:not(:disabled){background:var(--hm-accent);border-color:var(--hm-accent);color:var(--hm-on-accent)}
.editor{display:block;max-height:55vh;overflow:auto;overscroll-behavior:contain}
.status{grid-area:status;font-size:14px;padding:10px 16px;background:var(--hm-surface);border-top:1px solid var(--hm-line)}
.status:empty{display:none}
.selection{grid-area:selection;font-size:14px;padding:6px 14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.selection:empty{display:none}
dialog{border:1px solid var(--hm-line);border-radius:20px;max-width:min(520px,calc(100vw - 24px));color:var(--hm-text);padding:22px;background:var(--hm-bg)}
dialog::backdrop{background:rgba(10,20,15,.42)}
dialog h2{font-size:19px;margin:0 0 12px}
dialog p{line-height:1.6}
dialog .actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:18px}
dialog .choices{display:grid;gap:8px}
dialog .choices button{text-align:left;display:flex;align-items:center;gap:10px}
.confidence-list{display:grid;grid-template-columns:auto 1fr;gap:8px 16px}
dt{font-weight:600}dd{margin:0}
.empty{position:absolute;inset:0;display:grid;place-items:center;color:var(--hm-muted);padding:30px;text-align:center;pointer-events:none}
.shell:fullscreen{border-radius:0;width:100%;height:100%;overflow:auto}
.shell:fullscreen .viewport{height:100%}
@media(max-width:650px){
  .header{padding:8px 6px 4px 12px}
  h1{font-size:17px}
  .viewport{height:var(--hm-viewport-height,62dvh);min-height:330px}
  .editbar{padding:8px;gap:6px}
  .editor{max-height:48dvh}
  .status{font-size:13px}
}
@media (prefers-reduced-motion:no-preference){.marker .primary{transition:background .2s,border-color .2s,transform .1s}}
.workspace > .editor{position:absolute;z-index:6;left:16px;top:16px;width:340px;max-width:calc(100% - 24px);max-height:calc(100% - 24px);overflow:auto;border-radius:18px;overscroll-behavior:contain}
.editbar{display:flex;align-items:center;gap:8px;padding:8px 12px}.editbar .space{flex:1}.editbar [data-command=save][data-dirty=true]{color:var(--hm-on-accent);background:var(--hm-accent)}

.is-editing .editor-wrap{border-top:0;background:var(--hm-edit-soft)}.is-editing .editbar{background:var(--hm-edit-soft);border-bottom:1px solid color-mix(in srgb,var(--hm-edit) 45%,var(--hm-line))}
.edit-title.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.editbar [data-command=save]{position:relative}.editbar [data-command=save][data-count]::after{content:attr(data-count);position:absolute;top:2px;right:2px;min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:var(--hm-edit);color:#fff;font-size:10px;font-weight:700;line-height:16px;text-align:center}


@media(max-width:650px){.workspace > .editor{top:auto!important;left:0!important;bottom:0;width:100%;max-width:100%;max-height:76%;border-radius:18px 18px 0 0}.workspace > .editor homemanager-editor{width:100%;border-radius:18px 18px 0 0}.editbar{padding:6px;gap:2px}.editbar .hm-icon-button{width:48px;flex-basis:48px}.editbar .space{min-width:0}}

.architecture>.room-highlight{position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:0;background:none;overflow:visible}
.marker.dim,.cluster.dim{opacity:.3}
.viewport{background:color-mix(in srgb,var(--hm-ink) 3%,var(--hm-bg))}
.cluster{background:var(--hm-surface);color:var(--hm-ink)}
.marker .primary:has(.symbol-ring[data-tone=cool]) ha-icon{color:var(--hm-cool)}
.activity-history{padding-left:20px;line-height:1.6}.activity-history li{margin:8px 0}.activity-history li[data-tone=alert]{color:var(--hm-alert)}.activity-history li[data-tone=ok]{color:var(--hm-ok)}
.marker .primary{position:relative;overflow:visible;background:var(--hm-surface)}
.symbol-body{display:flex;align-items:center;justify-content:center;gap:4px;color:var(--hm-ink)}
.symbol-ring{position:absolute;inset:-4px;border-radius:50%;pointer-events:none;background:conic-gradient(var(--hm-active) calc(var(--level)*1turn),transparent 0);mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 0)}
.symbol-ring[data-tone=cool]{background:conic-gradient(var(--hm-cool) calc(var(--level)*1turn),transparent 0)}
.marker[data-active=true] .primary{border-color:var(--hm-line);background:var(--hm-surface)}
.marker[data-active=true] .primary ha-icon{color:var(--hm-active)}
.symbol-badge{position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 4px;border-radius:10px;background:var(--hm-alert);color:#fff;border:2px solid var(--hm-surface);font-size:10px;line-height:14px;font-weight:700}
.symbol-badge[data-level=warning]{background:var(--hm-warn)}
.marker[data-alert=critical] .primary{color:var(--hm-alert);box-shadow:0 0 0 3px var(--hm-alert),var(--hm-shadow)}
.marker[data-alert=critical] .primary ha-icon{color:var(--hm-alert)}
.symbol-health{position:absolute;bottom:-3px;right:-3px;width:14px;height:14px;border:2px dashed var(--hm-warn);border-radius:50%;background:var(--hm-surface)}
.symbol-health[data-health=unavailable]{border-style:solid;border-color:var(--hm-unknown)}.symbol-health[data-health=unknown]{border-color:var(--hm-unknown)}
.symbol-health ha-icon{position:absolute;inset:-3px;--mdc-icon-size:16px!important;color:var(--hm-unknown)!important;transform:rotate(-45deg)}
.remote-mark{position:absolute;left:-3px;bottom:-3px;width:14px;height:14px;border:2px solid var(--hm-surface);border-radius:4px;background:var(--hm-brand)}
.symbol-tag{position:absolute;top:calc(100% + 4px);left:50%;transform:translateX(-50%);font-size:10px;white-space:nowrap;max-width:120px;overflow:hidden;text-overflow:ellipsis;padding:1px 6px;border-radius:7px;background:var(--hm-surface);color:var(--hm-cool)}
.marker[data-archetype=meter] .primary{width:max-content;max-width:150px;height:30px;min-height:30px;min-width:44px;left:50%;transform:translateX(-50%);border-radius:16px;padding:0 10px;font-size:13px;font-weight:600;margin-top:7px}
.marker[data-shape=dot] .primary{background:transparent;border:0;box-shadow:none}.marker[data-shape=dot] .symbol-body{width:14px;height:14px;border-radius:50%;background:var(--hm-unknown);border:3px solid var(--hm-surface)}.marker[data-shape=dot] .symbol-body ha-icon{display:none}
${topBarStyles}${roomRailStyles}${layerStyles}
@media(max-width:1099px){.shell{grid-template-columns:minmax(0,1fr);grid-template-areas:"header" "edit" "workspace" "rooms" "selection" "status"}}
${insightsLayoutStyles}
${editorDockStyles}

.marker[data-custom-color]{--hm-symbol-color:var(--hm-symbol-light)}
:host([data-theme=dark]) .marker[data-custom-color]{--hm-symbol-color:var(--hm-symbol-dark)}
@media(prefers-color-scheme:dark){:host(:not([data-theme=light])) .marker[data-custom-color]{--hm-symbol-color:var(--hm-symbol-dark)}}
.marker[data-custom-color] .primary .symbol-body,.marker[data-custom-color] .primary .symbol-body ha-icon{color:var(--hm-symbol-color)}
.marker[data-custom-color] .symbol-ring{background:conic-gradient(var(--hm-symbol-color) calc(var(--level)*1turn),transparent 0)}
.values{display:flex;flex-direction:column;align-items:center;gap:1px;line-height:1.15;font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--hm-ink)}
.values .value{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}.values .value[data-size=s]{font-size:10px}.values .value[data-size=l]{font-size:15px}
.value-label{font-weight:400;color:var(--hm-muted)}.value-dot{width:8px;height:8px;border-radius:50%;flex:none;box-shadow:0 0 0 1px var(--hm-surface)}
.marker:has(.symbol-body .values) .primary{width:auto;min-width:44px;border-radius:22px;padding:0 10px}
.marker .values[data-place=below],.marker .values[data-place=beside]{position:absolute;padding:2px 7px;border-radius:9px;background:color-mix(in srgb,var(--hm-surface) 92%,transparent);box-shadow:var(--hm-shadow);pointer-events:none}
.marker .values[data-place=below]{top:100%;left:50%;transform:translateX(-50%);margin-top:4px}
.marker .values[data-place=beside]{left:100%;top:50%;transform:translateY(-50%);margin-left:6px;align-items:flex-start}
.marker[data-scaled] .primary{transform:scale(var(--hm-symbol-scale))}
/* #94: a smaller symbol keeps a 44 px touch target. */
.marker[data-scaled] .primary{position:relative}.marker[data-scaled] .primary::after{content:'';position:absolute;left:50%;top:50%;width:max(100%,calc(44px / var(--hm-symbol-scale)));height:max(100%,calc(44px / var(--hm-symbol-scale)));transform:translate(-50%,-50%)}
.marker[data-opacity] .primary{background:color-mix(in srgb,var(--hm-bg) var(--hm-symbol-opacity),transparent)}
.marker[data-shape=pill] .primary{width:auto;min-width:56px;border-radius:22px;padding:0 10px}
.marker[data-shape=icon] .primary{background:transparent;border-color:transparent;box-shadow:none}
/* #93: in edit mode, symbols of layers hidden outside editing look faded and say so. */
.marker.layer-hidden .primary{opacity:.45;border-style:dashed}
/* #95 / 0.13: the link mark is a small dot at the bottom right that never covers the
   icon; an unlinked symbol also gets a dashed amber outline. Always in edit mode;
   otherwise as chosen in Appearance. */
.symbol-link{display:none;position:absolute;right:-2px;bottom:-2px;width:11px;height:11px;border-radius:50%;background:var(--hm-ok);box-shadow:0 0 0 2px var(--hm-surface)}.symbol-link ha-icon{display:none}
.symbol-link[data-link=unlinked]{background:var(--hm-edit)}
.is-editing .symbol-link,.shell[data-show-link=always] .symbol-link,.shell[data-show-link=unlinked] .symbol-link[data-link=unlinked]{display:block}
.is-editing .marker[data-link=unlinked] .primary,.shell[data-show-link=always] .marker[data-link=unlinked] .primary,.shell[data-show-link=unlinked] .marker[data-link=unlinked] .primary{outline:2px dashed var(--hm-edit);outline-offset:3px}
/* 0.13 indicators: a ring that fills, a coloured border and icon, a LED, a small number. */
.fx-ring{position:absolute;inset:calc(-1 * var(--fw,4px) - 3px);border-radius:50%;background:conic-gradient(var(--fa) calc(var(--p) * 1%),var(--fb) 0);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - var(--fw,4px)),#000 calc(100% - var(--fw,4px) + 1px));mask:radial-gradient(farthest-side,transparent calc(100% - var(--fw,4px)),#000 calc(100% - var(--fw,4px) + 1px));pointer-events:none}
.symbol-body[data-fx-border]{box-shadow:0 0 0 3px var(--fx-border)!important}
.symbol-body[data-fx-icon] ha-icon{color:var(--fx-icon)!important}
.fx-led{position:absolute;top:-1px;left:-1px;width:11px;height:11px;border-radius:50%;background:var(--fc);box-shadow:0 0 0 2px var(--hm-surface),0 0 6px var(--fc);pointer-events:none}
.fx-num{position:absolute;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--hm-ink);color:var(--hm-surface);font-size:10.5px;font-weight:700;line-height:18px;text-align:center;pointer-events:none;font-variant-numeric:tabular-nums}
.fx-num[data-position=tr]{top:-8px;right:-10px}.fx-num[data-position=br]{bottom:-8px;right:-10px}.fx-num[data-position=b]{bottom:-20px;left:50%;transform:translateX(-50%)}

/* 0.15 (mockup v18): no column of spaces; moving around lives on the plan (P4). */
.shell{grid-template-columns:minmax(0,1fr);grid-template-areas:"header" "edit" "workspace" "selection" "status"}
.shell>.rooms{display:none}
/* 0.15 (mockup v18, E1): editing is a thin amber band with words; no frame around the plan (E2). */
.editband{display:flex;align-items:center;gap:6px;padding:5px 10px;background:var(--hm-edit-soft);border-bottom:1px solid color-mix(in srgb,var(--hm-edit) 35%,var(--hm-line));color:var(--hm-edit-ink);font-size:13px;font-weight:500}
.editband>ha-icon{--mdc-icon-size:16px}.editband .grow{flex:1}.editband .edit-title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.editband button{min-height:30px;height:30px;border:0;background:transparent;color:var(--hm-edit-ink);border-radius:8px;padding:4px 10px;font-size:12.5px;font-weight:500;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.editband button:hover:not(:disabled){background:color-mix(in srgb,var(--hm-edit) 14%,transparent)}
.editband button.save{background:var(--hm-edit);color:#fff}.editband button.save:disabled{opacity:.55}
.editband .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.is-editing .editor-wrap{border-top:0;background:none}
.tooltop{position:absolute;left:16px;top:16px;z-index:4;display:flex;gap:8px;align-items:center}
.addbtn{width:40px;height:40px;min-height:40px;border:0;border-radius:12px;background:var(--hm-surface);box-shadow:0 1px 6px rgba(0,0,0,.16);display:grid;place-items:center;cursor:pointer;color:var(--hm-ink);padding:0}
.addbtn:hover{background:color-mix(in srgb,var(--hm-brand) 14%,var(--hm-surface))}.addbtn ha-icon{--mdc-icon-size:20px}
@media(max-width:650px){.editband{padding:4px 6px;gap:2px}.editband button{padding:4px 7px}.editband .edit-title{display:none}.tooltop{left:8px;top:8px}}
/* F3 (mockup v18): an active alert on a symbol: colour by severity, border, halo / shake / blink, and its mark. */
.marker{--al-crit:#C0392B;--al-warn:#D98B1F;--al-info:#3F7FBF}
.marker[data-alert=critical]{--al:var(--al-crit)}.marker[data-alert=warning]{--al:var(--al-warn)}.marker[data-alert=indicator]{--al:var(--al-info)}
.marker[data-alert-border=on]:is([data-alert=critical],[data-alert=warning],[data-alert=indicator]) .primary{box-shadow:0 0 0 3px var(--al),var(--hm-shadow)}
.marker[data-alert-border=off] .primary{box-shadow:var(--hm-shadow)!important}
.marker[data-alert=critical] .primary,.marker[data-alert=critical] .primary ha-icon{color:var(--al)}
.marker .symbol-badge{background:var(--al,var(--hm-alert))}
.marker[data-alert-mark=none] .symbol-badge{display:none}
.marker[data-alert-mark=icon] .symbol-badge{font-size:0;min-width:18px}.marker[data-alert-mark=icon] .symbol-badge::after{content:'!';font-size:11px}
.marker[data-alert-place=nw] .symbol-badge{left:-6px;right:auto}.marker[data-alert-place=n] .symbol-badge{left:50%;right:auto;transform:translateX(-50%)}
.marker[data-alert-place=w] .symbol-badge{top:50%;left:-10px;right:auto;transform:translateY(-50%)}.marker[data-alert-place=e] .symbol-badge{top:50%;right:-10px;transform:translateY(-50%)}
.marker[data-alert-place=sw] .symbol-badge{top:auto;bottom:-6px;left:-6px;right:auto}.marker[data-alert-place=s] .symbol-badge{top:auto;bottom:-8px;left:50%;right:auto;transform:translateX(-50%)}.marker[data-alert-place=se] .symbol-badge{top:auto;bottom:-6px}
.marker[data-sim]:not([data-alert-mark=none]) .primary::after{content:'1';position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 4px;border-radius:10px;background:var(--al);color:#fff;border:2px solid var(--hm-surface);font-size:10px;line-height:14px;font-weight:700;box-sizing:border-box}
.marker[data-sim][data-alert-mark=icon] .primary::after{content:'!'}
@media (prefers-reduced-motion:no-preference){
.marker[data-alert-anim=halo]:is([data-alert=critical],[data-alert=warning],[data-alert=indicator]) .primary::before{content:'';position:absolute;inset:-5px;border-radius:50%;border:2px solid var(--al);animation:hm-halo 1.6s ease-out infinite;pointer-events:none}
.marker[data-alert-anim=shake]:is([data-alert=critical],[data-alert=warning],[data-alert=indicator]) .primary{animation:hm-shake 1.2s ease-in-out infinite}
.marker[data-alert-anim=blink]:is([data-alert=critical],[data-alert=warning],[data-alert=indicator]) .primary{animation:hm-blink 1.1s ease-in-out infinite}
}
@keyframes hm-halo{0%{transform:scale(1);opacity:.8}100%{transform:scale(1.5);opacity:0}}
@keyframes hm-shake{0%,60%,100%{transform:none}10%,30%{transform:rotate(-8deg)}20%,40%{transform:rotate(8deg)}}
@keyframes hm-blink{50%{opacity:.35}}
.modebar{display:flex;gap:2px;padding:3px;border-radius:12px;background:var(--hm-surface);box-shadow:0 1px 6px rgba(0,0,0,.16)}
.modebar .mb{display:inline-flex;align-items:center;gap:5px;height:34px;min-height:34px;padding:0 10px;border:0;border-radius:9px;background:transparent;color:var(--hm-muted);font-size:13px}
.modebar .mb ha-icon{--mdc-icon-size:15px}.modebar .mb[aria-pressed=true]{background:color-mix(in srgb,var(--hm-brand) 16%,var(--hm-surface));color:var(--hm-ink);font-weight:500}
.use-mode .viewport{box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--hm-brand) 45%,transparent)}
.stage-hint{position:absolute;left:16px;bottom:14px;z-index:2;max-width:calc(100% - 180px);font-size:12px;color:var(--hm-muted);background:color-mix(in srgb,var(--hm-surface) 85%,transparent);padding:4px 10px;border-radius:8px;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media(max-width:650px){.stage-hint{display:none}}
`;
