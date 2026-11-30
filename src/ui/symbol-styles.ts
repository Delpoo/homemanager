/** 0.15 (mockup v18): a symbol as the plan draws it; the sheet's preview uses the same rules. */
export const symbolStyles = `
/* 0.15 · symbols as the mockup (v18): a white circle with a thin-line icon; around it a ring that
   fills, a small light, a fill for a curtain, a glow for a light that is on and a short text under it. */
.marker{width:44px;height:44px}
.marker .primary{width:44px;height:44px;min-height:44px;padding:0;border:0;border-radius:50%;background:transparent;box-shadow:none;display:block;position:relative;overflow:visible;color:var(--hm-ink);transform:scale(calc(var(--hm-symbol-scale,1) * var(--hm-sz,1)))}
.marker.size-s{--hm-sz:.85}.marker.size-l{--hm-sz:1.25}
.marker .usym-ring{position:absolute;inset:2px;border-radius:50%;padding:4px;display:grid;place-items:center;box-sizing:border-box}
.marker .usym-ring[data-border]{box-shadow:inset 0 0 0 3px var(--fx-border)}
.marker .symbol-body{width:32px;height:32px;border-radius:50%;background:var(--hm-surface);box-shadow:0 1px 4px rgba(0,0,0,.25);display:grid;place-items:center;position:relative;overflow:hidden;color:var(--hm-ink)}
.marker .symbol-body>svg,.marker .symbol-body>hm-icon,.marker .symbol-body>.cnum{position:relative;z-index:1}
.marker .symbol-body hm-icon{--mdc-icon-size:17px;color:inherit}
.marker[data-off] .symbol-body{color:#9AA59F}
.marker[data-icon-color] .symbol-body{color:var(--fx-icon)}
.marker .cnum{font-size:11px;font-weight:700;color:var(--hm-ink);font-variant-numeric:tabular-nums;line-height:1;white-space:nowrap}
.marker .cnum.warm{color:#B8650F}
.marker .cfill{position:absolute;left:0;right:0;top:0;background:rgba(111,133,151,.30);pointer-events:none}
.marker .uled{position:absolute;top:1px;right:1px;width:13px;height:13px;border-radius:50%;border:2px solid var(--hm-surface);box-sizing:border-box;font-size:8px;font-style:normal;font-weight:700;color:#fff;display:grid;place-items:center;line-height:1}
.marker .cdock{position:absolute;left:-1px;top:28px;width:16px;height:16px;border-radius:50%;background:var(--hm-surface);box-shadow:0 1px 3px rgba(0,0,0,.25);display:grid;place-items:center;color:#3F8F5F;font-style:normal}
.marker .utag{position:absolute;top:calc(100% - 1px);left:50%;transform:translateX(-50%);font-size:11px;font-weight:500;line-height:1.35;padding:1px 7px;border-radius:7px;background:var(--hm-surface);color:var(--hm-ink);box-shadow:0 1px 3px rgba(0,0,0,.2);white-space:nowrap;font-variant-numeric:tabular-nums;pointer-events:none}
.marker .utag.side{top:50%;left:calc(100% + 1px);transform:translateY(-50%)}
.marker[data-glow] .symbol-body{box-shadow:0 0 0 5px rgba(255,214,120,.45),0 0 16px 6px rgba(255,200,90,.4)}
.symbol-badge{position:absolute;top:0;left:0;min-width:15px;height:15px;padding:0 3px;border-radius:8px;background:var(--hm-warn);color:#fff;border:2px solid var(--hm-surface);font-size:9px;line-height:11px;font-weight:700;font-style:normal;text-align:center;box-sizing:content-box;z-index:2}
.marker.selected .primary{box-shadow:none}.marker.selected .symbol-body{box-shadow:0 0 0 3px var(--hm-brand),0 1px 4px rgba(0,0,0,.25)}
.marker[data-alert=critical] .symbol-body{color:var(--al)}
.marker .symbol-link{right:2px;bottom:auto;top:29px;width:8px;height:8px;box-shadow:0 0 0 1.5px var(--hm-surface)}
.marker[data-small]{width:20px;height:20px}
.marker[data-small] .primary{width:20px;height:20px;min-height:20px}
.marker[data-small] .symbol-body{width:20px;height:20px;color:#6B7A72;box-shadow:0 1px 3px rgba(0,0,0,.25)}
.marker[data-small] .uled{width:7px;height:7px;border-width:1.5px}
.marker[data-small][data-offline] .symbol-body{box-shadow:0 0 0 2px #C0392B,0 1px 3px rgba(0,0,0,.25);color:#A3291E}
.marker[data-shape=icon] .symbol-body{background:transparent;box-shadow:none}
.marker[data-shape=pill] .symbol-body{width:auto;min-width:44px;border-radius:16px;padding:0 8px}
.marker[data-opacity] .symbol-body{background:color-mix(in srgb,var(--hm-surface) var(--hm-symbol-opacity),transparent)}
.marker[data-scaled] .primary{transform:scale(calc(var(--hm-symbol-scale,1) * var(--hm-sz,1)))}
.marker .fbadge{position:absolute;top:-3px;right:-6px;min-width:15px;height:15px;padding:0 3px;border-radius:8px;color:#fff;border:2px solid var(--hm-surface);font-size:9px;line-height:11px;font-weight:700;font-style:normal;text-align:center;box-sizing:content-box;z-index:2}
.marker:has(.uled) .fbadge{top:auto;bottom:-3px}

.marker{--anim-c:var(--hm-brand);--anim-k:1}
.marker[data-anim-speed=s]{--anim-k:1.6}.marker[data-anim-speed=f]{--anim-k:.6}
@media (prefers-reduced-motion:no-preference){
.marker[data-anim-while=glow] .symbol-body{animation:hm-glow calc(2.4s * var(--anim-k)) ease-in-out infinite}
.marker[data-anim-while=breathe] .usym-ring{animation:hm-breathe calc(3s * var(--anim-k)) ease-in-out infinite}
.marker[data-anim-while=spin] .symbol-body>svg{animation:hm-spin calc(2.2s * var(--anim-k)) linear infinite}
.marker[data-anim-while=waves] .usym-ring::after{content:'';position:absolute;inset:0;border-radius:50%;border:2px solid var(--anim-c);animation:hm-wave calc(2s * var(--anim-k)) ease-out infinite;pointer-events:none}
.marker[data-anim-while=blink] .symbol-body{animation:hm-blink2 calc(1.4s * var(--anim-k)) ease-in-out infinite}
.marker[data-anim-on=flash] .symbol-body{animation:hm-flash calc(.7s * var(--anim-k)) ease-out 1}
.marker[data-anim-on=ripple] .usym-ring::before{content:'';position:absolute;inset:0;border-radius:50%;border:3px solid var(--anim-c);animation:hm-ripple calc(.9s * var(--anim-k)) ease-out 1;pointer-events:none}
.marker[data-anim-on=soft] .symbol-body{animation:hm-soft calc(.9s * var(--anim-k)) ease-out 1}
.marker[data-anim-on=pop] .usym-ring{animation:hm-pop calc(.5s * var(--anim-k)) cubic-bezier(.3,1.6,.5,1) 1}
.marker[data-pulse] .utag,.marker[data-pulse] .cnum{animation:hm-pulse .6s ease-out 1}
}
@keyframes hm-glow{50%{box-shadow:0 0 0 5px color-mix(in srgb,var(--anim-c) 30%,transparent),0 0 16px 6px color-mix(in srgb,var(--anim-c) 35%,transparent)}}
@keyframes hm-breathe{50%{scale:1.08}}
@keyframes hm-spin{to{rotate:360deg}}
@keyframes hm-wave{0%{scale:1;opacity:.7}100%{scale:1.6;opacity:0}}
@keyframes hm-blink2{50%{opacity:.45}}
@keyframes hm-flash{40%{box-shadow:0 0 0 8px color-mix(in srgb,var(--anim-c) 50%,transparent)}}
@keyframes hm-ripple{0%{scale:1;opacity:.8}100%{scale:1.9;opacity:0}}
@keyframes hm-soft{0%{opacity:.3}100%{opacity:1}}
@keyframes hm-pop{0%{scale:.7}100%{scale:1}}
@keyframes hm-pulse{40%{scale:1.18}}

/* 0.15 (mockup v18): the symbols take the general style. */
.shell[data-cstyle=digital] .marker .symbol-body{background:#0B1012;color:#7DF9EA;box-shadow:0 0 0 1.5px #3FE0D0,0 0 10px rgba(63,224,208,.4);border-radius:10px}
.shell[data-cstyle=digital] .marker[data-off] .symbol-body{color:#4FB8AE}
.shell[data-cstyle=digital] .marker .cnum{color:#7DF9EA;font-family:'Share Tech Mono',ui-monospace,monospace}
.shell[data-cstyle=retro] .marker .symbol-body{background:#EFE5CC;color:#4A3524;box-shadow:0 3px 0 #A8956C;border:1.5px solid #8C6E4A}
.shell[data-cstyle=color] .marker .symbol-body{--uc:#5B8DEF;background:var(--uc);color:#fff}
.shell[data-cstyle=color] .marker[data-kind=ac] .symbol-body{--uc:#5B8DEF}
.shell[data-cstyle=color] .marker[data-kind=tv] .symbol-body{--uc:#8E6FD8}
.shell[data-cstyle=color] .marker[data-kind=light] .symbol-body{--uc:#F2A93B}
.shell[data-cstyle=color] .marker:is([data-kind=fan],[data-kind=purifier]) .symbol-body{--uc:#2FB5A5}
.shell[data-cstyle=color] .marker[data-kind=robot] .symbol-body{--uc:#45A86E}
.shell[data-cstyle=color] .marker[data-kind=cover] .symbol-body{--uc:#F07A57}
.shell[data-cstyle=color] .marker .cnum,.shell[data-cstyle=color] .marker .cnum.warm{color:#fff}
.shell[data-cstyle=glass] .marker .symbol-body{background:rgba(255,255,255,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.95);box-shadow:0 4px 14px rgba(40,60,90,.2)}
`;
