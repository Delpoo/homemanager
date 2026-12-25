# The home document (schemaVersion 1)

This is the written schema of what the new program saves for one home: the plan, its spaces, the
symbols, the panels, the alerts and the home's settings. It is the first piece of stage 2 of the
port of the v24 mockup.

- **Types and checks in the browser:** `src/hm-ui/model/schema.ts` (`HomeDocument`, `LIMITS`,
  `SYMBOL_TYPES`, `FIELD_DEFAULTS`, `TYPE_KEYS`, `FULL_KEYS`, `withDefaults`, `normalizeHome`,
  `validateHome`, `resolveKey`).
- **The same checks on the server:** `custom_components/homemanager/app_validation.py`
  (`FIELD_DEFAULTS`, `TYPE_KEYS`, `with_defaults`, `normalize_home`, `validate_home`). `app/home/save`
  uses it ([app-home.md](app-home.md): the commands, the revision, the version check and the images).
- **Fixtures both run over:** `tests/fixtures/app-schema/`, `tests/fixtures/world-demo.json` and,
  for the demo's Home Assistant, `tests/fixtures/world-demo-ha.json` (see
  [Fixtures and tests](#fixtures-and-tests)).

The mockup is the only source. «Source» columns name the mockup function or constant and its line
in the v24 mockup file `maqueta.html` (written `m:LINE`). The plan's `main:N` references are
`m:N+3525`. Sample names and values in the mockup were only read for their shape; every example
here is invented.

## Contents

1. [Rules for every field](#rules-for-every-field)
2. [How the document grows](#how-the-document-grows)
3. [One coordinate system](#one-coordinate-system)
4. [Top level](#top-level)
5. [Plan and backgrounds](#plan-and-backgrounds)
6. [Spaces](#spaces)
7. [Symbols](#symbols)
8. [Symbol types](#symbol-types)
9. [Symbols and controls](#symbols-and-controls)
10. [Readings, sources and keys: one panel for many symbols](#readings-sources-and-keys-one-panel-for-many-symbols)
11. [Panels](#panels)
12. [Alerts](#alerts)
13. [Now: starred automations](#now-starred-automations)
14. [Home settings](#home-settings)
15. [Kept in this browser only](#kept-in-this-browser-only)
16. [Interface state, never saved](#interface-state-never-saved)
17. [From the mockup's names to the document's](#from-the-mockups-names-to-the-documents)
18. [Validation](#validation)
19. [Fixtures and tests](#fixtures-and-tests)
20. [Decided](#decided)
21. [Open questions for stage 3](#open-questions-for-stage-3)
22. [What the interface adds in later stages](#what-the-interface-adds-in-later-stages)

## Rules for every field

- **Every field is required** in a home that is checked. A field that may be empty says so (`''`,
  `null` or `[]`). A stored home may lack only the fields of `FIELD_DEFAULTS`, which
  `withDefaults` fills before the check ([How the document grows](#how-the-document-grows)). A
  field the schema does not name is a problem (`unknown`), so nothing of the interface slips into
  the home by mistake.
- **Order:** lists keep the order the user sees (spaces in Ajustes, symbols for drawing, blocks
  in a panel). The first entity and the first control of a symbol are its main ones.
- **Text** is counted in characters (Unicode code points), not bytes. A text that must not be
  empty must also show something: one made only of spaces of any width, zero-width or filler
  characters (U+00A0, U+3000, U+200B, U+3164…), the word joiner and invisible operators
  (U+2060–U+2065), the left-to-right and right-to-left marks (U+200E, U+200F), variation
  selectors (U+180B–U+180F, U+FE00–U+FE0F), the whole tag block (U+E0000–U+E0FFF: tags, language
  tags and the variation selectors U+E0100–U+E01EF), shorthand format controls (U+1BCA0–U+1BCA3)
  or musical formatting characters (U+1D173–U+1D17A) is too short (`length`). No
  text may hold control characters (U+0000–U+001F, U+007F–U+009F), line or paragraph separators
  (U+2028, U+2029), direction overrides and format marks (U+061C, U+202A–U+202E, U+2066–U+206F,
  U+FFF9–U+FFFB) or half of a UTF-16 pair on its own (U+D800–U+DFFF, which HA's JSON refuses)
  (`pattern`). Links and page paths hold none of these either, nor a space of any width (U+0020,
  U+00A0, U+1680, U+2000–U+200A, U+202F, U+205F, U+3000), a soft hyphen (U+00AD), a Mongolian
  vowel separator (U+180E), a zero-width space (U+200B), a word joiner or invisible operator
  (U+2060–U+2064), a direction mark (U+200E, U+200F), a byte-order mark (U+FEFF) or a tag character
  (U+E0000–U+E007F): nothing that hides or reorders what a link says (`pattern`). U+200E and
  U+200F are fine inside a text (Hebrew and Arabic
  names use them), as are emoji joined by U+200D, flags made with tag characters and a variation
  selector after what it changes («❤️»). Names are cut by characters, never inside an emoji: where
  the interface shortens a name (an automatic shortcut name), it cuts between whole characters as
  the screen shows them (`Intl.Segmenter`).
- **A name left empty** (`''`) shows its default name, in the viewer's language: a block's title, a
  key's name, a tile's, switch's or shortcut's name and a «Elegir» option's label take the name the
  template or the product gives (both written in two languages, `template19` m:8688–8735,
  `DEVKEYS20` m:8754), else the reading's or the entity's name. The home keeps `''`, so a panel
  saved in one language still shows the other (`keyNm22` m:8991, `editItems` m:8894).
- **Numbers** are finite and, where the field has no range of its own (data `min`/`max`, colour
  ranges, a rule's value, a service value), within ±1 000 000 000 (`LIMITS.numberMax`), so
  JavaScript and Python read the same number.
- **Whole numbers** may be written `20` or `20.0`; `true` and `false` are never numbers.
- **Minutes** are whole numbers: a rule waits 0–1440, «Un aparato deja de responder» and timers
  1–1440.
- **The home's size** is its compact JSON in UTF-8, as the server measures the current homes
  (`validation.py`): at most `LIMITS.homeBytes` = 3 MiB (`const.py` `MAX_CONFIGURATION_BYTES`). A
  home over it gets that one problem and nothing else is checked. The server's measure decides;
  the browser's `homeBytes` may differ by a few bytes and warns at about 95 %.

| Kind of value | Format | Used for |
|---|---|---|
| Id | `^[a-z0-9]+(?:-[a-z0-9]+)*$`, ≤ 64 | the home, backgrounds, spaces, data items, side pieces, own panels, blocks, alert rules, image scopes |
| Symbol id | `^[a-z0-9][a-z0-9_-]{0,63}$`: lowercase letters, digits, `_` and `-` | symbols ([Symbols](#symbols)) |
| Server id | `^[a-z0-9][a-z0-9_-]{0,63}$` (as `rf_model.ID`) | buttons and design pieces, which live on the server; a button's id is a slug of its name (`Temp up` → `temp-up`, `rf_model.slug`) |
| Control id | `^(rf\|ir\|hm):[a-z0-9][a-z0-9_-]{0,63}$`: the control's source and its id, as `controls.py` names them (`rf:`, `ir:` today's remotes, `hm:` HomeManager's own) | a symbol's `controls`, side pieces, `@piece` gestures, control blocks |
| Reading id | `^[a-z][a-z0-9_]{0,39}$` | a symbol's readings ([Readings, sources and keys](#readings-sources-and-keys-one-panel-for-many-symbols)) |
| Key | `^[a-z][a-z0-9_]{0,31}$`, one of its type's keys (`TYPE_KEYS`) | an action of a symbol: `power`, `off`, `open`… ([Keys](#readings-sources-and-keys-one-panel-for-many-symbols)) |
| Entity id | `^[a-z][a-z0-9_]*\.[a-z0-9_]+$`, ≤ 255 (as `validation.ENTITY`) | entities, readings, sources, sensors |
| HA service | `^[a-z0-9_]+$`, ≤ 64 (as `timers.py`) | service actions |
| Attribute | any text of 1–80 characters, as HA stores it (`current_position`, `batteryLevel`, `Last Update`), or `''` for the main state | readings, sources, state source |
| HA area id | `^[a-z0-9_]{1,64}$`, or `''` | spaces |
| HA device id | `^[A-Za-z0-9_-]{1,64}$` | symbols |
| Icon | `^[a-zA-Z][a-zA-Z0-9]{0,39}$`: a name of the mockup's icon set (`ICONS`, m:3593). Only the form is checked; a name the set lacks draws `shape` | spaces, symbols, data items, blocks |
| Colour | `#RRGGBB` | everything coloured; `''` where «automatic» is allowed |
| HA page path | `/…` without spaces or hidden characters ([Text](#rules-for-every-field)), ≤ 512 | gestures |
| Link | `https://` and a host (the first character after `//` is a letter or a digit, or `[` and a hex digit or `:`), or an app's own link (`tel:`, `intent://…`, `someapp:…`), without spaces or hidden characters, ≤ 2048 | gestures |

Links: «Por seguridad sólo se abren enlaces https y de apps» (Gestos help, m:6096). The web, file,
browser-internal, extension and code-running schemes, and Windows' launchers that attacks have
used, are refused, whatever their case (`WEB_SCHEMES`: `http`, `javascript`, `data`, `vbscript`,
`file`, `blob`, `about`, `filesystem`, `ftp`, `ws`, `wss`, `view-source`, `chrome`,
`chrome-extension`, `edge`, `opera`, `brave`, `vivaldi`, `moz-extension`, `devtools`,
`chrome-untrusted`, `chrome-search`, `edge-extension`, `resource`, `jar`, `safari-extension`,
`safari-web-extension`, `ms-msdt`, `search-ms`, `search`, `ms-officecmd`, `ms-appinstaller`,
`ms-its`); any other scheme is an app's. `https://?q=1`, `https://@`, `https://:8123`,
`https://[` and `https://[x]` have no host and are refused; `https://[::1]:8123/` is fine.

## How the document grows

The interface and the server ship together, so a home rarely meets an older program; still, a
home saved today must load tomorrow.

- **A field added later arrives with a default.** It is written in `FIELD_DEFAULTS` (in
  `schema.ts`, `app_validation.py` and `limits.json`, compared by both test suites) with the
  value it takes when missing. `withDefaults(doc)` (TS) and `with_defaults(doc)` (Python) return
  the home with those fields filled, copying only what they fill: treat both the input and the
  result as unchanging (never edit either). The server runs it on every home it reads or
  receives, the browser on every home it gets, both before `validateHome`. They never throw.
  Each entry of `FIELD_DEFAULTS` has a `"defaults": true` case in `cases.json` (both suites check).
- **The check stays strict.** After the defaults every field is required and an unknown field is
  still a problem: a field is added to the schema and to `FIELD_DEFAULTS` in one change.
- **A new value of a list** (a hero scene, a block type, a symbol type) needs no default: old
  homes simply do not use it.
- **A tab older than the program.** A tab left open across an update runs the old program.
  `app/home/save`, `delete` and `move` send the program's version (`app_version`, the release)
  and the server refuses a write from another one with `version_mismatch`
  ([app-home.md](app-home.md#a-tab-older-than-the-program)): the interface says «Recargá la
  página» and nothing is lost. A browser that receives a home its own `validateHome` rejects (a
  newer home it does not know) offers to reload instead of showing an error.
- **Only a change that cannot be filled** (a field that changes meaning or shape) bumps
  `schemaVersion`, with an upgrade step from the previous version in both languages. («Sin
  migraciones» is about the old app's homes, not about this format.)
- **Today's defaults:** an own panel's `name` (`''`) and the hero's window fields (`win` `roller`,
  `winSide` `l`, `land` `garden`, `time` `auto`, `fabric` `''`, as `winOf24` m:10534).

## One coordinate system

The four screens that show the plan (Uso, the Ficha, Controles and the mini plan of Ajustes)
place things the same way, in **shares of the plan**:

- `x` goes from 0 (left edge) to 1 (right edge), `y` from 0 (top) to 1 (bottom), of the plan as
  drawn at rotation 0. Symbol positions and space zones use it. This is how the mockup's
  «Más opciones» shows a position (`posX: 0.31`, steps of 0.01, m:5582 and m:6118) and how
  `src/model/polygon.ts` stores zones today.
- `plan.size` (`w`, `h` in plan pixels) gives the shape and the scale. A length that must not
  stretch with the plan (a side piece's offset `dx`, `dy`, its `w`, `h`) is in plan pixels at
  100 % zoom. The mockup's own pixel positions (`KINDS[k].at`, m:4971; `ROOMS3`, m:7508) become
  shares by dividing by its plan size.
- Shares are stored rounded to **5 decimals** (one pixel of a 20000 px plan is 0.00005):
  `normalizeHome` (TS, before sending) and `normalize_home` (Python, on every save) round symbol
  positions and zone points half up, the same in both (`rounding.json`). The validator does not
  count decimals.
- Zoom is a factor of the whole-house view (Uso's `zk`, 0.6–3, m:7382). The grid of Ajustes
  (fine 0.5 %, normal 1 %, coarse 2.5 % of the plan: 0.005, 0.01 and 0.025 in shares, help m:2956)
  only rounds where a symbol is dropped; what is saved is still a share.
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
| `settings` | [Settings](#home-settings) | | Ajustes (m:2437 template, m:2887 state) |

## Plan and backgrounds

`plan`:

| Field | Type | Limits | Source |
|---|---|---|---|
| `size.w`, `size.h` | whole number | 100–20000 plan pixels | the plan's frame in `Uso` (m:7320); the first background sets it and it never changes by hand (side pieces are in plan pixels) |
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
(`images.py`). `w` and `h` are the image's own pixels, so the interface knows its shape before
loading it; the current homes keep a `box` per image instead (`validation.py` l.922–927). As
`images.py` checks a PNG or a JPEG (l.47, l.83), `w × h` is at most 40 000 000 (`rule` on the
image). For an SVG they come from its `viewBox`, scaled down (never up) to fit both 16384 per side
and 40 000 000 in total, keeping its shape, rounded down (`svgSize` in `schema.ts`): a `viewBox`
of 10000 × 10000, common from a floor-plan program, is stored as 6324 × 6324.

| Field | Type | Limits | Source |
|---|---|---|---|
| `scope` | id | | `images.py` scope |
| `sha256` | 64 lowercase hex | | `images.py` |
| `format` | `svg`, `png`, `jpg` | each image ≤ 1 MiB (`images.py`) | upload in `AjFondo19` |
| `w`, `h` | whole number | 1–16384 pixels, `w × h` ≤ 40 000 000 | the image's own size; an SVG's `viewBox` |

At most 48 different images per home (`images.py` `MAX_IMAGES`).

## Spaces

| Field | Type | Limits | Source |
|---|---|---|---|
| `id` | id | unique | `SPACES0[].id` (m:9308) |
| `name` | text | 1–60 | `SPACES0[].name` |
| `icon` | icon | | `SPACES0[].icon` |
| `zone` | Geom or `null` | 1–8 rings of 3–64 points, each point `[x, y]` in 0…1; outer ring first, then holes (as `polygon.ts`) | `SPACES0[].zone` (yes/no in the mockup); the shape is drawn in stage 3's zone editor |
| `area` | HA area id or `''` | two spaces may share an area; whether it still exists in HA is the interface's to show | `SPACES0[].area`, «Áreas de HA» in `AjFondo19` (m:9390) |

A space without a zone still exists (it groups symbols and appears in lists) but has no place on
the plan. Its label (the space's name, a button that zooms to it) is drawn at the **top-left
inside the bounding box of its zone**, as Uso draws it (m:7401, `ROOMS3` m:7508).

64 points a ring is plenty for a room and keeps the largest home the limits allow (100 spaces of 8
rings), rounded by the server, near 1 MB of coordinates; at 200 points it came close to 3 MiB. A
zone imported with more points (from a drawing) is simplified to 64 a ring by the interface, which
says so (stage 3).

## Symbols

| Field | Type | Limits | Source |
|---|---|---|---|
| `id` | symbol id | unique | internal, made when the symbol is added and never shown (Más opciones › ID shows the main entity's object id, m:6116) |
| `type` | [symbol type](#symbol-types) | | `kind` (`KIND_LIST`, m:3875) |
| `name` | text | 1–80 | `name` (m:5568) |
| `icon` | icon | | `KINDS[k].icon` (m:4971) |
| `space` | id or `''` | a space of the home; `''` = outside every space | `room` (m:5568); for a portable symbol the server sets it from the zones on each move (below) |
| `position.x`, `.y` | number | 0…1 | `posX`, `posY` (m:5582) |
| `mobility` | `fixed`, `editable`, `portable` | | `mobility` (m:5582, Más opciones m:6117) |
| `infra` | true/false | | `infra` (m:5568): infrastructure, hidden with that layer |
| `panel` | id or `''` | an own panel of the **same type**; `''` = the type's panel | «Que tenga su propio panel» / «Usar en otro símbolo» in `Paneles` (m:8870) |
| `entities` | entity id[] | ≤ 32, unique; the first is the main one | `device` (m:5571) and the HA links of `links` (`Devices19`, m:9100) |
| `haDevices` | HA device id[] | ≤ 8, unique | the HA device chosen in «Agregar aparato» |
| `controls` | control id[] | ≤ 8, unique; the first is the main one | `via`, `remote`, `links` (m:5578) — see [Symbols and controls](#symbols-and-controls) |
| `standalone` | true/false | when true, `entities`, `haDevices` and `controls` are empty | «No necesita vínculo» (m:5934) |
| `readings` | SymbolReading[] | ≤ 32, ids unique, each entity + attribute once; each entity is one of `entities` | `readings` checkboxes (m:5571, `Devices19`) |
| `stateSource` | StateSource | | Más opciones › State source (m:6119–6122) |
| `modules` | list of `device`, `indicators`, `rules`, `gestures`, `anim`, `controls` | unique | `mods` (m:5570), `ORDER` (m:5849) |
| `look` | Look | | the Look module (m:5911–5923) |
| `data` | DataItem[] | ≤ 12, ids unique | `data` (m:5560, m:5572, m:5939) |
| `anim` | Anim | | `anim` (m:5579), `ANIM_DEF` (m:5555) |
| `alertLook` | AlertLook | | `alertLook`, `sevColors` (m:5573), m:6064 |
| `gestures.tap`, `.hold` | Gesture | | `tap`/`tapX`, `hold`/`holdX` (m:5575–5577), m:6096 |
| `pieces` | SidePiece[] | ≤ 4, ids unique, one control piece at most once | the side pieces of `PerifStage19` (m:9146) |

**The symbol's id** is internal: it names the symbol in panels, rules and actions, and nobody
sees it. «Más opciones › ID» shows, read-only, what the mockup shows there (m:6116,
`s.device.split('.')[1]`): the main entity's object id (`lounge_ac`), empty for a symbol without
an entity. When a symbol is added the interface makes the id (`symbolId` in `make.mjs` follows the
rule): the main entity's object id (`climate.lounge_ac` → `lounge_ac`), else the name
(`Desk lamp` → `desk-lamp`) in lowercase, accented letters without their accent
(`Lámpara` → `lampara`) and `ß`, `æ`, `œ`, `ø`, `ł`, `đ`, `ð`, `þ`, `ı`, `ħ` in plain letters
(`Straße` → `strasse`, `Łódź` → `lodz`), spaces as `-` and every other character outside `a-z`,
`0-9`, `_` and `-` dropped (an emoji); then no `-` or `_` first or last (`🙂 Lámpara`,
`«  Lámpara  »` → `lampara`) and cut to 64; nothing left gives `symbol`; if taken, `-2`, `-3`…
with the id cut to leave room for it (64 in all). It never changes afterwards, even when the
entity does.

**A portable symbol's space.** `app/home/move`
([app-home.md](app-home.md#moving-a-portable-symbol)) sends only positions; for a portable
symbol the server sets `space` to the space whose zone holds the new position. A symbol outside
every zone keeps the space it had, as «Revisar espacios» allows (m:9367). Where zones overlap (a
closet inside a bedroom) the smallest zone wins; with equal areas, the later space in `spaces`.

SymbolReading: `{ id, entity, attribute }` — a reading the symbol offers, see
[Readings, sources and keys](#readings-sources-and-keys-one-panel-for-many-symbols).

StateSource (PLAN §5, «Fuente de estado y tipo de lectura»):

| Field | Type | Limits | Source |
|---|---|---|---|
| `entity` | entity id or `''` | required when `readingType` is `reported` | Entity (m:6120), `stateEntity` |
| `attribute` | attribute or `''` | `''` = main state | Attribute, placeholder «Main state» (m:6121), `stateAttr` |
| `readingType` | `reported`, `measured`, `sendOnly` | | Reading type (m:6122), `feedback`: `optimistic`, `measured`, `transmitter` |
| `sensor` | entity id or `''` | required when `measured`: the power sensor | PLAN §5; the mockup has no field for it yet: the interface adds «Sensor» when «Medido» is chosen (stage 3) |
| `threshold` | number | 0–100000 W, default 10 | PLAN §5; the interface adds «Umbral» beside «Sensor» (stage 3) |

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
| `source` | SourceRef | a reading of the symbol (`{ reading }`) or any entity of the home (`{ entity, attribute }`, `DataSrcPick19`, m:9634) | `src` |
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
| `control`, `piece` | control id or `''`, server id or `''` | | «Usar un control»: the mockup stores the piece id in `tap` |
| `options` | `{ label, do, path, url }`[] | 2–4; `label` 0–40 (`''` = the default name); `do` one of `''`, `@screen`, `@more-info`, `@navigate`, `@url` (`SIMPLE`, m:5841); `@navigate` needs `path`, `@url` needs `url` | `tapX.options`; the mockup's option rows (m:6104) have no path or address input yet: the interface adds it in stage 3 |

SidePiece (a piece of a control drawn beside the symbol on the plan; `newCtl` `plan` m:4728,
drawn at m:5758–5779, edited in `PerifStage19` m:9146):

| Field | Type | Limits | Source |
|---|---|---|---|
| `id` | id | unique on the symbol | — |
| `control` | control id | one of the symbol's `controls` | the control the piece belongs to |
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
| `purifier` | `fan` plus `air_quality` or a `pm25` sensor, or a `fan` with a purifier's `preset_modes` | fan's | `purifier` | yes |
| `plant` | `plant`, or a `moisture` sensor | custom | `plant` | no |
| `energy` | a `power` or `energy` sensor | custom | `energy` (stage 4) | no |
| `fridge` | (chosen by hand) | custom | `fridge` (stage 4) | no |
| `door` | `binary_sensor` with class `door`, `window` or `opening` | custom | `door` (stage 4) | no |
| `climate` | a `temperature` or `humidity` sensor | custom | `climate` (stage 4) | no |
| `custom` | anything else (`switch`, `input_boolean`, a `media_player` that is no TV…) | custom («A medida») | generic (stage 4) | when the user links one |

`proposeSymbolType(entities)` applies the table: what is controlled decides first (in the order
above), then what is only read. The user can always change the type. A purifier is also a `fan`
whose own `preset_modes` (PLAN §4.5; `EntityHint` carries the attribute) include a mode only a
purifier has, case and spaces ignored: `favorite` (Xiaomi), `allergen`, `bacteria`, `pollution`,
`pollen` (Philips) or `pet` (Levoit) (`PURIFIER_PRESETS`). A fan's own modes (`normal`, `nature`,
`sleep`, `auto`…) say nothing, nor do the modes of another entity (an air's, a humidifier's).

## Symbols and controls

- **Controls are global and live on the server** (`remotes` today): their buttons, signals and
  design. A symbol only names them in `controls` by control id (`rf:…`, `ir:…`, `hm:…`, the one
  list of `controls.py`); the first is its main control.
  Several symbols may use one control; deleting a symbol never deletes its controls.
- **A control's design** (canvas, pieces, their look and function) is saved with the control,
  not in the home: `canvas`, `tmpl` and each piece's `grid`, `panel`, `g`, `look`, `disp`,
  `cmds`, `seq`, `info`, `sendBy`, `brand` of the mockup (`newCtl`, m:4728; `CONF22`, m:10035;
  `RDES23`, m:10472).
- **The piece ↔ button relation** (`DesignPiece` in `schema.ts`): a piece's `buttons` hold one
  button id per slot, in order (the mockup's `cmds[i]`), `''` for an empty slot; `holdButton` is
  the button sent while held (`g.holdCmd`); `sequence` is a list of `{ button }` and `{ wait }`
  (ms) steps (`seq`). `designButtonIds(design)` lists every button a design uses.
- **Each button carries its function**, what it does, so keys find buttons by function
  ([Keys](#readings-sources-and-keys-one-panel-for-many-symbols)); button ids are slugs of the
  names the owner gave (`Prender` → `prender`, `Temp +` → `temp`) and say nothing.
  The server keeps `fn` for the buttons of an IR and an `hm:` control and for the RF buttons
  without a part role (`fn` of `rf_model.py` `Button`, of `ir_model.py` `IrButton` and of the
  buttons of `controls.py`; every button of an RF blind is loose), from the mockup's `FN` catalogue
  (m:3880, `newCtl` m:4728; [the catalogue](#symbols-and-controls)): the creation guide fills it and
  the Editor's «Qué botón es» changes it (stage 5). An RF button with a role takes it from the role
  (`rf_model.py` `ROLES`, see the parts below), unless the owner chose another in «Qué botón es»: a
  stored function wins over the role. It is set by the commands that save and learn buttons
  (`remotes/control/save`, `rf/button/save`, `remotes/ir/save`, `remotes/ir/button/edit`, in
  `docs/remotes.md`): left out it stays, `null` or `''` takes it away, and one the catalogue does
  not have is refused (`invalid_function`). A button the design waits for keeps its function in
  the canvas (`wanted[].fn`), so learning the first button of a control without signals keeps the
  functions of the others, and a button learned for a waiting one takes its function. The controls
  list returns each button as `{ id, label?, fn, part, partKind, partEntity, hasSignal }`
  (`ControlButton`): `label` the name it shows, one text, as it was given (a learned button's
  «Temp +»; missing, the interface shows its function's name from the catalogue, `cmdLabel`); `fn`
  `''` while it has none (a button with no function keeps its `label` and still sends its own
  signal until «Qué botón es» gives it one, stage 5); `part` the part it belongs to and `partKind` that part's kind
  (`fan`, `light`), both `''` for a loose button; `partEntity` the part's HA entity, `''` if it
  has none; `hasSignal` false while it cannot be sent: a button the design wants and every button
  of a new `hm:` control (pressing one gives `no_signal`), and an IR button whose carrier is still
  unknown (`ir_carrier_unknown`). Only `hasSignal: true` counts as a signal: a button without the
  field has none. An RF button with two roles (an «all off» that is the off of the fan part and of
  the light part) is listed once per role, with the same id. The server writes these fields in
  snake_case and keeps the button's `name` and `icon`: `{ id, name, icon, fn, part, part_kind,
  part_entity, has_signal }`; stage 3's adapter gives them the schema's names (`name` → `label`).
- **A key presses only what its symbol may press** (`usableButtons` in `schema.ts`): never a
  button without its signal, so a new `hm:` control beside a `climate` leaves `off` to
  `climate.turn_off`; a loose button always, except on a light symbol when the control has a
  loose `lightOn…` button: then the control is a fan with a light, its loose `power…` buttons are
  the fan's and never serve the light, and its `lightOn`, `lightOn.on`, `lightOn.off` serve the
  light's `power`, `power.on`, `power.off`; a button of a part only if the part's entity is one
  of the symbol's entities, or, when the symbol names none of the control's part entities, if the
  control has a single part of that kind; a fan part never on a light symbol. A light part's on,
  off and toggle are `power.on`, `power.off`, `power` on a light symbol and `lightOn.on`,
  `lightOn.off`, `lightOn` on any other (the fan whose light it is). So two lamps on one RF remote
  each press their own part; a light symbol made for a ceiling fan's light presses the light,
  never the fan; and a fan symbol has its light's key when it names the light too (the PLAN makes
  the light the fan symbol's second entity, PLAN l.419) or names no part entity. The control id
  does not name the part (`CONTROL_ID` is unchanged), so the home stores nothing new. IR parts
  (stage 5) work the same way.
- **Until a button has a function, no key finds it.** On a symbol whose buttons have no function
  yet (IR, `hm:`, and RF buttons without a role, as an RF blind's), a type panel's keys, the
  extras of «Completo», key shortcuts and key timers
  find no button until stage 5: they show only what the main entity's services serve, else
  nothing. Buttons named directly work from the start: a control block that names a control, side
  pieces and `@piece` gestures.
- **Ids stay.** Renaming a button or a piece changes its name only. Button ids of a deleted
  button are never reused (as `retired_buttons` today). Duplicating a control copies its design
  with the same button ids.
- **What the home points at:** side pieces and `@piece` gestures name `control` + `piece`; a
  control block that names a `control` lists button ids of it. Everything else acts by **keys**
  (actions of a symbol, resolved per symbol, see below), so it never names a button. When a
  button is deleted the server removes it from the design (`remove_layout_button` today) and from
  the home's references to it; when a piece is deleted it removes the side pieces and `@piece`
  gestures that name it (the gesture falls back to `''`).

**A function and its parts.** A button of a function of one command has the function's id; a
button of a function of several commands has `<fn>.<part>`:

| A button of… | Function | Example |
|---|---|---|
| a toggle or an action of one command | the function's id | `power`, `lightOn`, `turbo`, `sendState` |
| options | `<fn>.<option id>` | `acMode.cool`, `purMode.sleep`, `scene.read` |
| a room a robot cleans | `rooms.<room>`: the id of the space (`Id`, ≤ 64), or one of the mockup's `kitchen`, `living`, `bed`, `bath` | `rooms.dining-room` |
| a pad | `<fn>.<command>`: the command in lowercase, other signs as `_` | `coverPad.open`, `dpad.ok`, `media.play_pause` |
| a value or a level with two commands | `<fn>.up`, `<fn>.down` | `temp.up`, `acStep.down`, `volume.up` |
| a value sent by level (`sendBy: 'level'`, one command per level, m:4187) | `<fn>.<level>`; a level with decimals keeps its dot | `fanSpeed6.3`, `speed.2`, `temp.24.5` |
| a value sent by one button that advances (`sendBy: 'advance'`, «Botón que avanza», sent once per step, m:4187, m:4216), or options whose commands are all the same (`cyclicOf`, m:5081) | the function's id: one command; no key uses it, since it cannot pick a level | `speed`, `fanMode` |
| a toggle with two commands (the first turns on, the second off, m:4472) | `<fn>.on`, `<fn>.off` | `power.on`, `lightOn.off` |
| «Limpiar / pausa» (`clean`) with two commands | `clean.start`, `clean.pause` | |
| an app button (`cBrand`), the brand acting as its part (`BRANDS`, m:3967, m:5150) | `cBrand.<brand>` | `cBrand.youtube` |
| an RF fan part | its roles: `on` → `power.on`, `off` → `power.off`, `toggle` → `power`, `speed_up` → `speed.up`, `speed_down` → `speed.down`, `speed_<n>` → `speed.<n>` (1–12), `direction` → `direction` | |
| an RF light part | `on` → `power.on`, `off` → `power.off`, `toggle` → `power`, read as `lightOn.on`, `lightOn.off`, `lightOn` on a symbol that is not a light | the ceiling fan's `lamp` |

A function's id is what comes before the first dot and its part what follows (no function id has a
dot, so `temp.24.5` is `temp` at 24.5). A function the owner stored for an RF button wins over its
role. IR parts (stage 5) are named as RF parts.

**The catalogue** is `BUTTON_FUNCTIONS` in `schema.ts`: each function of the mockup's `FN` for the
seven types with keys (`FN_CAT` m:3934, m:5142–5145, m:5273–5274; the real pieces m:7820–7824; the
brands m:3967, m:5150) with its kind and the parts a button of it may be; `RF_ROLE_FUNCTIONS` holds the
roles above. `isButtonFunction(name)` applies the table: a bare id is a toggle, an action, or a value
or options sent by one button that advances (`speed`, `fanMode`); a part is one of the function's, a
level of a value (`speed.2`, `fanSpeed6.3`, `temp.24.5`: up to 5 digits and 2 decimals), or, for `rooms`
only, any room's id: rooms are the home's own, so the catalogue's four are examples that keep working, and
the id is checked by its shape, not against the spaces of a home (a control belongs to no home). Every RF
role's function is one. A name has at most 70 characters (`rooms.` and an id of 64). The information pieces, the custom pieces and a colour's options are not in
it (no key uses them): stage 5 adds what «Qué botón es» needs. `app_validation.py` has the same
catalogue (`BUTTON_FUNCTIONS`, `RF_ROLE_FUNCTIONS`, `is_button_function`) and the server stores only
the functions it allows; both test suites check them against `functions` in `limits.json`.

## Readings, sources and keys: one panel for many symbols

A type's panel is used by every symbol of that type (Paneles, «Símbolos con este panel»,
m:8958–8960): two airs open the same panel and each must show its own readings and buttons. So a
type's panel **names no symbol, no control and no entity of a symbol** (scenes and automations
may be named); it names what to show by kind and what to do by action, and both are resolved for
the symbol that opens it.

**Readings.** A symbol's `readings` are what it offers, each with an id that says what it
measures, so the same id finds the same kind of reading on every symbol:

| Reading | Id | Example |
|---|---|---|
| the main entity | `state`, whatever its class (the class stays in its HA information), except a main `sensor.*` with a device class, which is its class | `climate.lounge_ac`, `cover.lounge_blind` (class `blind`), `binary_sensor.back_door` (class `door`), `plant.basil` → `state`; `sensor.hall_temperature` (class `temperature`) → `temperature` |
| another entity with a HA device class | the device class | `sensor.lounge_temperature` → `temperature` |
| another entity with no class | its translation key (HA's entity registry) | `switch.den_purifier_child_lock` → `child_lock` |
| another entity with neither | its object id without the device's prefix | `switch.den_purifier_uv` → `uv` |
| an attribute | its name | `current_position` → `current_position`, `batteryLevel` → `battery_level` |
| another entity or an attribute that would be `state` | `<domain>_state` (only the main entity is ever `state`) | `sensor.washer_state` → `sensor_state` |
| a second one of a kind | `_2`, `_3`… | `temperature_2` |

So two blinds (`blind`, `shutter` or no class), a door and a window, a tv's `media_player` and a
`remote` all read `state` on their type's panel. A device that is a sensor reads what it measures:
two climates read `temperature` and `humidity` whichever entity comes first (`hall-climate` and
`pantry-climate` in the demo), a meter `power` (or `energy`), a fridge `temperature`; a plant reads
`moisture` from a moisture sensor or from the `moisture` attribute of a `plant.*` entity, whose
main reading is `state` (`herb-pot` and `basil`), so the plant's panel shows `moisture`.

The device's prefix is the device's name as HA writes it in object ids, else the main entity's
object id; if nothing is left, the whole object id. A word becomes an id thus: accents dropped,
as in a symbol's id (`Température` → `temperature`); a new word starts at a capital after a
lowercase letter or a digit (`batteryLevel` → `battery_level`) and at the last capital of a run
before a lowercase letter (`HTTPServer` → `http_server`); lowercase; every run of other characters
becomes one `_`, none first or last; `value` if nothing is left, `r_` before a leading digit, cut
to 40 (no `_` last); `ß`, `ø`, `ł`… are written in plain letters, as in a symbol's id
(`Straße` → `strasse`). Only the main entity is ever `state`: another entity or an attribute that
would be takes `<domain>_state` (`sensor_state`, `switch_state`), so a washer whose main entity is
its power sensor reads `power` and `sensor_state`. The interface makes
the id when the reading is ticked (`Devices19`) and never changes it by itself; Dispositivos lets
the user change what a reading is (stage 3), so two symbols of a type match. `readingsOf` in
`make.mjs` follows this rule and the demo's readings are checked against it.

**Sources.** A `SourceRef` is either `{ reading }` (a reading of the symbol, by id) or
`{ entity, attribute }` (any entity, `attribute: ''` = its main state):

| Where | May use | Why |
|---|---|---|
| a type's panel | `{ reading }` only | it serves every symbol of its type |
| an own panel | both | it serves the symbols that chose it; it may also show another entity |
| Now | `{ entity, attribute }` only | Now has no symbol of its own |
| a symbol's data item | both | the symbol is known; the Ficha also offers other entities |
| an alert rule | `{ reading }` of the rule's symbol | the Ficha's and Ajustes' alert editors offer only its readings (`READ` m:6085, m:9476); watching any entity is an automation |

A block whose reading a symbol does not have is **left out for that symbol** (a robot with no
battery reading shows no battery tile).

**Keys.** A key is an action of a symbol, one of its type's keys (`TYPE_KEYS` in `schema.ts`, shared
in `limits.json`): the mockup's `DEVKEYS20` (m:8754) with «Apagar» first, as `AKEYS20` (m:9863).
The ids are the document's (mockup → document: `fanm` → `fan_only`, `up`/`down` →
`temp_up`/`temp_down`, `send` → `resend`, `s1`, `s3`, `s6` → `speed_1`…, `dir` → `direction`,
`fav` → `favorite`, `volup` → `volume_up`, `yt` → `youtube`). The other types have no keys; a key
its symbol's type does not have is a problem (`enum`).

| Type | Keys |
|---|---|
| `ac` | `off`, `power`, `cool`, `heat`, `dry`, `fan_only`, `temp_up`, `temp_down`, `turbo`, `eco`, `swing`, `resend` |
| `light` | `off`, `power`, `read`, `relax`, `night` |
| `fan` | `off`, `power`, `speed_1`, `speed_3`, `speed_6`, `light`, `direction` |
| `cover` | `off`, `open`, `stop`, `close`, `favorite` |
| `purifier` | `off`, `power`, `auto`, `night`, `favorite` |
| `tv` | `off`, `power`, `volume_up`, `mute`, `youtube`, `home` |
| `robot` | `off`, `clean`, `pause`, `dock`, `locate` |

**A key finds a button by what the button does, not by its id.** Each button of a control carries
its function ([Symbols and controls](#symbols-and-controls)) and `TYPE_KEYS` lists, for each key,
the functions that serve it, best first (`schema.ts`): `power` ← `power` (a
toggle) or `power.on`; `off` ← `power.off` only (a single toggle never serves `off` or `pause`, so
«Apagar» never turns a device on); `temp_up` ← `temp.up`, `acTemp.up`, `acStep.up`; `cool` ←
`acMode.cool`, `oneMode` («Un modo (Frío)», m:3890); `swing` ← `swing`, `vane.swing` (Lamas ›
Oscilar, m:5258); `open` ← `coverPad.open`, `position.up` and `close` ← `coverPad.close`,
`position.down` (a position piece's Open and Close, m:3916); «Apagar» closes a cover (its `off`
serves the same functions as its `close`) and sends a robot to its base (`off` ← `dock`); a
robot's `clean` ← `clean`, `clean.start` (the toggle first, as `power`); a fan's `light` ←
`lightOn`, `lightOn.on`; `speed_3` ←
`speed.3` (an RF speed role, or a `speed` sent by level), `fanSpeed6.3`, `fanSpeed5.3`; a
purifier's `auto`, `night`, `favorite` ← `purMode.auto`, `purMode.sleep` or `fanMode.night`
(m:3906), `purMode.manual` (the mode at a fixed level); a tv's `youtube` ← `cBrand.youtube`. Every function in `TYPE_KEYS` is one
the `FN` catalogue or an RF role gives ([A function and its parts](#symbols-and-controls);
both test suites check it with `isButtonFunction` and `is_button_function`).

`resolveKey(symbol, key, buttonsOf)` turns a key of a block into what to send:

1. the first function of the key that a button of the symbol's `controls` has (controls in the
   symbol's order, buttons in the control's; only the buttons it may press, with their signal and
   of its own part, [Symbols and controls](#symbols-and-controls)): that button;
2. else a service of the symbol's main entity: `KEY_SERVICES[key][domain]` (`off` on a `light` →
   `light.turn_off`, `power` on a `climate` or a `remote` → `toggle`, `open` on a `cover` →
   `cover.open_cover`…; a cover has no `power`);
3. else nothing: the key is left out for that symbol (always, for a key its type does not have).

So one cover panel with `open`, `stop`, `close` presses the `up`, `stop`, `down` buttons of a
blind with an RF control and calls `cover.open_cover` on a blind without one; an IR air whose
buttons are `on-off`, `mode-cool` and `warmer` gets `power`, `cool` and `temp_up`, and another
whose buttons are `encender`, `apagar`, `temp` and `temp-2` gets `power`, `off`, `temp_up` and
`temp_down` (all in `world-demo.json` and `world-demo-ha.json`). `KEY_SERVICES` calls services
without values.

**Services with values come in stage 4**, when panels and timers come alive; `KEY_VALUE_SERVICES`
in `schema.ts` holds them as data and `resolveKey` does not use them yet:

| Keys | Main entity | Service |
|---|---|---|
| `cool`, `heat`, `dry`, `fan_only` | `climate` | `climate.set_hvac_mode` with that mode |
| `temp_up`, `temp_down` | `climate` | `climate.set_temperature` at the target ± one `target_temp_step` (0.5 °C or 1 °F when the entity gives none) |
| `speed_1`, `speed_3`, `speed_6` | `fan` | `fan.set_percentage` at that level of 6 (`round(100 × level / 6)`; the integration takes it to its steps) |
| a purifier's `auto`, `night`, `favorite` | `fan` | `fan.set_preset_mode` with the first of the entity's `preset_modes` that is `auto`; `sleep`, `night` or `silent` (Xiaomi); `favorite` or `manual` (case ignored), only when it has one |

Until then a symbol only of HA has fewer keys than the mockup draws: an air, a fan or a purifier
gets `power` (and `off` in timers), and its «Completo» only those.

**In a timer a key never toggles blindly.** Nobody watches the device when a timer fires (nor,
later, when an automation acts). `resolveKey(symbol, key, buttonsOf, 'timer')`:

1. presses a button of the key's direct functions only: `TYPE_KEYS` without the toggles
   (`TOGGLE_FUNCTIONS`: `power`, `lightOn`, `clean`, `mute`, `swing`, `eco`, `direction`), so
   `power.on`, `power.off`, `lightOn.on`, `clean.start`, `acMode.cool`…;
2. else calls a service of the main entity: for `power` its `turn_on` and for `off` its
   `turn_off` (`TIMER_KEYS`), for another key `KEY_SERVICES` (never a `toggle`);
3. else, only for `power` and `off` on a type with `power`, and only when the symbol's state is
   known (`stateSource.readingType` `reported` or `measured`, not `sendOnly`), presses the toggle
   `power` with `when`: `'off'` for `power` (press it only if the device is off when the timer
   fires), `'on'` for `off` (only if it is on);
4. else nothing: the key is left out of that symbol's timers.

The service of an entity HomeManager builds for an RF part (`fan.py`, `light.py`) uses that
entity's assumed state: its `turn_on` presses the part's toggle when the entity takes the device
for off, as `timers.py` does today.

So the keys that exist only as a toggle (`mute`, `eco`, `direction`, and the air's swing, a fan's
light or a robot's clean without a direct button: `vane.swing`, `lightOn.on`, `clean.start`) are
not offered in timers. In a control block and a
shortcut, which someone presses while looking, every key resolves as above, toggle first, like the
physical button (`power`, a fan's `light`, a robot's `clean`). In `world-demo.json` and `world-demo-ha.json`: the air with `encender` and
`apagar` turns on in 30 min and off in 20 with those buttons; the IR air with only `on-off` and no
state has neither `power` nor `off` in its timers (with a measured state it would press `on-off`
only if off, or only if on); the air with a toggle and a `climate` entity calls `climate.turn_on`
and `climate.turn_off`, and so would one with no buttons; the fan whose light is a toggle has no
`light` in its timers; `app-schema.test.mjs` checks each case.

**How a timer presses a button (stage 4).** The interface sends a timer already resolved.
`timers.py` takes today `{ entity_id, service, data, minutes }` and calls the service. Stage 4
makes it also take `{ control, button, when?, home, symbol, minutes }` and press the button
through the same path as `remotes/press` (`async_press` of the controls), so an RF button with a
part role, which has no `button.*` entity, is pressed too. A control may serve several symbols and
there are several homes, so the request names the symbol: with `when`, when the timer fires the
server reads that symbol's state with `state_source.py` (off and on as it computes them for the
symbol's state source, PLAN l.615) and presses only if the device is off (`'off'`) or on (`'on'`).
If the home or the symbol no longer exists then, it presses nothing. `timers/subscribe` tells what came of each one
([hm-ui-model.md](hm-ui-model.md#timers)).

**What `full` draws.** A control block in `full` draws the symbol's whole (main) control, and
`keys` adds extra buttons under it; `null` = none (`ids = b.keys || (mode === 'keys' ?
all.slice(0, 3) : [])`, m:8988; «Botones extra», `KeysEd22` m:9007). A symbol with no control
draws the keys of `FULL_KEYS` (the mockup's `FULLHAS22`, m:8984) that resolve on its main entity:
a light only of HA gets `power`, a tv whose main entity is a `remote` gets `power`. In `keys`
mode, `null` = the first three keys of the type after `off`. In `full` the editor offers as extras
the type's keys that `FULL_KEYS` does not draw (`keysAll22`, m:8986), and a `FULL_KEYS` key saved
in `keys` is not drawn in `full` (`keysOf22` looks each id up in `keysAll22`, which lacks it,
m:8985–8989); in `one` mode `keys` is kept
and unused (m:8839), so going back to `keys` or `full` restores it. «Apagar» (`off`) is offered
only in timers and automations (`AKEYS20`, m:9863); the control block and shortcuts offer the
type's keys without it (`DEVKEYS20`, m:8754; `ACTS20`, m:8763). The validators stay lenient: they
take `off` in a block or a shortcut, and a `FULL_KEYS` key as an extra, so a home written by hand
or by an older editor is not refused.

**Actions** (shortcuts and timers):

| `do` | Fields | Meaning | Type's panel | Own panel | Now |
|---|---|---|---|---|---|
| `key` | `symbol` (symbol id or `''`), `key` | a key of a symbol; `''` = the panel's own symbol | `symbol` must be `''` | either | `symbol` must be named |
| `service` | `entity`, `service`, `data` | a HA service of the entity's own domain with ≤ 2 values (`brightness_pct`, `percentage`, `position`, `volume_level`, `temperature`, `hvac_mode`; a number, or a text 0–40), as `timers.py` l.42–62 takes it; a learned button is its `button.*` entity with `press` | no | yes | yes |
| `scene` | `entity` (`scene.*`) | turn a scene on | yes | yes | yes |
| `automation` | `entity` (`automation.*`) | run an automation | yes | yes | yes |
| `open` | `symbol` (a symbol id) | open the symbol's panel | no | yes | yes |

Shortcuts may use every `do`; timers only `key` and `service`. A timer started from a panel is
sent to the server resolved: a `key` becomes a service of the main entity or a button,
`{ control, button, when?, home, symbol }` ([How a timer presses a button](#readings-sources-and-keys-one-panel-for-many-symbols)).

## Panels

`panels`:

| Field | Type | Limits | Source |
|---|---|---|---|
| `now.followSpace` | true/false | Now shows the space being looked at | «Ahora» panel (`PANEL_KINDS` m:8679) |
| `now.blocks` | Block[] | ≤ 30, ids unique | `Paneles` › Now |
| `types` | map type → `{ blocks }` | keys are symbol types; a missing type uses its template (`template19`, m:8688); «Volver a como venía» removes the entry | `panels[kind]` in `Paneles` |
| `own` | `{ id, name, type, blocks }`[] | ≤ 60, ids unique, `name` 0–60 (`''` = the symbol's name; may be missing, see `FIELD_DEFAULTS`) | «Que tenga su propio panel» (m:8959) copies the panel and has no name field |

Every block (`nb()`, m:8678; catalogue `CATALOG19`, m:8737; drawn by `Block19`, m:8799):

| Field | Type | Limits |
|---|---|---|
| `id` | id | unique in the panel. A template's block has a fixed id, `t-` and its type (`t-chart`; `t-chart-2` for a second chart in one template), written in stage 3's template table (the mockup's ids come from a counter, `nb()` m:8678); a block added from the catalogue gets `b-` and a random part (`b-7k2m9q`) |
| `type` | one of the block types below | |
| `title` | text | 0–60; `''` = the block's default title: the title of the template block with the same `t-` id in the panel's template (`template19`), else its name in `CATALOG19`; a `b-` block never takes a template's title; both in the viewer's language |
| `size` | `full`, `half` | |
| `show` | true/false | |

And by type:

| Type | Fields | Source |
|---|---|---|
| `hero` | `scene` (`window`, `fan`, `light`, `ac`, `purifier`, `plant`, `tv`, `robot`); `source` (SourceRef, or `null` = the panel's symbol, never `null` in Now) and `read` (SourceRef or `null`); the window: `win` (`roller`, `venetian`, `vertical`, `curtains`, `curtain`, `WIN_TYPES24` m:10530), `winSide` (`l`, `r`), `land` (`garden`, `sky`, `city`), `time` (`auto`, `day`, `sunset`, `night`, `SKY23` m:10503), `fabric` (colour or `''`), filled by `FIELD_DEFAULTS` when missing | hero editor, `winOf24` (m:10534) |
| `tiles` | `items`: ≤ 48 (Now's climate shows one tile per space, PLAN l.992) `{ name 0–40, source SourceRef, sub SourceRef or null }` | tiles editor |
| `chart` | `source` SourceRef, `period` (`24h`, `7d`, `30d`), `style` (`line`, `bars`), `color` | chart editor |
| `energy` | `source` SourceRef | energy editor |
| `controls` | `symbol` (symbol id or `''`) **or** `control` (control id or `''`), not both; both `''` = the panel's own symbol (never in Now). In a type's panel both must be `''`: its picker offers only «Este aparato» (the mockup's `ctlGroups22`, m:8973, also offers «Controles aprendidos» and «De Home Assistant»; what is not this symbol's goes in an own panel or in Now). `mode` (`full`, `keys`, `one`); `keys` (≤ 24): in `full` extra buttons under the whole control, `null` = none; in `keys` the buttons, `null` = the first three ([What `full` draws](#readings-sources-and-keys-one-panel-for-many-symbols)); `names` (map key → text 0–40, `''` = the default name) and `icons` (map key → icon); `icon`. Keys are button ids when the block names a `control`, else keys of the symbol's type | `KeysEd22` (m:8999), `FULLHAS22` (m:8984), `DEVKEYS20` (m:8754) |
| `switches` | `items`: ≤ 12 `{ name 0–40, source SourceRef, icon or '' }` | switches editor |
| `alerts` | `scope` (`all`, `warn`, `crit`), `space` (id or `''`), `max` (1–10) | alerts editor |
| `on` | `space` (id or `''`), `allOff` (true/false) | «Prendido ahora» |
| `shortcuts` | `items`: ≤ 12 `{ name 0–40, icon or '', action }`; an [action](#readings-sources-and-keys-one-panel-for-many-symbols) of any `do` | `ACTS20` (m:8763) |
| `autos` | `switches` (true/false: show the on/off switch) | `AutosEd22` (m:9051), `b.sw` |
| `timers` | `shortcuts`: ≤ 12 `{ minutes 1–1440, action }`, the action a `key` or a `service`; a key never toggles blindly: `power` turns the device on, `off` turns it off, a toggle only with a known state and only if needed, a key that is only a toggle is left out ([In a timer](#readings-sources-and-keys-one-panel-for-many-symbols)); `other` (true/false: offer another time) | `TimersEd22` (m:9083), `b.quick \|\| QUICK22` (m:9060, `{ dev, key, min }`) |
| `readings` | `symbol` (symbol id, or `''` = the panel's: always `''` in a type's panel, never in Now), `open` (the list starts open) | `Block19` (m:8828), `b.dev`, `b.openList` |
| `log` | `symbol` (as `readings`) | `Block19` (m:8832), `b.dev` |

An own panel serves only symbols of its `type` (a symbol's `panel` must match). Timer shortcuts
live in their block. A new timers block in a type's panel starts with the product's list for the
type (`QUICK22`, m:9060, with `symbol: ''`); in Now and in an own panel it starts empty. A shortcut
the interface names by itself («symbol › key», as `ACTS20` m:8763) is cut to 40 characters with
«…».

## Alerts

Rules are kept for the whole home, each naming its symbol. The Ficha's Alerts module shows the
rules of its symbol; Ajustes › Alerts shows all of them: one list, two doors to it.

| Field | Type | Limits | Source |
|---|---|---|---|
| `general.offline.on` | true/false | | `gen.off` of `AjAlerts19` (m:9457, mounted at m:3143) |
| `general.offline.minutes` | whole number | 1–1440, default 10 | `gen.offMin` (m:9467) |
| `general.battery.on` | true/false | | `bat` |
| `general.battery.below` | whole number | 1–100 %, default 15 | `batPct` |
| `phones` | entity-like id[] | ≤ 10, `notify.*`, unique | where every rule with `notify` sends; the mockup has «Al teléfono» per rule (m:9480) but no picker: Ajustes › Alertas gets one (stage 3); with an empty list the interface warns on rules that notify |
| `rules` | Rule[] | ≤ 300, ids unique | `ALS0` (m:7675), `KINDS[k].alerts` (m:4971) |

Rule:

| Field | Type | Limits | Source |
|---|---|---|---|
| `id` | id | unique | `id` |
| `symbol` | id | a symbol of the home | `dev` |
| `name` | text | 1–80 | `name` |
| `source` | `{ reading }` | a reading of the rule's symbol | `read` / `src` (Ficha m:6085, Ajustes m:9476) |
| `op` | `>`, `<`, `=`, `!=` | | `op` (`≠` in the mockup) |
| `value` | number or text 1–64 | `>` and `<` need a number | `val` / `value` |
| `minutes` | whole number | 0–1440 | `dur` |
| `severity` | `info`, `warn`, `crit` | | `sev` |
| `notify` | true/false | | `phone` / `notify` |
| `on` | true/false | | `on` |

## Now: starred automations

`automationsInNow`: the automations starred in Automatizaciones (`AUTO20`, m:9842–9850) and shown
in Now's automations block, by entity id. When HA renames an automation's entity id the server
updates the list (as it does for deleted buttons). Timer shortcuts are kept in each timers block
(see [Panels](#panels)); there is no home-wide list.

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

A symbol's drawn size = the home's size (`size.whole` over the whole house, `size.space` inside a
space; clamped to `min`–`max` when `grow`, m:3023) × the symbol's `look.scale` (or
`look.roomScale`) ÷ 100 («Cada símbolo puede tener igual su propio tamaño», m:2957).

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
| `readings` (map key → shown) | `readings` (list of `{ id, entity, attribute }`, the key becoming the id) |
| `QUICK22` `{ dev, key, min }`, `b.quick` | timers block `shortcuts`: `{ minutes, action: { do: 'key', symbol, key } }` |
| `DEVKEYS20` key ids (`fanm`, `up`, `s1`, `volup`…) | `TYPE_KEYS` keys (`fan_only`, `temp_up`, `speed_1`, `volume_up`…) |
| a piece's `fn` and its `cmds` slot | a button's function, `<fn>` or `<fn>.<part>` (on the server, with the control) |
| block ids `b100`… (`nb()`) | `t-<type>` for a template's blocks, `b-<random>` for added ones |
| `ACTS20` `scene:…`, `open:…` | shortcut `action` `{ do: 'scene', entity }`, `{ do: 'open', symbol }` |
| block `src`, `sub` (entity) | `source`, `sub` (SourceRef) |
| block `dev` | `symbol` |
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
a symbol's own controls and readings). That a control, button or piece exists on the server is
checked by the save command in stage 3, which has the controls at hand.

Run `withDefaults` first ([How the document grows](#how-the-document-grows)). The invalid examples
are the cases of `cases.json`; there is no folder of invalid homes.

## Fixtures and tests

| File | What |
|---|---|
| `tests/fixtures/app-schema/valid/minimal.json` | the smallest valid home |
| `tests/fixtures/app-schema/valid/size.json` | 25 spaces, 40 symbols (6 data items each, 2 side pieces on those with a control), 10 own panels: about 180 KB, well under 3 MiB; built by `make.mjs` |
| `tests/fixtures/app-schema/valid/full.json` | the home that uses everything: every field, every value of every list, and `''`, `0`, `false`, `null` and empty lists or maps where they are allowed; what the schema checks by shape only names things that do not exist. Saved and read back it must be identical; built by `make.mjs` |
| `tests/fixtures/world-demo.json` | an invented demo home: 6 spaces, 2 backgrounds, 30 symbols with at least two of each type and two on each type's panel (on the cover panel one with a control and one without; an IR-only air; a tv whose main entity is a `remote`; two purifiers whose switches the type's panel shows; a climate with the humidity first; a plant whose main entity is `plant.*`; a ceiling fan whose remote has a fan part and a light part), every block type, 2 own panels, 4 alert rules |
| `tests/fixtures/world-demo-ha.json` | the demo's invented Home Assistant: the state and attributes of every entity the demo names (the blinds and a tv with a device class), the registry's translation keys, and every control with its buttons as the controls list gives them (`ControlButton`) and pieces; `equipment`, the single list of transmitters, receivers and microphones (`docs/hm-ui-model.md`) |
| `tests/fixtures/plan-images/` | the demo's invented plan images (its two backgrounds, light and dark), drawn from its spaces by `make.mjs`, which also writes their `sha256` into `world-demo.json` |
| `tests/hm-ui/demo-world.mjs` | the demo as the interface receives it (`env.world`: `{ home, ha, images }`, each image as a `data:` address), for the browser tests and `npm run build:maqueta` |
| `tests/fixtures/app-schema/cases.json` | edits to those homes, each with the exact problems (path and code) it must give; a case with none must stay valid. An edit sets, deletes or pushes a value, or `zones` fills every space with the biggest zones; a case with `"defaults": true` runs `withDefaults` before the check |
| `tests/fixtures/app-schema/limits.json` | `LIMITS`, every list of allowed values, `FIELD_DEFAULTS`, `TYPE_KEYS` and the button functions (`functions`: the catalogue, the RF roles, and names each side must take or refuse), read by both test suites |
| `tests/fixtures/app-schema/rounding.json` | shares and their rounding, which `normalizeHome` and `normalize_home` must both give |
| `tests/fixtures/app-schema/make.mjs` | builders with the defaults of a new symbol, block and home; `node tests/fixtures/app-schema/make.mjs` rewrites `size.json` and `full.json` |

`tests/model/app-schema.test.mjs` (Node, part of `npm test`) and
`tests/integration/test_app_validation.py` (pytest) run both validators over every fixture and
expect the same problems. The Node test also checks that everything the demo names exists in
`world-demo-ha.json`, that the demo's reading ids follow the rule, and resolves every key and
reading of each type's panel on every symbol that uses it; it checks every function of
`TYPE_KEYS` against the mockup's `FN` catalogue, the part and signal rules (two parts of a kind,
the ceiling fan's light, a new `hm:` control), each timer case, `KEY_VALUE_SERVICES`, `svgSize`
and the symbol id rule.

## Decided

The questions of the first draft, answered with the external review (`esquema-revision-1.md`):

1. **Background fit:** scale in %, offset in shares of the plan (−1…1), quarter turns; the
   mockup's preview pixels convert by the preview's size (`AjFondo19`, m:9335, m:9362).
2. **Image size:** `ImageRef.w`, `h` stay (raster images need them too); the current homes'
   `box` is in `validation.py` l.922–927.
3. **Plan size:** set by the first background, never by hand (side pieces are in plan pixels).
4. **Space labels:** top-left inside the zone's bounding box (m:7401, m:7508).
5. **Spaces and HA areas:** two spaces may share an area; the interface flags an area that no
   longer exists (m:9390).
6. **Starred automations** by entity id; the server follows an entity-registry rename
   (`AUTO20` m:9847).
7. **Timers** name a symbol's key or an entity's service and live in each timers block
   (`QUICK22` m:9060, `AKEYS20` m:9863, `timers.py` l.42–62).
8. **Where alerts notify:** the home's `alerts.phones`; the picker goes in Ajustes › Alertas
   (m:9480).
9. **Rule sources** are readings of the rule's symbol (`READ` m:6085, m:9476).
10. **Modules are saved per symbol** (`mods`, m:5570).
11. **Block titles:** `''` = the template's title, else the catalogue's (m:8690–8735, `CATALOG19`
    m:8737).
12. **Type panels:** a missing entry is the template; «Volver a como venía» removes it (m:8963).
13. **Own panels no symbol uses are kept**; the interface asks before dropping one (stage 4).
14. **An own panel serves one type** («Símbolos del mismo tipo», m:8960).
15. **Hero scenes for the new types** come in stage 4 as new values of `SCENES` (not a breaking
    change).
16. **Side piece forms** are checked by shape until the design editor (stage 5, `formsOf` m:6039).
17. **A deleted piece:** the server removes the side pieces and `@piece` gestures that name it.
18. **The design's full schema** is stage 5's.
19. **Limits:** 200 symbols, 100 spaces, 24 backgrounds, 60 own panels, 30 blocks per panel, 12
    items per block (48 tiles), 300 rules, 12 data items, 4 side pieces per symbol (`MAX_PLAN` m:3999), 64
    points a zone ring. Only 3 MiB, 48 images and 16384 px come from the server's code.
20. **Icons** are checked by the shape of the name; an unknown name draws a fallback icon.
21. **Several homes:** one document per home; the list and the active home are the server's
    (`HOMES19` m:9399).
22. **The demo home** stays a plain home; its HA is `world-demo-ha.json`.
23. **Size settings combine** as in [Home settings](#home-settings) (m:2957, m:3023).
24. **One centred text:** two `text` items at `c` are allowed; the first is drawn (m:5962).
25. **The size measure:** the server's decides; the browser warns at about 95 %.

From the fourth review (`esquema-revision-4.md`):

26. **Services with values** come in stage 4 (`KEY_VALUE_SERVICES`, [Keys](#readings-sources-and-keys-one-panel-for-many-symbols)).
27. **Several parts on one control:** the control id names the whole control; a key uses a part's
    buttons by the part's entity ([Symbols and controls](#symbols-and-controls)).

## Open questions for stage 3

Only what needs the interface of stage 3 to answer:

1. **Space labels that overlap** another space or a symbol: if stage 3 shows it happens, a
   `label {x, y}` field arrives with a default (the top-left rule).

## What the interface adds in later stages

- **Stage 3:** the path and address inputs of a «Elegir» option row (`@navigate`, `@url`); «Sensor»
  and «Umbral» when «Medido» is chosen; minimum, maximum and whole numbers in every minute stepper
  (`Step19` m:9491 takes any typed value; timers and «deja de responder» 1–1440); the phone picker
  of Ajustes › Alertas; the `readings` and `log` blocks in the block catalogue; a name left empty
  (block title, key, tile, switch, shortcut, option label) shows its default name; the adapter
  reads the controls list's buttons as `{ id, label?, fn, part, partKind, partEntity, hasSignal }`
  (the server already gives `fn` and the part: a stored function, else an RF role's, else `''`,
  and each button's `name`), its fields renamed from the server's (`name` → `label`, `has_signal`
  → `hasSignal`, `part_kind`, `part_entity`); adding a `plant.*` entity adds its attribute readings by itself (`moisture`,
  `conductivity`, `brightness` in lux, `temperature`, as HA's `plant` names its attributes, those it
  has); «Agregar aparato» passes each entity's `preset_modes` to `proposeSymbolType` (`EntityHint`
  has the field); Dispositivos lets the user change what a reading
  is; a type's panel offers only «Este aparato» in its control block; template blocks with fixed
  `t-` ids and added blocks with `b-` ids; a new timers block with the product's list in a type's
  panel and empty in Now and own panels; automatic shortcut names cut to 40 with «…»; a zone
  imported with more than 64 points a ring simplified, with a notice; `app/home/save` with the
  program's version («Recargá la página» on a mismatch) and a reload offer for a home the browser
  cannot read; `normalizeHome` before sending.
- **Stage 4:** asking before an own panel that no symbol uses is dropped; the new types' scenes and
  templates; `timers.py` takes `{ control, button, when?, home, symbol, minutes }` and reads the
  symbol's state with `state_source.py` for `when`; services with values (`KEY_VALUE_SERVICES`).
- **Stage 5:** the creation guide and the Editor's «Qué botón es» fill the `fn` of each IR and
  `hm:` button and of each RF button without a role (an RF blind's); until then those buttons
  serve no key. When a control has fan and light functions, «Qué botón es» puts them in a fan part
  and a light part (with their entities), so the light symbol no longer depends on the loose
  `lightOn…` rule. «Qué botón es» gains a purifier tab (`purMode`), the
  air's pieces (`acTemp`, `acStep`) and the fan's speeds (`fanSpeed6`, `fanSpeed5`), which today
  only the v24 world's pieces use (m:7820–7824, m:7900–7904); IR controls gain parts, named as RF
  parts. When the v24 world is converted, the fan's light piece (m:7900, a `power` piece named
  «Luz») becomes `lightOn`.
- **Stage 6:** showing how much of the 3 MiB a home uses.
