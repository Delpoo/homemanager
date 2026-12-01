# 0.15 · the approved mockup (v18) in the app

The owner approved mockup v18 on 2026-11-26 («publica todo, quiero que ya quede todo andando así pruebo»).
Rules: the app is the mockup (styles, options, buttons, functions); nothing old next to the new; no migrations
(the owner reconfigures); every function tested for real. One version at the end.

Branch `claude/maqueta-app` (from beta.9, PR #125 not merged yet).

## Everyday use (screen 2)

| Item | What | State |
|---|---|---|
| P1 | No activity bar on top | done |
| P2 | No light/dark button on top (Settings › Appearance) | done |
| P3 | No full-screen button | done |
| P13 | ⚠ N pill next to the clock, orange or red; leads to Now's alerts | done |
| P4 | ⌂ ‹ name › top left; tap a space's name on the plan | done |
| P15 | Alerts per space: on the name on the plan and in ⌂ ‹ › | done |
| P5 | + and − bottom right | done |
| P6 | Layers button: Controls, Sensors, Energy, Infrastructure (infra off) | done |
| P8 | Now panel as cards (alerts, climate, energy, on now, shortcuts) | done |
| P9 | Tap opens the device's screen | done |
| P10 | Hold opens its Control tab (the designed full control) | done |
| P14 | Today's activity, Diagnostics folded, Open in HA | done |
| — | ⓘ «What each part is» map of the selected symbol | done (beta.2) |
| P11 | Pieces beside the symbol: each one says when it is seen (always, zoomed in, or when its symbol is tapped) | done (beta.2) |
| v16 | Space names with climate when its sensor is not in view | done |
| v18 | «It won't arrive today: Athom offline» when a piece's emitter is offline | done (RF) |

## Editing the plan and the symbol's sheet (screen 1)

| Item | What | State |
|---|---|---|
| E1 | Thin amber band «✎ Editing the plan» Undo · Redo · Discard · Save | done |
| E2 | No frame around the plan | done |
| E3 | Redo | done |
| E4 | Trash next to ✕ in the sheet, asks first | done |
| E5 | No bottom bar in the sheet | done |
| E6 | + next to Edit/Use opens «Add device» (HA devices by space, search, or unlinked) | done |
| E7 | New space lives in Settings › Plan and spaces | check |
| — | Edit · Use switch while editing | done |
| F1 | Look as a module: size, size per space, opacity, shape, style, colour button | done |
| A4 | Five styles (no Futuristic) | done |
| F2 | Indicators: «Data on the symbol» list | done (beta.2) |
| F3 | Alerts in the sheet: look (animation, border, mark, place, colour by severity, simulate) + the symbol's alerts, each able to notify a phone (a Home Assistant automation written on save) | done (beta.3) |
| F4 | Gestures grouped (Open · Go to · Others · Use a control), no advanced panel | done |
| — | Animations module (on, while on, colour, value change, speed) | done (beta.2) |
| F5 | Controls: «Sends via» 3 icons, learned control, full control card, On the plan (form, orientation, size, place, shows, visible, style, corners, relief, colours, opacity, grows, locked; up to 4) | done (beta.2) |
| — | Home Assistant full control: designed in the control editor (Classic, Modern, Advanced), its pieces on the plan; replaces the old «Home Assistant buttons» | done (beta.2) |
| — | More options as a module (ID, mobility, position, state source) | done (beta.2) |
| F6 | No Advanced panel module | done |
| P12 | No old «Beside the symbol» shortcuts | done |
| F7 | No explanation paragraphs; help behind «?» in every module | done (beta.2) |
| v17 | «Connection» part: what it reads/sends and how it is today | done |

## Settings (screen 5)

| Item | What | State |
|---|---|---|
| A1 | Plan and spaces as the mockup | done |
| A3 | Now panel: blocks up, down, adjust, remove, add 8 types, automatic | done |
| A5 | Appearance with icons in rows and Animations: All / Alerts only / None | done |
| A6 | Initial view card with 4 icons | done |
| A7 | Alerts of the whole home | done (no phone notice: not supported yet) |
| A8 | Automations in four steps | done (list) |
| P7 | No «Plan alternative» menu over the plan | done |
| A2, A9–A13 | Stay as today, working | keep |

## Controls (screens 3 and 4)

| Item | What | State |
|---|---|---|
| C1 | A learned control's page with named buttons and learned buttons list | done (RF and IR, beta.2) |
| C2 | In Home Assistant (fan/light HA sees) | pending |
| C3 | Emitter and settings | pending |
| C4 | History per button | check |
| C5 | Send per button | check |
| C6 | Learn inside the control's page | check |
| C7 | AC with full state: Send state, favourite, last state | check |
| C8 | My libraries, recognise, included library | check |
| C9 | Timers page | check |
| C10 | Devices with test, favourite, microphones | check |
| C11 | New remote step 1: only the type (with Robot) | check |

## Phone and checks

- Plan on top, panel below on every screen (≤650 px), no horizontal scroll at 400 px.
- HA dark with HomeManager light; the five styles; English with the owner's account.

## Left for 0.15.0-beta.2

- F2 «Data on the symbol» list (today: the 0.13 indicators and values editors, inside their module).
- Animations module of the sheet.
- ⓘ «Parts of the symbol» map on the plan.
- The IR remote page with the same layout as the RF one (C1), «In Home Assistant» and «Emitter and settings» restyled (C2, C3).
- «Notify the phone» for alerts (needs Home Assistant notifications from the integration).

## Kept from before (not in the mockup, kept so no function is lost)

- A symbol whose only function is its action shows «Run action» on its screen (a tap opens the screen now).
- Whole-home alerts: each symbol can leave them (its alerts module, and «Symbols covered» in Settings › Alerts); «Highlight on detection» stays.
- A learned button's name and icon are edited in «Emitter and settings».
- In edit mode, a space's name on the plan opens its settings.

## Beta.2 (audit with the owner's account)

- Symbols on the plan drawn as the mockup (white circle, thin-line icon, ring, number inside, LED, fill, glow, text under it); each kind starts with the mockup's look; «Offline» with dashes.
- The mockup's line icons across the whole app (`hm-icon`); Home Assistant draws only icons with no match.
- Nothing old on the plan: no «not linked» dots outside editing, no old value pills, no pinned shortcuts, no grouping.
- Phone: the whole home shows only its spaces (name, climate, alerts); tapping one zooms in.
- Home status offers to remove settings left by older versions.
- Live updates coalesced (at most ~3 per second, only when something shown changed); a symbol's screen reads only its device.
- Still pending: «Notify the phone» for alerts (needs Home Assistant to send it, not the card).
