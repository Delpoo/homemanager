# The home document (schemaVersion 1)

This is the written schema of what the new program saves for one home: the plan, its spaces, the
symbols, the panels, the alerts and the home's settings. It is the first piece of stage 2 of the
port of the v24 mockup.

- **Types and checks in the browser:** `src/hm-ui/model/schema.ts` (`HomeDocument`, `LIMITS`,
  `SYMBOL_TYPES`, `validateHome`).
- **The same checks on the server:** `custom_components/homemanager/app_validation.py`
  (`validate_home`). No websocket command uses it yet; `app/home/save` will (stage 3).
- **Fixtures both run over:** `tests/fixtures/app-schema/` and `tests/fixtures/world-demo.json`
  (see [Fixtures and tests](#fixtures-and-tests)).

The mockup is the only source. «Source» columns name the mockup function or constant and its line
in the v24 mockup file `maqueta.html` (written `m:LINE`). The plan's `main:N` references are
`m:N+3525`. Sample names and values in the mockup were only read for their shape; every example
here is invented.

## Contents

1. [Rules for every field](#rules-for-every-field)
2. [One coordinate system](#one-coordinate-system)
3. [Top level](#top-level)
4. [Plan and backgrounds](#plan-and-backgrounds)
5. [Spaces](#spaces)
6. [Symbols](#symbols)
7. [Symbol types](#symbol-types)
8. [Symbols and controls](#symbols-and-controls)
9. [Panels](#panels)
10. [Alerts](#alerts)
11. [Now: starred automations and timer shortcuts](#now-starred-automations-and-timer-shortcuts)
12. [Home settings](#home-settings)
13. [Kept in this browser only](#kept-in-this-browser-only)
14. [Interface state, never saved](#interface-state-never-saved)
15. [From the mockup's names to the document's](#from-the-mockups-names-to-the-documents)
16. [Validation](#validation)
17. [Fixtures and tests](#fixtures-and-tests)
18. [Open questions for stage 2](#open-questions-for-stage-2)

## Rules for every field

- **Every field is required.** A field that may be empty says so (`''`, `null` or `[]`). Only the
  hero block's window fields are optional. A field the schema does not name is a problem
  (`unknown`), so nothing of the interface slips into the home by mistake.
- **Order:** lists keep the order the user sees (spaces in Ajustes, symbols for drawing, blocks
  in a panel). The first entity and the first control of a symbol are its main ones.
- **Text** is counted in characters (Unicode code points), not bytes. A name may not be only
  spaces and may not hold control characters (U+0000–U+001F, U+007F).
- **Whole numbers** may be written `20` or `20.0`; `true` and `false` are never numbers.
- **The home's size** is its compact JSON in UTF-8, as the server measures the current homes
  (`validation.py`): at most `LIMITS.homeBytes` = 3 MiB (`const.py` `MAX_CONFIGURATION_BYTES`). A
  home over it gets that one problem and nothing else is checked.

| Kind of value | Format | Used for |
|---|---|---|
| Id | `^[a-z0-9]+(?:-[a-z0-9]+)*$`, ≤ 64 | the home, backgrounds, spaces, symbols, data items, side pieces, own panels, blocks, alert rules, image scopes |
| Server id | `^[a-z0-9][a-z0-9_-]{0,63}$` (as `rf_model.ID`) | controls, buttons and design pieces, which live on the server |
| Entity id | `^[a-z][a-z0-9_]*\.[a-z0-9_]+$`, ≤ 255 (as `validation.ENTITY`) | entities, readings, sources, sensors |
| Attribute | `^[A-Za-z0-9_]{1,80}$`, or `''` for the main state | readings, state source |
| HA area id | `^[a-z0-9_]{1,64}$`, or `''` | spaces |
| HA device id | `^[A-Za-z0-9_-]{1,64}$` | symbols |
| Icon | `^[a-zA-Z][a-zA-Z0-9]{0,39}$`: a name of the mockup's icon set (`ICONS`, m:3593) | spaces, symbols, data items, blocks |
| Colour | `#RRGGBB` | everything coloured; `''` where «automatic» is allowed |
| HA page path | `/…` without spaces, ≤ 512 | gestures |
| Link | `scheme:…` without spaces, ≤ 2048; never `javascript:`, `data:`, `vbscript:` or `file:` | gestures |

## One coordinate system

The four screens that show the plan (Uso, the Ficha, Controles and the mini plan of Ajustes)
place things the same way, in **shares of the plan**:

- `x` goes from 0 (left edge) to 1 (right edge), `y` from 0 (top) to 1 (bottom), of the plan as
  drawn at rotation 0. Symbol positions and space zones use it. This is how the mockup's
  «Más opciones» shows a position (`posX: 0.31`, steps of 0.01, m:5582 and m:6115) and how
  `src/model/polygon.ts` stores zones today.
- `plan.size` (`w`, `h` in plan pixels) gives the shape and the scale. A length that must not
  stretch with the plan (a side piece's offset `dx`, `dy`, its `w`, `h`) is in plan pixels at
  100 % zoom. The mockup's own pixel positions (`KINDS[k].at`, m:4971; `ROOMS3`, m:7508) become
  shares by dividing by its plan size.
- Zoom is a factor of the whole-house view (Uso's `zk`, 0.6–3, m:7382). The grid of Ajustes
  (fine, normal, coarse: 10, 20 and 50 pixels of its plan, m:3016) only rounds where a symbol is
  dropped; what is saved is still a share.
- A background image is placed over the plan by its own `fit` (below); the image does not move
  what is on the plan.

## Top level

`HomeDocument`. The server keeps the revision beside the document (as `expected_revision` today),
not inside it.

| Field | Type | Limits | Source |
|---|---|---|---|
| `schemaVersion` | `1` | exactly 1; anything else is a `version` problem | PLAN §4.5 |
| `id` | id | | one home of `HOMES19` (m:9399) |
| `name` | text | 1–80 | `HOMES19[].name`, Ajustes › Homes (`AjHomes19`) |
| `plan` | [Plan](#plan-and-backgrounds) | | `SETS0` (m:9303), `AjFondo19` (m:9322) |
| `spaces` | [Space](#spaces)[] | ≤ 100 | `SPACES0` (m:9308) |
| `symbols` | [Symbol](#symbols)[] | ≤ 200, ids unique | `makeInit` (m:5558), one per symbol |
| `panels` | [Panels](#panels) | | `Paneles` (m:8870) |
| `alerts` | [Alerts](#alerts) | | `AjAlerts19` (m:9455), `ALS0` (m:7675), the Ficha's Alerts module |
| `automationsInNow` | entity id[] | ≤ 100, `automation.*`, unique | the star of `AUTO20` (m:9842) |
| `timerShortcuts` | [TimerShortcut](#now-starred-automations-and-timer-shortcuts)[] | ≤ 12 | `QUICK22` (m:9060) |
| `settings` | [Settings](#home-settings) | | Ajustes (m:2437 template, m:2887 state) |

## Plan and backgrounds

`plan`:

| Field | Type | Limits | Source |
|---|---|---|---|
| `size.w`, `size.h` | whole number | 100–20000 plan pixels | the plan's frame in `Uso` (m:7320); the first background sets it |
| `backgrounds` | Background[] | ≤ 24, ids unique | `SETS0` (m:9303) |
| `active` | id or `''` | an id of `backgrounds`; `''` only when there is none | the background marked in use in `AjFondo19` |

Background:

| Field | Type | Limits | Source |
|---|---|---|---|
| `id` | id | unique | `SETS0[].id` |
| `name` | text | 1–60 | `SETS0[].name` |
| `light` | ImageRef or `null` | at least one of `light` and `dark` | `SETS0[].light` |
| `dark` | ImageRef or `null` | | `SETS0[].dark` |
| `fit.scale` | number | 50–200 % | `fit.k`, the size slider of `AjFondo19` |
| `fit.x`, `fit.y` | number | −1…1, shares of the plan | `fit.x`, `fit.y`, dragging the image |
| `fit.rotate` | 0, 90, 180 or 270 | | `fit.r`, the turn button (by 90°) |
| `color` | colour | | `SETS0[].bg`, the colour behind the image |

ImageRef: the image itself is stored by the server, as the images of the current homes
(`images.py`).

| Field | Type | Limits | Source |
|---|---|---|---|
| `scope` | id | | `images.py` scope |
| `sha256` | 64 lowercase hex | | `images.py` |
| `format` | `svg`, `png`, `jpg` | each image ≤ 1 MiB (`images.py`) | upload in `AjFondo19` |
| `w`, `h` | whole number | 1–16384 pixels | the image's own size |

At most 48 different images per home (`images.py` `MAX_IMAGES`).

## Spaces

| Field | Type | Limits | Source |
|---|---|---|---|
| `id` | id | unique | `SPACES0[].id` (m:9308) |
| `name` | text | 1–60 | `SPACES0[].name` |
| `icon` | icon | | `SPACES0[].icon` |
| `zone` | Geom or `null` | 1–8 rings of 3–200 points, each point `[x, y]` in 0…1; outer ring first, then holes (as `polygon.ts`) | `SPACES0[].zone` (yes/no in the mockup); the shape is drawn in stage 3's zone editor |
| `area` | HA area id or `''` | | `SPACES0[].area`, «Áreas de HA» in `AjFondo19` |

A space without a zone still exists (it groups symbols and appears in lists) but has no place on
the plan. Its label is drawn at the middle of its zone.

## Symbols

| Field | Type | Limits | Source |
|---|---|---|---|
| `id` | id | unique | Más opciones › ID (m:6115) |
| `type` | [symbol type](#symbol-types) | | `kind` (`KIND_LIST`, m:3875) |
| `name` | text | 1–80 | `name` (m:5568) |
| `icon` | icon | | `KINDS[k].icon` (m:4971) |
| `space` | id or `''` | a space of the home; `''` = outside every space | `room` (m:5568) |
| `position.x`, `.y` | number | 0…1 | `posX`, `posY` (m:5582) |
| `mobility` | `fixed`, `editable`, `portable` | | `mobility` (m:5582, Más opciones m:6115) |
| `infra` | true/false | | `infra` (m:5568): infrastructure, hidden with that layer |
| `panel` | id or `''` | an own panel of the **same type**; `''` = the type's panel | «Que tenga su propio panel» / «Usar en otro símbolo» in `Paneles` (m:8870) |
| `entities` | entity id[] | ≤ 32, unique; the first is the main one | `device` (m:5571) and the HA links of `links` (`Devices19`, m:9100) |
| `haDevices` | HA device id[] | ≤ 8, unique | the HA device chosen in «Agregar aparato» |
| `controls` | server id[] | ≤ 8, unique; the first is the main one | `via`, `remote`, `links` (m:5578) — see [Symbols and controls](#symbols-and-controls) |
| `standalone` | true/false | when true, `entities`, `haDevices` and `controls` are empty | «No necesita vínculo» (m:5934) |
| `readings` | ReadingRef[] | ≤ 32, unique; each entity is one of `entities` | `readings` checkboxes (m:5571, `Devices19`) |
| `stateSource` | StateSource | | Más opciones › State source (m:6115–6123) |
| `modules` | list of `device`, `indicators`, `rules`, `gestures`, `anim`, `controls` | unique | `mods` (m:5570), `ORDER` (m:5849) |
| `look` | Look | | the Look module (m:5911–5923) |
| `data` | DataItem[] | ≤ 12, ids unique | `data` (m:5560, m:5572, m:5939) |
| `anim` | Anim | | `anim` (m:5579), `ANIM_DEF` (m:5555) |
| `alertLook` | AlertLook | | `alertLook`, `sevColors` (m:5573), m:6064 |
| `gestures.tap`, `.hold` | Gesture | | `tap`/`tapX`, `hold`/`holdX` (m:5575–5577), m:6096 |
| `pieces` | SidePiece[] | ≤ 4, ids unique, one control piece at most once | the side pieces of `PerifStage19` (m:9146) |

ReadingRef: `{ entity, attribute }` — an entity id and an attribute, `''` for the main state.

StateSource (PLAN §5, «Fuente de estado y tipo de lectura»):

| Field | Type | Limits | Source |
|---|---|---|---|
| `entity` | entity id or `''` | required when `readingType` is `reported` | Entity (m:6121), `stateEntity` |
| `attribute` | attribute or `''` | `''` = main state | Attribute, placeholder «Main state» (m:6121), `stateAttr` |
| `readingType` | `reported`, `measured`, `sendOnly` | | Reading type (m:6122), `feedback`: `optimistic`, `measured`, `transmitter` |
| `sensor` | entity id or `''` | required when `measured`: the power sensor | PLAN §5 |
| `threshold` | number | 0–100000 W, default 10 | PLAN §5 |

Look:

| Field | Type | Limits | Source |
|---|---|---|---|
| `scale` | number | 50–250 %, default 100 | Size in the house (m:5911) |
| `roomScale` | number | 50–250 %, default 160 | Size in the space (m:5912) |
| `opacity` | number | 0–100, default 100 | m:5913 |
| `shape` | `''`, `circle`, `pill`, `dot`, `icon` | `''` = the type's shape | `shape` |
| `color` | colour or `''` | `''` = the type's colour | `color`, palettes (m:5921) |
| `style` | `''`, `normal`, `digital`, `retro`, `color`, `glass` | `''` = the style of this browser | `symStyle`, `STYLE_IDS` (m:3720), `StylePick` (m:3758) |

DataItem (a value or a mark drawn on the symbol, m:5560, `SHOW` m:5542):

| Field | Type | Limits | Source |
|---|---|---|---|
| `id` | id | unique on the symbol | `id` |
| `show` | `text`, `badge`, `ring`, `fill`, `border`, `led`, `iconColor` | `ring`, `border`, `fill`, `iconColor` at most once per symbol (`SINGLE20`, m:9625) | `show` |
| `source` | ReadingRef | any entity of the home, not only the symbol's (`DataSrcPick19`, m:9634) | `src` |
| `visible` | true/false | | `visible` |
| `pos` | one of 9 points `nw n ne w c e sw s se` | `c` only for `text` (m:5961) | `pos`, `POS` (m:3671) |
| `icon` | icon or `''` | | `icon` |
| `label` | text | 0–16 | `label` (input `maxLength` 16) |
| `decimals` | `null`, 0, 1, 2 | `null` = as HA gives it | `decimals` (`''`, `'0'`, `'1'`, `'2'`) |
| `unit` | true/false | | `unit` |
| `size` | `s`, `m`, `l` | | `size` |
| `colorMode` | `fixed`, `state`, `ranges` | | `colorMode` |
| `color` | colour | | `color`, `SHOW_DEFAULT` (m:5543) |
| `empty` | colour | the empty part of a ring or fill | `empty` |
| `min`, `max` | number | `min` < `max` | `min`, `max` |
| `width` | `s`, `m`, `l` | ring and border width | `width` |
| `ranges` | `{ from, to, color }`[] | ≤ 8, `from` ≤ `to`; the first that matches wins | `ranges` (m:5826) |
| `states` | map state → colour | ≤ 32, keys 1–64 characters, never `__proto__`, `prototype`, `constructor` | `states`, `STATE_COLORS` (m:5544) |
| `from` | `b`, `t`, `l` | where a fill starts | `from` |
| `invert` | true/false | | `invert` |

Anim:

| Field | Type | Source |
|---|---|---|
| `on` | `none`, `flash`, `ripple`, `soft`, `pop` | `ANIM_ON_` (m:5556), default by type in `ANIM_DEF` (m:5555) |
| `while` | `none`, `glow`, `breathe`, `spin`, `waves`, `blink` | `ANIM_WHILE_` (m:5557) |
| `change` | `pulse`, `none` | `anim.change` |
| `speed` | `s`, `n`, `f` | `anim.speed` |
| `color` | colour or `''` | `anim.color` |

AlertLook (how the symbol shows an active alert):

| Field | Type | Source |
|---|---|---|
| `anim` | `halo`, `shake`, `blink`, `none` | m:6064 |
| `border` | true/false | m:6065 |
| `mark` | `none`, `number`, `icon` | `alertLook.mark` |
| `pos` | one of 9 points | `alertLook.pos` |
| `colors.info`, `.warn`, `.crit` | colour | `sevColors` (m:5573) |

Gesture (what a tap and a long press do, `G_GROUPS` m:5834):

| Field | Type | Limits | Source |
|---|---|---|---|
| `do` | `''` (automatic: the symbol's panel), `@screen`, `@more-info`, `@navigate`, `@url`, `@choose`, `@none`, `@piece` | `@navigate` needs `path`; `@url` needs `url`; `@choose` needs 2–4 options; `@piece` needs `control` (one of the symbol's) and `piece` | `tap`, `hold` |
| `path` | HA page path or `''` | | `tapX.path` |
| `url` | link or `''` | | `tapX.url` |
| `mobile` | link or `''` | the link used on a phone | `tapX.mobile` (m:6103) |
| `fallback` | `''`, `more-info`, `screen`, `panel` | what opens if the link fails | `tapX.fallback` (m:6103) |
| `control`, `piece` | server id or `''` | | «Usar un control»: the mockup stores the piece id in `tap` |
| `options` | `{ label, do, path, url }`[] | ≤ 4; `label` 1–40; `do` one of `''`, `@screen`, `@more-info`, `@navigate`, `@url` (`SIMPLE`, m:5841) | `tapX.options` |

SidePiece (a piece of a control drawn beside the symbol on the plan; `newCtl` `plan` m:4728,
drawn at m:5758–5779, edited in `PerifStage19` m:9146):

| Field | Type | Limits | Source |
|---|---|---|---|
| `id` | id | unique on the symbol | — |
| `control` | server id | one of the symbol's `controls` | the control the piece belongs to |
| `piece` | server id | a piece of that control's design | the piece's `id` |
| `at` | `''` or one of 8 points (no centre) | `''` = free, placed by `dx`, `dy` | `plan.at` |
| `dx`, `dy` | whole number | −2000…2000 plan pixels | `plan.dx`, `plan.dy` (default 0, 62) |
| `form` | token `^[a-z][a-zA-Z0-9]{0,23}$` | a form of the piece's function (`round`, `fader`, `segment`…) | `plan.form` |
| `o` | `h`, `v` | | `plan.o` |
| `size` | `s`, `m`, `l`, `xl` | | `plan.size` |
| `fine` | true/false | | `plan.fine` |
| `w`, `h` | whole number | `w` 24–260, `h` 24–240 | `plan.w`, `plan.h` (resize in the Ficha) |
| `show` | `iconValue`, `value`, `icon`, `name` | | `plan.show` |
| `vis` | `always`, `zoom`, `select` | | `plan.vis` (m:5779) |
| `zoomAt` | whole number | 110–300 %, default 150 | `plan.zoomAt` (m:9176) |
| `corners` | `''`, `square`, `round`, `pill` | | `plan.corners` (m:4159) |
| `relief` | `raised`, `flat`, `outline` | | `plan.relief` |
| `bg`, `fg` | colour or `''` | | `plan.bg`, `plan.fg` |
| `opacity` | whole number | 30–100 | `plan.op` |
| `grow` | true/false | grows with zoom | `plan.grow` |
| `locked` | true/false | | `plan.locked` |
| `style` | `''` or a style | | `plan.style` |

`plan.on` of the mockup is not a field: a piece is beside the symbol when it is in `pieces`.

## Symbol types

The table of PLAN §4.5 as data: `SYMBOL_TYPES` in `schema.ts`. `sheet` is which Ficha opens,
`panel` the panel template, `stage4` marks the templates made in stage 4, `controls` whether a
control is linked from the start.

| Type | Proposed when the HA device has… | Sheet | Panel | Controls |
|---|---|---|---|---|
| `ac` | `climate` | full | `ac` | yes |
| `tv` | `media_player` with class `tv`, or `remote` | full | `tv` (stage 4) | yes |
| `light` | `light` | full | `light` | yes |
| `fan` | `fan` without an air sign | full | `fan` | yes |
| `robot` | `vacuum` | full | `robot` (stage 4) | yes |
| `cover` | `cover` | full | `cover` | yes |
| `purifier` | `fan` plus `air_quality` or a `pm25` sensor | fan's | `purifier` | yes |
| `plant` | `plant`, or a `moisture` sensor | custom | `plant` | no |
| `energy` | a `power` or `energy` sensor | custom | `energy` (stage 4) | no |
| `fridge` | (chosen by hand) | custom | `fridge` (stage 4) | no |
| `door` | `binary_sensor` with class `door`, `window` or `opening` | custom | `door` (stage 4) | no |
| `climate` | a `temperature` or `humidity` sensor | custom | `climate` (stage 4) | no |
| `custom` | anything else (`switch`, `input_boolean`, a `media_player` that is no TV…) | custom («A medida») | generic (stage 4) | when the user links one |

`proposeSymbolType(entities)` applies the table: what is controlled decides first (in the order
above), then what is only read. The user can always change the type.

## Symbols and controls

- **Controls are global and live on the server** (`remotes` today): their buttons, signals and
  design. A symbol only names them in `controls` (server ids); the first is its main control.
  Several symbols may use one control; deleting a symbol never deletes its controls.
- **A control's design** (canvas, pieces, their look and function) is saved with the control,
  not in the home: `canvas`, `tmpl` and each piece's `grid`, `panel`, `g`, `look`, `disp`,
  `cmds`, `seq`, `info`, `sendBy`, `brand` of the mockup (`newCtl`, m:4728; `CONF22`, m:10035;
  `RDES23`, m:10472).
- **The piece ↔ button relation** (`DesignPiece` in `schema.ts`): a piece's `buttons` hold one
  button id per slot, in order (the mockup's `cmds[i]`), `''` for an empty slot; `holdButton` is
  the button sent while held (`g.holdCmd`); `sequence` is a list of `{ button }` and `{ wait }`
  (ms) steps (`seq`). `designButtonIds(design)` lists every button a design uses.
- **Ids stay.** Renaming a button or a piece changes its name only. Button ids of a deleted
  button are never reused (as `retired_buttons` today). Duplicating a control copies its design
  with the same button ids.
- **What the home points at:** side pieces and `@piece` gestures name `control` + `piece`;
  control blocks name `keys` (button ids) of a control; shortcuts and timers name `control` +
  `button`. When a button is deleted the server removes it from the design
  (`remove_layout_button` today) and from the home's references to it.

## Panels

`panels`:

| Field | Type | Limits | Source |
|---|---|---|---|
| `now.followSpace` | true/false | Now shows the space being looked at | «Ahora» panel (`PANEL_KINDS` m:8679) |
| `now.blocks` | Block[] | ≤ 30, ids unique | `Paneles` › Now |
| `types` | map type → `{ blocks }` | keys are symbol types; a missing type uses its template (`template19`, m:8688) | `panels[kind]` in `Paneles` |
| `own` | `{ id, name, type, blocks }`[] | ≤ 60, ids unique, `name` 1–60 | «Que tenga su propio panel» |

Every block (`nb()`, m:8678; catalogue `CATALOG19`, m:8737; drawn by `Block19`, m:8799):

| Field | Type | Limits |
|---|---|---|
| `id` | id | unique in the panel |
| `type` | one of the block types below | |
| `title` | text | 0–60; `''` = the block's own name |
| `size` | `full`, `half` | |
| `show` | true/false | |

And by type:

| Type | Fields | Source |
|---|---|---|
| `hero` | `scene` (`window`, `fan`, `light`, `ac`, `purifier`, `plant`, `tv`, `robot`), `source` and `read` (entity id or `''`); optional for the window: `win` (`roller`, `venetian`, `vertical`, `curtains`, `curtain`, `WIN_TYPES24` m:10530), `winSide` (`l`, `r`), `land` (`garden`, `sky`, `city`), `time` (`auto`, `day`, `sunset`, `night`, `SKY23` m:10503), `fabric` (colour or `''`) | hero editor, `winOf24` (m:10534) |
| `tiles` | `items`: ≤ 12 `{ name 0–40, source entity, sub entity or '' }` | tiles editor |
| `chart` | `source` entity, `period` (`24h`, `7d`, `30d`), `style` (`line`, `bars`), `color` | chart editor |
| `energy` | `source` entity | energy editor |
| `controls` | `symbol` (id or `''`) **or** `control` (server id or `''`), not both; `''` in both = the panel's own symbol (not allowed in Now); `mode` (`full`, `keys`, `one`); `keys` (button ids, ≤ 24, or `null` = all); `names` and `icons` (maps button → text 1–40 / icon); `icon` | `KeysEd22` (m:8999), `FULLHAS22` (m:8984), `DEVKEYS20` (m:8754) |
| `switches` | `items`: ≤ 12 `{ name 0–40, source entity, icon or '' }` | switches editor |
| `alerts` | `scope` (`all`, `warn`, `crit`), `space` (id or `''`), `max` (1–10) | alerts editor |
| `on` | `space` (id or `''`), `allOff` (true/false) | «Prendido ahora» |
| `shortcuts` | `items`: ≤ 12 `{ name 1–40, icon or '', action }`; action `{ do, entity, symbol, control, button }` with `do` `scene` (needs a `scene.*`), `automation` (needs an `automation.*`), `open` (needs `symbol`), `button` (needs `control` and `button`) | `ACTS20` (m:8763) |
| `autos` | `switches` (true/false: show the on/off switch) | `AutosEd22` (m:9051), `b.sw` |
| `timers` | `shortcuts` (TimerShortcut[] ≤ 12, or `null` = the home's), `other` (true/false) | `TimersEd22` (m:9083), `b.quick \|\| QUICK22` |
| `readings` | `symbol` (id or `''` = the panel's), `open` | `Block19` |
| `log` | `symbol` (id or `''`) | `Block19` |

An own panel serves only symbols of its `type` (a symbol's `panel` must match).

## Alerts

Rules are kept for the whole home, each naming its symbol. The Ficha's Alerts module shows the
rules of its symbol; Ajustes › Alerts shows all of them: one list, two doors to it.

| Field | Type | Limits | Source |
|---|---|---|---|
| `general.offline.on` | true/false | | `off` (m:7684) |
| `general.offline.minutes` | whole number | 1–1440, default 10 | `offMin` |
| `general.battery.on` | true/false | | `bat` |
| `general.battery.below` | whole number | 1–100 %, default 15 | `batPct` |
| `phones` | entity-like id[] | ≤ 10, `notify.*`, unique | where `notify` sends (not in the mockup) |
| `rules` | Rule[] | ≤ 300, ids unique | `ALS0` (m:7675), `KINDS[k].alerts` (m:4971) |

Rule:

| Field | Type | Limits | Source |
|---|---|---|---|
| `id` | id | unique | `id` |
| `symbol` | id | a symbol of the home | `dev` |
| `name` | text | 1–80 | `name` |
| `source` | ReadingRef | | `read` / `src` |
| `op` | `>`, `<`, `=`, `!=` | | `op` (`≠` in the mockup) |
| `value` | number or text 1–64 | `>` and `<` need a number | `val` / `value` |
| `minutes` | whole number | 0–1440 | `dur` |
| `severity` | `info`, `warn`, `crit` | | `sev` |
| `notify` | true/false | | `phone` / `notify` |
| `on` | true/false | | `on` |

## Now: starred automations and timer shortcuts

- `automationsInNow`: the automations starred in Automatizaciones (`AUTO20`, m:9842) and shown in
  Now's automations block, by entity id.
- `timerShortcuts`: `{ control, button, minutes }` — after `minutes` (1–1440), press `button` of
  `control`. The home's list (`QUICK22`, m:9060); a timers block may hold its own.

## Home settings

`settings` (Ajustes, template m:2437, state m:2887–2888):

| Field | Type | Limits | Source |
|---|---|---|---|
| `initialView` | `{ space, zoom }` or `null` | `space`: id or `''` (whole house); `zoom` 0.6–3; `null` = whole house at 1 | «Vista inicial» for everyone (`initial`, m:2575) |
| `size.grow` | true/false | symbols grow when zooming in | `sizesOn` (m:2564, m:3023) |
| `size.whole` | number | 50–250 % | `house` |
| `size.space` | number | 50–250 % | `roomV` |
| `size.min`, `size.max` | number | 50–250 %, `min` ≤ `max` | `min`, `max` |
| `palette` | colour[] | ≤ 24, unique (case ignored) | «Mi paleta», `mine` (m:5569, m:5921) |

## Kept in this browser only

Saved in `localStorage`, never in the home (`BrowserLook` and `BROWSER_KEYS` in `schema.ts`):

| Key | What | Source |
|---|---|---|
| `hm.app.look` | Appearance, «Sólo en este navegador» (m:2918): `theme` (`auto`, `light`, `dark`), `style` (a style id), `anim` (`all`, `alerts`, `none`), `layers`, `layersOff` (map layer → hidden), `link` (`unlinked`, `always`, `never`), `grid` (`none`, `fine`, `normal`, `coarse`) | `GS` (m:3739), Ajustes state `theme`, `layers`, `layerOff`, `showLink`, `grid` (m:2887) |
| `hm.app.view.<homeId>` | the initial view «Sólo en este equipo» (m:2944): same shape as `settings.initialView`; wins over it | `local` (m:2888) |

## Interface state, never saved

Everything else of the mockup's state is the interface's and is rebuilt when a screen opens.
From `makeInit` (m:5558):

| Mockup field | What it is |
|---|---|
| `use`, `symSel`, `useView` | which screen and what is selected |
| `toast`, `help`, `flash`, `ask` | notices, help bubbles, highlights, questions |
| `open`, `colOpen`, `palette` | which sections and pickers are open; the palette tab |
| `undo`, `ctlUndo`, `dundo`, `dredo` | undo and redo |
| `picking`, `addingData`, `adding`, `gPick` | an addition or a pick in progress |
| `test`, `simulate` | test values and simulated alerts |
| `devOn`, `ctlVal` | the device's live state, from HA or simulated |
| `fixedOk` | the answer to «move a fixed symbol?» |
| `dsel`, `dtab`, `dmode`, `cpview`, `cpRemote` | the design editor's selection, tab, mode and view |
| `alerts[].open`, `data[].open` | an expanded row |

Also interface: Controles' `cpStack`, `cpFrom`, `cpLearn`, `ptab`, `planAdd`, `addDev`,
`devPick`, `map` and the design editor's `dask`, `dnew`, `dleave`, `dlearn`, `dlearnOpen`,
`dsnap`, `dcat`, `dcatFor`, `dctl`, `ddone`, `dstep`, `dhelp`, `dtoast`.

Saved with the control, not with the home: `controls` (the pieces), `canvas`, `tmpl`.

## From the mockup's names to the document's

| Mockup (`makeInit`) | Document |
|---|---|
| `kind` | `type` |
| `room` | `space` |
| `posX`, `posY` | `position.x`, `.y` |
| `scale`, `roomScale`, `opacity`, `shape`, `color`, `symStyle` | `look.*` (`symStyle` → `look.style`) |
| `mods` | `modules` |
| `device` | `entities[0]` |
| `via`, `remote`, `links` | `controls`, `entities`, `haDevices` |
| `readings` (map key → shown) | `readings` (list of what is shown) |
| `data[].src` | `data[].source` |
| `data[].decimals` `''`/`'0'`… | `null`/`0`… |
| `alertLook.halo` | dropped (`alertLook.anim` replaced it) |
| `sevColors` | `alertLook.colors` |
| `alerts` | `alerts.rules` with `symbol` |
| `tap` + `tapX`, `hold` + `holdX` | `gestures.tap`, `gestures.hold`; a piece id in `tap` → `do: '@piece'` |
| `tapX.fbPath` | dropped (unused in the mockup) |
| `stateEntity`, `stateAttr`, `feedback` | `stateSource.entity`, `.attribute`, `.readingType` (`optimistic` → `reported`, `transmitter` → `sendOnly`) |
| `mine` | `settings.palette` |
| controls' `plan` | `pieces[]` (`op` → `opacity`) |
| `SETS0[].fit.k`, `.r`, `.bg` | `fit.scale`, `fit.rotate`, `color` |
| `SETS0[].furn`, `HOMES19[].furn` | dropped (a drawing of the mockup) |

## Validation

`validateHome(doc)` (TS) and `validate_home(doc)` (Python) return a list of problems and never
throw. Each problem is `{ path, code, message }`:

- `path` names the field: `symbols[3].position.x`, `panels.types.ac.blocks[0].scene`,
  `symbols[0].data[1].states.dry`. `''` is the whole document.
- `code` is one of `type`, `required`, `unknown`, `range`, `length`, `pattern`, `enum`,
  `duplicate`, `reference`, `rule`, `version`, `size`.
- `message` is English for logs; the interface words its own message from `code`.

Each field gives at most one problem of its own; a list or object that has the wrong type is not
looked into. References are checked inside the home (spaces, symbols, own panels, backgrounds,
a symbol's own controls). That a control, button or piece exists on the server is checked by the
save command in stage 3, which has the controls at hand.

## Fixtures and tests

| File | What |
|---|---|
| `tests/fixtures/app-schema/valid/minimal.json` | the smallest valid home |
| `tests/fixtures/app-schema/valid/size.json` | 25 spaces, 40 symbols (6 data items each, 2 side pieces on those with a control), 10 own panels: about 180 KB, well under 3 MiB; built by `make.mjs` |
| `tests/fixtures/world-demo.json` | an invented demo home: 6 spaces, 2 backgrounds, two symbols of each full type and one of each other type, every block type, 2 own panels, 4 alert rules |
| `tests/fixtures/app-schema/cases.json` | edits to those homes, each with the exact problems (path and code) it must give; a case with none must stay valid |
| `tests/fixtures/app-schema/limits.json` | `LIMITS` and every list of allowed values, read by both test suites |
| `tests/fixtures/app-schema/make.mjs` | builders with the defaults of a new symbol, block and home; `node tests/fixtures/app-schema/make.mjs` rewrites `size.json` |

`tests/model/app-schema.test.mjs` (Node, part of `npm test`) and
`tests/integration/test_app_validation.py` (pytest) run both validators over every fixture and
expect the same problems.

## Open questions for stage 2

Choices made here where the mockup or the plan leaves room. Each is easy to change while no home
is saved in this format.

1. **Background fit.** The mockup keeps `fit {k, x, y, r}` in pixels of its preview. The
   document keeps the scale in %, the offset in shares of the plan (−1…1) and quarter turns.
   Check against `AjFondo19` when it is ported.
2. **Image size in the reference.** `ImageRef.w`, `h` hold the image's own pixels so the
   interface knows its shape before loading it. `images.py` keeps a `box` for the current homes;
   stage 3 may take it from there instead.
3. **Plan size.** `plan.size` is set when the first background is uploaded (its shape) and
   kept when backgrounds change. Whether the user can change it by hand is open.
4. **Space labels.** The mockup places each space's label (`ROOMS3`); the document draws it at
   the middle of the zone. Add `label {x, y}` if stage 3 needs to move it.
5. **Spaces and HA areas.** One area per space, and two spaces may share an area; nothing checks
   that the area exists in HA.
6. **Starred automations by entity id.** Renaming an automation's entity id in HA loses the
   star. The automation's own id (`attributes.id`) would survive it but not every automation
   has one.
7. **Timer shortcuts name a control**, not a symbol (the mockup's `dev`): a timer keeps working
   when the symbol is deleted, and a symbol with two controls has no doubt about which one.
8. **Where alerts notify.** The mockup has «notify» per rule but no place that picks the phones;
   `alerts.phones` (notify services) is the home's list, used by every rule with `notify`.
9. **Rule sources** may name any entity; the Ficha offers the symbol's readings first. Whether a
   rule must use one of its symbol's readings is open.
10. **Modules are saved per symbol** (`mods`): removing a module of the Ficha hides it for that
    symbol only.
11. **Block titles:** `''` shows the block's own name; templates leave every title empty.
12. **Type panels:** a type with no entry in `panels.types` uses its template; «Volver a como
    venía» removes the entry.
13. **Own panels that no symbol uses** are kept (the user may link one again); they could be
    removed when the last symbol stops using them.
14. **An own panel serves one type.** «Usar en otro símbolo» only offers symbols of the same
    type, and the validator checks it.
15. **Hero scenes for the new types** (`energy`, `fridge`, `door`, `climate`, `custom`) do not
    exist yet; stage 4 adds them to `SCENES`.
16. **Side piece forms** are checked by shape only; the list of forms per function comes with
    the design editor (stage 5).
17. **A side piece or `@piece` gesture whose piece is deleted** from the design: the server could
    remove it (as for buttons) or the interface could show a gap. Decide in stage 5.
18. **The design's full schema** (`DesignPiece` look fields, canvas) is left to stage 5; only
    the fields that name buttons are typed here.
19. **Limits of my choosing:** 200 symbols, 100 spaces, 24 backgrounds, 60 own panels, 30
    blocks per panel, 12 items per block, 300 rules, 12 data items and 4 side pieces per symbol.
    Only 3 MiB, 48 images and 16384 px come from the server's code.
20. **Icons** are checked by the shape of the name, not against the icon set (the set lives in
    the generated parts).
21. **Several homes** (`HOMES19`): one document per home. Which home is active and the list of
    homes is the server's, outside the documents.
22. **`world-demo.json` is a plain home.** The demo mode may need HA states and controls beside
    it; that wrapper is for stage 3 to choose.
23. **Size settings:** `size.whole` and `size.space` are the home-wide sizes; a symbol's
    `look.scale` and `look.roomScale` multiply them. The mockup has both and does not say how
    they combine.
24. **One centred text:** only `text` items may sit at `c`; if two do, the first is drawn (as
    the mockup does). The validator allows it.
25. **The size the browser measures** (`homeBytes`) and the server's agree on every fixture, but
    may differ by a few bytes on numbers JavaScript writes differently (`1.0` → `1`); the
    server's measure decides.
