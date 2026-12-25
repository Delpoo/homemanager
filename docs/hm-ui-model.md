# The interface's model of a home

The v24 mockup knew one example device per type: one air conditioner, one TV, one light. Its
screens kept that device's state in globals (`STORE`, `USO_S`, `RDES23`, `PANS23`…) and built it
again from `KINDS` with `makeInit(kind)`. The program shows many symbols of the same type, each
with its own name, place, data, panel and control design. `createModel(world)` is that state for
a whole home, by id. It is the second piece of stage 2, after the home document
([app-schema.md](app-schema.md)).

- **Code:** `src/hm-ui/model/model.ts` (`createModel`, `HmModel`, `KEYS`, `emptyHome`), with
  `ficha.ts` (the Ficha state ↔ the document), `panels.ts` (type panels and own panels),
  `ids.ts`, `coords.ts` and `equipment.ts`. `model.ts` re-exports all of them. Beside it, `session.ts`, `design-session.ts`
  and `saving.ts` ([Saving](#saving)) and `history.ts` ([Undo and redo](#undo-and-redo)).
- **Pure:** no DOM, no React, no Home Assistant connection. It runs in Node for the tests and is
  bundled with the interface by esbuild.
- **Tests:** `tests/model/hm-ui-model.test.mjs`, over `tests/fixtures/world-demo.json` and
  `tests/fixtures/world-demo-ha.json`.

The mockup is the only source. Its names are written as it writes them (`makeInit`, `RDES23`);
«Source» notes give the mockup function and, where the home document's schema already gives it,
its line (`m:LINE`, see [app-schema.md](app-schema.md)). Every example here is invented.

## Contents

1. [Creating the model](#creating-the-model)
   - [How the interface gets it](#how-the-interface-gets-it)
2. [What it replaces](#what-it-replaces)
3. [API](#api)
4. [Subscriptions](#subscriptions)
5. [The Ficha state](#the-ficha-state)
6. [The split of KINDS](#the-split-of-kinds)
7. [Designs by control](#designs-by-control)
8. [Panels](#panels)
9. [Live values](#live-values)
10. [Records](#records)
11. [Indicators](#indicators)
12. [Orders](#orders)
13. [Timers](#timers)
14. [Automations](#automations)
15. [Ids](#ids)
16. [Equipment](#equipment)
17. [Coordinates](#coordinates)
18. [Saving](#saving)
19. [Undo and redo](#undo-and-redo)
20. [The pieces together](#the-pieces-together)
21. [Tests](#tests)
22. [Open questions](#open-questions)

## Creating the model

```ts
import { createModel } from './model/model.js';

const model = createModel(world, { product, random });
```

- **`world`** is what the program's start gets (contract C1, `env.world`):
  `{ home: HomeDocument, ha: { states, controls, registry, equipment, areas }, images }`. Every part may
  be missing. With no world (or no `home`) the model holds `emptyHome()`: the minimal home of
  [app-schema.md](app-schema.md), no spaces, no symbols, a 1200 × 800 plan.
- **`home`** is taken as it comes, with `withDefaults` filling the fields the schema lets be
  missing. Check it with `validateHome` before; the model never repairs a home.
- **`ha`**:

  | Field | Shape | What the model uses it for |
  | --- | --- | --- |
  | `states` | `{ [entity]: { state, attributes } }` | The value of each reading (`readTable`), an entity's name (`friendly_name`). |
  | `controls` | `{ [controlId]: { buttons, pieces, name?, design? } }` | The program's one list of controls (`rf:…`, `ir:…`, `hm:…`). `name` is the owner's name of the control (else the id after its prefix); `design` is its Editor design (`MockDesign`), else the type's template. |
  | `registry` | `{ [entity]: { translation_key?, area_id?, … } }` | An entity's Home Assistant area (`area_id`), for `placeOf`; the rest is kept for the parts. |
  | `equipment` | `Equipment[]` | The one list of emitters, receivers and microphones ([Equipment](#equipment)). |
  | `areas` | `{ [area]: { name } }` | Home Assistant's areas: the place shown where a symbol or equipment has no space (`areaName`, `placeOf`, `equipmentSpace`). |

  `name` and `design` of a control are new in this contract and optional: a world without them
  works. Each button is a `ControlButton` ([app-schema.md](app-schema.md), «Symbols and
  controls»); its optional `label` is the name it shows, kept as the world gives it.
  `buttonLabel(button, cmdLabel)` gives the name to show: the `label` when set, else the
  function's name.
- **`images`** is `{ [sha256]: url }`: the address of each image the home's backgrounds name
  (`data:` addresses in the tests and the demo; from the server's `image/get` from stage 3).
- **`product`** holds the tables that ship with the program and are the same for every home:
  `KINDS` without its example device, `SHOW_DEFAULT`, `STATE_COLORS`, `ANIM_DEF`, `KIND_COLOR`,
  `fromTemplate`, `valsFor` and the template panels. The interface passes the parts' tables; the
  tests pass a small stub. Missing tables are empty (`EMPTY_PRODUCT`), so the model also runs
  without the parts.
- **`random`** gives the random part of new ids; `Math.random` when missing. The tests pass a
  seeded one.

### How the interface gets it

- **The host** (`src/hm-ui/host/host.ts`) takes the home as `mountOptions.world` and passes it to
  `start(env)` as `env.world`, with `env.createModel`. With none it shows an empty home (its top bar shows no name).
- **Or joined with its saving:** `mountOptions.join`, a function that gets the product tables and gives
  `joinHome`'s result ([The pieces together](#the-pieces-together)). The interface then uses its model, and draws again
  when another version of the home is put in place. Unmounting closes it. With `world`, or nothing, all is as in the
  mockup.
- **The sidebar panel** (`panel-class.ts`) joins the server's home by itself through `hass.connection`, with its drafts,
  when it is registered with `config: { saving: true }`. It shows the home once it was read. The integration registers it
  with `config={}`, so in Home Assistant it still reads and saves nothing; the tests ask for it (`hm.openReal`, over
  `tests/browser/fixtures/hm-ui-server.js`; `hm.openSaved` passes `join` directly).
- **The parts** build the model the first time something asks for it (`homeModel()` in
  `01c-componentes.js`), never while they load. They hand it the product tables they own: `KINDS`
  without the example device, `SHOW_DEFAULT`, `STATE_COLORS`, `ANIM_DEF`, `KIND_COLOR`,
  `fromTemplate` and `valsFor`.
- **The symbol on show:** `STORE.sel` is the id of the symbol the Ficha, Uso's sheet and the Editor
  show, and `STORE.kind` its type. `storeSymbol(id)` puts a symbol there; `symbolOfType(type)` gives
  the first symbol of a type (`''` when the home has none); `storeKind(type)` is `storeSymbol` of
  that first symbol, or the type's own start when there is none.
- **Tests and the private comparison** use `storeSymbol(symbolOfType(type))` where the mockup picked
  a type's example device, and `storeSymbol(id)` for any symbol.
- **The Ficha state:** `makeInit(kind, id)` is `ficha(id)` of that symbol, of the symbol on show
  when it has that type, or of the type's first symbol (`symbolFor(kind)`). Only a type the home has
  no symbol of gets `productInit(kind)`: the type's template, with no name, entity, readings' values,
  rules or controls.
- **Readings:** `READ` is `readOf(kind, id)`, built from `readTable(id)`. The interface writes
  «where it reads from» as the entity's name (`nameOf`), and for an attribute the reading's own
  name after it (`Living room AC › temperature`). With no symbol, `readOf` gives the product's
  readings with no source and no value. With a symbol, a reading of its type that the symbol does not
  have comes after its own, also empty, since the Ficha reads every reading of its type. A data item
  or an alert whose source is an entity (`climate.x`, `sensor.x#attribute`) has its own row, read
  from `ha.states` (`entityRead`). A state that `STATE_NAME` does not know is shown as its own
  text (`stateName`). `READ` is shared by the screens, which all stay drawn, so a symbol (`Sym`)
  draws with its own table and gives the shared one back; a reading with no value shows «—».
- **Everything else it showed of the example device** comes from the home: the position on the plan
  from the Ficha's `posX`/`posY` and `planSize()`; the picker of entities from every entity of
  `ha.states` in the type's domains (`DEVICE_DOMAINS`), the symbol's own first; a remote's design from
  the symbol whose controls hold that remote (not `hm:` ones); the links a new fan remote starts with
  from the type's first symbol; Uso's symbols, side pieces, rooms and layers from `symbols()`,
  `home().spaces` and `layerOf`; emitters and microphones from `emitters()` and `microphones()`.
  `KINDS` keeps only the product: names, icons, reading tables without source or value, data,
  templates.

### Controles

- **The learned controls** (`REMOTES`, `REMOTE_KIND`) are filled once from `ha.controls`, when
  the model is built (`loadRemotes`): only `ir:` and `rf:` ones, as v24's list had (HomeManager's
  own `hm:` controls stay in their symbol's Ficha), under the control's whole id (`ir:living-ac`):
  `ir:x` and `rf:x` are two controls.
  A control's buttons with a signal are its learned buttons, named as the mockup named them: the
  button's `label`, else the text of its function (`fnCmd`: `temp.up` → «Temp +»). Its type is
  the type of the first symbol that uses it, else its design's `tmpl`, else the type whose
  catalogue (`FN_CAT`) holds most of its buttons: always one of the six types the Editor draws
  (`KINDS`), so a purifier's or a custom symbol's control is drawn with one of them. Any other
  type's icon falls back to a plain one (`kindIc`). What the wizard creates and duplicates is added
  to the same lists.
- **The control on show** with none chosen is the first of the list (`firstRemote`); the
  microphone a new confirmation starts with is the first one (`firstMic`). A control's page, its
  history or its confirmation with no such control shows the list instead.
- **The plan** is the home's background (`PlanBg`), the spaces' names (`rooms3`) and the symbols
  that have a learned control, at their position (`planPx`), each opening its first learned
  control. The stage clips (`overflow: clip`), as Uso's, so a focused symbol never scrolls it.
- **The create wizard**: its «Home Assistant device» list is every entity of `ha.states` in the
  types' domains (`DEVICE_DOMAINS`), with its name, its integration (`registry[entity].platform`)
  and its area; with none, the wizard still works (Home Assistant commands then have no device).
  A template's light key of another type (the fan's light) drives the symbol's own `light.*`
  entity when it has one ([Designs by control](#designs-by-control)).
- **Not from the home yet** (stages 3 and 4): which emitter learns and which sends a control, its
  signal's protocol, whether it sends its whole state, the «Did it respond?» settings and readings
  (`CONFIRM`, `Confirm22.*`), the history, the libraries and the protocols. The app shows them
  empty; the private comparison keeps the mockup's values.

### Ficha

- **Each symbol has its own Ficha** by id (`storeSymbol(id)`, from Uso's «Edit symbol»), so two
  symbols of one type never share one.
- **The plan** is the home's, as Uso's and Controles': the background (`PlanBg`), the spaces'
  names (`rooms3`) and the home's other symbols as small icons at their position, leaving out the
  ones within 90 px of the symbol. The stage clips (`overflow: clip`).
- **The space menu** lists the spaces drawn on the plan (those with a zone), in the home's order,
  and the symbol's own space when it has no zone, then «No space».
- **The position** shows two decimals of where the symbol is (`Share2`); what one types stays as
  typed until it is set (Enter, leaving the field, the arrows), so the field never jumps.
- **Where a reading comes from**, in its code form: the entity, and `· attribute` when it reads one
  (`code` in `readOf`'s table).
- **The device lists**: «Link a device» lists the entities of the types' domains
  (`DEVICE_DOMAINS`, as the create wizard), each with its place (`entityPlace`) and its readings
  (`entityReadings`), and the learned controls with their place (`controlPlace`). «Add device»
  lists the entities a symbol can show (`ADDABLE_DOMAINS`), by place: the home's spaces in their
  order, then other areas, then «No space»; one that a symbol already has says «On the plan».
- **«Full control»** offers «Open in Controls» only for the symbol's own learned control (`ir:`
  or `rf:`), and opens that one; HomeManager's own control (`hm:`) offers «Edit» only. Uso's
  pencil keeps the Ficha being edited when it is the same symbol's.

### Paneles

- **The blocks are the home's:** Now shows `panels.now.blocks` and a type's panel its entry in
  `panels.types` (`panel(ref)`), or its template when it has none. The screen draws its own block
  shape (`src`, `ctl`, `act`, `quick`…), which `screenBlock` makes from the document's and `docBlock`
  turns back ([Panels](#panels)); the part reaches them as `panel(ref).screen`.
- **Document → screen → document comes back identical.** `homeWithPanels22()` gives the home with the
  panels as the screen has them: the model's own home when nothing changed. The save sends that;
  until it calls it, Paneles changes only its working copy. That copy (`PANS23.panels`) is read once:
  whatever puts another home in the model must drop it, or it would go back over the new home's panels.
- **An emptied Now stays empty.** A new home starts with the product's Now template (`emptyHome`),
  so a home's Now is drawn as it is, with no blocks too; «Volver a como venía» brings the template
  back. Only a start with no home at all shows the template by itself, until the interface passes
  `panelTemplate` in its product tables and the empty home brings it.
- **A new shortcut has the action its editor shows**: the first of the list, or in a type's panel
  the first scene or automation, since that panel names no symbol. The schema refuses a shortcut
  with no action, so it cannot be born with none. When there is nothing to offer, its editor says
  «Sin acción» / «No action» and the document refuses it until one is picked.
- **An edit writes its own field only.** Changing how a control looks keeps its buttons, choosing the
  same control or device again changes nothing, turning «Humidity below» off and on gives back what it
  read, and a button the shown symbol cannot do stays in the list. Titles stop at 60 characters, the
  names of items and buttons at 40, and a timer's minutes at 1440.
- **Not shown yet:** own panels (`panels.own`). Paneles, like the mockup, has no door to one, only
  «Give it its own panel» and «Use on another symbol». They come back from `homeWithPanels22()` as
  they were.
- **A type's panel shows «Este aparato»**: the first symbol that opens it (`symbolsWithPanel`), or
  the one opened from «On now». Its header names that symbol; its scene and its Control block read
  that symbol's state.
- **One state per symbol**: what Home Assistant says ([Live values](#live-values)), so two fans never share one. A value
  nobody reports is `—`. Only a type's panel that no symbol uses shows example values, and only in «Edit» (`PAN_ST0`).
- **«Use» sends what «Uso» would** ([Orders](#orders)) and shows only what is reported: no tap changes a value by
  itself, and a device stays in «On now» until Home Assistant reports it off. «Edit» sends nothing, not even by the
  keyboard.
- **«Symbols with this panel»** comes from the model; «Give it its own panel» takes a symbol off the
  list and «Use on another symbol» offers the symbols of the type that open another panel. Both
  change the working copy only, like the blocks (saving them is stage 3: `giveOwnPanel`, `useOn`).
- **The Control block names its symbol** (`ctl`: a symbol id); `''` is «Este aparato», the panel's
  symbol, as in the type templates. A new one in Now takes the first light. A type's panel that no
  symbol uses draws no control in it (`dev20` finds a symbol by its id or its type, never another one). «Which remote» lists
  «This device», then the symbols with a learned control (IR or RF), then the others.
- **Its keys** are the type's (`DEVKEYS20`, with the document's ids) that the symbol can do
  (`symbolKeys`, resolveKey); a full block's extra keys leave out `fullKeys`. «Off» is offered only
  in timers and automations.
- **«On now»** lists the symbols of the types with a power key that are on, or assumed on, in the home's order, each with
  its state in words; a row opens the symbol's panel when it uses its type's panel. «Turn all off» sends one order to
  each and counts them: confirmed, not confirmed, with a problem.
- **A switch** is the entity its item names, or the one of that reading of the panel's symbol (`srcEnt22`). An entity
  Home Assistant does not have, or an attribute, is `—` and cannot be switched.
- **Timers** run on the server ([Timers](#timers)): a shortcut starts one in «Use», and the ones that run are listed over
  the shortcuts. **Automations** ([Automations](#automations)) are those that the home stars (`automationsInNow`), in its
  order; one that Home Assistant does not have stays there as «No data». A device with no panel of its own (a TV, a robot)
  says that it does not open from here.
- **The space menus** («Space» of Alerts and On now) list the home's spaces, each with its icon
  (`Space.icon`), as Uso's space bar does.
- **A shortcut's actions** are Home Assistant's scenes (`scene.*`) and automations
  (`automation.*`), «Open» each symbol with keys, and the first two keys of each that it can do.
  Each shortcut shows its own action; one the list does not name (a service) shows its entity.
- **Stays until later:** the type templates' sources and saving the blocks (stage 3 writes the
  templates and saves), and the Control block drawn as the
  mockup's simple control in «Full» (the real control with its design: stage 3).

### Ajustes

- **The mini plan** draws the home's background (`PlanBg`), the names of the spaces with a zone and
  the home's symbols in their place, each with its icon, its layer (`layerOf`) and its link mark
  (linked when it has an entity or a Home Assistant device). The room button is the first space
  with a zone, and zooming on it grows the plan from that space's corner.
- **Spaces** lists the home's spaces with their Home Assistant area; the area menu lists
  `ha.areas`.
- **Backgrounds** lists `home.plan.backgrounds`, the active one marked; a background with an image
  shows it in its thumbnail.
- **Alerts** lists `alerts.rules`, one list with the Fichas' (`docs/app-schema.md` «Alerts»), grouped
  by reading (`temperature` and `humidity` keep the screen's `temp` and `hum`), and `alerts.general`.
  A new alert names the home's first symbol that offers the chosen reading. A kind of alert that no
  symbol can give is off, and so is, in the device menu, each symbol without the alert's reading: the document
  refuses such a rule, and with it the save of the whole home.
- **Stays until later:** saving what Ajustes changes (stage 3), the units of a rule's value from the
  symbol's reading (stage 3; `AL_READS` still names the mockup's symbols) and the host reading the
  areas from `hass` (stage 4).
- **Nothing is told as done that was not.** What is not wired yet says «Does not work yet», changes nothing on the
  screen and counts no change: creating a home or the missing areas, drawing the areas, applying the review, the plan's
  copy and this device's own view.
- **«Automations»** lists the ones that Home Assistant has, and then the new ones. One that opens is read from Home
  Assistant and edited, or says «It is edited in Home Assistant» ([Creating and editing them](#creating-and-editing-them)).
  What changes, a new one and a deletion wait for «Save», with the rest of the plan's changes, and are listed as
  «Automation · name»; one not saved is not active, starred nor run. A new one is active as soon as it is saved. The star
  is the home's (`automationsInNow`): a change of the home to save. Without the orders nothing of this is sent: a new
  automation is a draft of this page.
- **Undo and redo** of the top bar, Ctrl+Z and Ctrl+Y go through the changes of the automations while that page is open,
  and only those: not the star, nor the rest of the home, whose undo is not wired yet.
- **«Timers»** are the server's, whoever started them ([Timers](#timers)).
- **«Home status»** is counted from Home Assistant's states ([Indicators](#indicators)).
- **What nobody has said is «No data»** and `—`: the timers until the server lists them, the symbols outside the
  spaces, and a condition over an entity that nobody has. Day or night is Home Assistant's `sun.sun`, not this device's
  clock.

## What it replaces

| Mockup | Model | Notes |
| --- | --- | --- |
| `STORE.kind`, `STORE.sel` | `selected()`, `select(id)`, `selectType(type)` | The selection is a symbol id. `selectType` picks the first symbol of a type, as the type bar and the test hook `kind(k)` did. |
| `STORE.s`, `storeKind` | `ficha(id)`, `setFicha(id, patch)`, `resetFicha(id)` | One Ficha state per symbol. |
| `makeInit(kind)` | `ficha(id)` (built from the document), `addSymbol(type, init)` (a new symbol) | [The Ficha state](#the-ficha-state). |
| `KINDS[kind]` | `product.kinds[type]` and the symbol | [The split of KINDS](#the-split-of-kinds). |
| `READ = KINDS[kind].read` | `readTable(id)` | By the document's reading ids, with each value from `ha.states`. |
| `USO_S` | `ficha(id)` | What Uso showed of «the» device of a type. |
| `CTL_KIND` | `symbol(id).type` | |
| Uso's `useState` per type | `liveValues(id)` | [Live values](#live-values). |
| Paneles' `st` | `liveValues(id)` | [Live values](#live-values). |
| `RDES23`, `designOf23`, `openRemote23` | `designKey(symbolId)`, `design(key)`, `setDesign(key, patch)` | [Designs by control](#designs-by-control). |
| `dupRemote20` | `copyDesign(from, to)` | |
| `PANS23`, `template19`, `SYMS22`, the list of uses | `panel(ref)`, `panelOf(symbolId)`, `setPanelBlocks`, `symbolsWithPanel`, `symbolsFreeFor`, `giveOwnPanel`, `useOn`, `resetPanel` | [Panels](#panels). |
| `BID`, `nb` | `newBlockId(type, from, ref)`, `newId(prefix)` | [Ids](#ids). |
| `EMIT19`, `em19`, `MICS20`, `MICS` | `equipment()`, `emitters()`, `microphones()`, `equipmentById`, `equipmentSpace` | [Equipment](#equipment). |
| `LAYER_OF` | `layerOf(id)` | `infra` is a symbol's property (v19-9). |
| `U_DEV`, `U_PLAN`, `U_PLAN_AT` | `symbols()`, `symbol(id).position`, `symbol(id).pieces` | Many devices and controls per symbol (v16-4, v11-7). |
| Uso's `S`, `TX`, `TY`; Ajustes › Fondo's preview | `coords.ts` | [Coordinates](#coordinates). |

## API

`createModel(world?, options?)` returns an `HmModel`. Reads return the current value; writes make
a new home (the old one is never edited) and tell the subscribers.

**Home and world**

- `home()`: the home document now. `ha()`: the world's Home Assistant part. `product`: the tables.
- `replaceHome(next, edit?)`: another version of the home in its place (see [Saving](#saving)). What the interface kept
  of each Ficha goes with the old one; the symbol on show stays if the new home has it. With `edit` it is this same home,
  changed here in a place that has no write of its own (a setting, an alert rule): the Fichas stay as they are and the
  change can be undone ([Undo and redo](#undo-and-redo)).
- `alerts()`: the home's active alerts, in the server's order; null while it has not said ([Live values](#live-values)).
- `replaceWorld(world)`: what Home Assistant has now ([Home Assistant's changes](#home-assistants-changes)).
- `planSize()`: the plan's size in plan pixels.

**Symbols by id**

- `symbols()`, `symbol(id)`, `symbolsOfType(type)`, `firstOfType(type)`.
- `updateSymbol(id, patch | fn)`: any change of the symbol's document.
- `moveSymbol(id, share, grid?)`: a new place in shares, rounded to 5 decimals, kept inside the
  plan and snapped to the grid of Ajustes if one is given.
- `addSymbol(type, init)`: a new symbol of a type with the product's defaults; returns its id.
  `init` gives at least `name`; it may give `space`, `position`, `entities`, `controls`,
  `readings` and `haDevices`. The product's starting data items are kept only where the symbol
  offers their reading.
- `newSymbolId(entity, name)`: the id `addSymbol` would give (from the entity, else the name,
  made unique with `-2`, `-3`…).
- `layerOf(id)`: `devices` or `infra`.

**Devices and controls of a symbol**

- `entitiesOf(id)`, `controlsOf(id)`: in order, the first being the main one.
- `linkEntity(id, entity)`, `unlinkEntity(id, entity)`: unlinking also unticks the readings that
  read from the entity, drops the data items and the symbol's alert rules that use them, and
  clears `stateSource` if it pointed there.
- `linkControl(id, controlId)`, `unlinkControl(id, controlId)`: unlinking also drops that
  control's side pieces and the gestures that pressed one of its pieces.
- `symbolsUsingControl(controlId)`: the symbols that list a control.
- `nameOf(id)`: a control's or an entity's name for the Ficha, else the id.

**The Ficha**

- `ficha(id)`: the Ficha state of a symbol ([The Ficha state](#the-ficha-state)). The same object
  is returned until something it is built from changes.
- `setFicha(id, patch | fn)`: writes the state back; each field goes where it lives (the symbol,
  the home's alert rules, the palette, the control's design or the interface).
- `resetFicha(id)`: forgets the symbol's interface state.
- `readTable(id)`: the readings the Ficha lists (the mockup's `READ`), by the Ficha's reading key
  (`temp`, `hvac`…): the product's name, unit, kind and range, plus `entity` and `attribute` (where
  it reads from, for the interface to write that text in each language), `src` (that text as one
  fallback) and `v` (the value now, a number where it reads as one).

**Designs**

- `designKey(symbolId)`, `design(key)`, `setDesign(key, patch | fn)`, `copyDesign(from, to)`
  ([Designs by control](#designs-by-control)).

**Live values**

- `liveValues(id)`, of a symbol or of an entity ([Live values](#live-values)).

**Panels**

- `panel(ref)`, `panelOf(symbolId)`, `setPanelBlocks(ref, blocks | fn)`,
  `symbolsWithPanel(ref)`, `symbolsFreeFor(ref)`, `giveOwnPanel(symbolId)`, `useOn(symbolId,
  ref)`, `resetPanel(ref)` ([Panels](#panels)).

**Ids**

- `newBlockId(type, from?, ref?)`, `newId(prefix, taken?)` ([Ids](#ids)).
- `resolveKey(symbolId, key, use?)`: what a key does on the symbol (resolveKey, with its controls'
  buttons from `ha.controls`); `symbolKeys(symbolId)`: the type's keys that do something on it;
  `fullKeys(type)`: what a full Control block draws for a symbol with no control (`FULL_KEYS`).

**Equipment**

- `equipment()`, `emitters()`, `microphones()`, `equipmentById(id, kind?)`,
  `equipmentSpace(e)` ([Equipment](#equipment)).

**Coordinates and the background**

- `symbolAt(id, view)`: where a symbol is drawn in a view, in view pixels, or null
  ([Coordinates](#coordinates)).
- `images()`: the world's images by sha256.
- `background(dark?)`: the background in use (`plan.active`) for the theme: `{ background, image,
  url, rect }`, or null when the home has none. `image` is the dark image in a dark theme if there
  is one, else the light one (and the other way); `url` is its address, `''` while the world has
  none; `rect` is where it sits over the plan.

**Subscriptions**

- `subscribe(key, fn)`: returns the function that stops it ([Subscriptions](#subscriptions)).

## Subscriptions

A screen listens only to what it shows. `KEYS` names what can change:

| Key | Changes when |
| --- | --- |
| `KEYS.home` (`home`) | Anything in the home document. |
| `KEYS.select` (`select`) | The selected symbol. |
| `KEYS.panels` (`panels`) | Any panel's blocks, the own panels, or the panel a symbol opens. |
| `KEYS.symbol(id)` (`symbol:<id>`) | The symbol's document, its alert rules, its Ficha's interface state, the design its Ficha shows, or the palette (every symbol); what Home Assistant has of an entity it shows, a control it uses or its place; what is assumed of it. |
| `KEYS.control(id)` (`control:<id>`) | A control's design, or its name, buttons, pieces or revision (also told to every symbol that uses it). |
| `KEYS.entity(id)` (`entity:<id>`) | An entity's state, its attributes or its row in the registry. |
| `KEYS.designs` | Any design. |
| `KEYS.states`, `registry`, `controls`, `areas`, `equipment`, `images`, `alerts`, `assumed`, `timers` | Any of that part of the world. |
| `KEYS.replaced(what)` (`replaced:<what>`) | Told beside the others when it was no edit: another version of the home (`what` is `home`) or of a design (its key) was put in place. |

One change calls each subscriber once, after the new state is in place. A write to the document
or a design that changes nothing tells no one; a Ficha write always tells its symbol, since its
interface state may have changed. The subscriber is given the set of all the keys that changed.

### Home Assistant's changes

`replaceWorld(world)` is the way in for what changes while the interface is open: states, controls, registry,
equipment, areas, images, the active alerts and what is assumed of the symbols that only send. It takes the adapter's `world()` whole ([hm-ui-adapter.md](hm-ui-adapter.md)), compares it
part by part with what was there and tells only the subscribers of what differs. A part that is missing stays as it was.

- **The world's `home` is ignored.** The saving decides when another version of the home is shown (`replaceHome`), so an
  unsaved edit is never lost here. The selected symbol and the Fichas' interface state stay too.
- **Designs:** one that nobody edited here follows its control; an edited one stays. Edited means different to save:
  opening a piece in the Editor is not an edit (`sameDesign`, `design.ts`).
- **A state written again** with a new time and nothing else is no change.
- **Images:** those the home on show names stay, even when the server's newer home does not name them any more.

`joinHome` calls it ([The pieces together](#the-pieces-together)); the panel still opens with the world it is given.

## The Ficha state

`ficha(id)` is what `makeInit(kind)` gave the Ficha, for one symbol: the same field names, so the
parts read it as before, with its values from the symbol, the home and the control's design.
`setFicha` writes it back field by field. The round trip is exact: a home read into every Ficha
and written back is the same home (`tests/model/hm-ui-model.test.mjs`, «document → Ficha →
document»).

- **Reading keys.** The document names readings by what they measure (`temperature`, `state`,
  `volume_level`…), the same on every symbol of a type, so one type panel finds the same reading
  on every symbol ([app-schema.md](app-schema.md), «Readings»). The Ficha speaks the product's
  keys, as `makeInit` did (`temp`, `hvac`, `vol`…): in `readings`, in each data item's and alert's
  `src` and in `readTable`. `READING_IDS` maps the product's keys to the document's ids;
  `readingKeys(type, ids)` goes both ways for one symbol. A reading the product has no key for
  keeps its id. Only `readingRefs` holds the document's ids.
- A data item's or an alert's `src` is a reading key (no dot) or an entity (`sensor.x`, or
  `sensor.x#attribute` for an attribute). The model writes the Ficha's alerts back with
  `fichaAlerts(state)`, which turns their keys back into reading ids.
- **Controls by their whole id.** `remote` is the id of the first control that is not
  HomeManager's own (`ir:study-ac`), `''` when there is none: a lamp whose only
  control is `hm:lamp` (which holds its side pieces) has `remote: ''` and `via: 'ha'`. `links` is
  `null` unless there is more than the remote; then it lists every control but HomeManager's own,
  the remote first, by whole id, and then the extra devices (`ha:<entity>`). `controlIds` keeps the
  document's ids: on the way back HomeManager's own controls
  stay where they were, and a new control gets its kind from its `via` (`ir:`, `rf:`, else
  `hm:`).
- An entity in `entities[1…]` that a reading names (an air conditioner's power sensor) is shown
  as that reading, not as a link, as `KINDS` had it. On the way back `entities` keeps the main
  device, the `ha:` links and the entity of every ticked reading, in the order the document had
  them (`entityOrder`); a new one goes last. Unticking a reading takes its entity out unless a
  link or another ticked reading names it. An entity that was a link and then gets a ticked
  reading is shown as the reading from then on.
- `controls`, `canvas` and `tmpl` are the design of the control in `ctl`
  ([Designs by control](#designs-by-control)). A piece's `plan` is where it sits beside this
  symbol: the same control on two symbols has one design and two placements.
- Changing `ctl` only changes which design the Ficha shows; the write that changes it does not
  touch any design.

### Every field of makeInit

`FICHA_FIELDS` (in `ficha.ts`) says where each field of the state lives. A test checks it covers
every field of the mockup's `makeInit` and every field of a symbol.

| Field | Lives in | Path |
| --- | --- | --- |
| `id` | symbol | `id` |
| `kind` | symbol | `type` |
| `name` | symbol | `name` |
| `icon` | symbol | `icon` |
| `room` | symbol | `space` |
| `posX` | symbol | `position.x` |
| `posY` | symbol | `position.y` |
| `mobility` | symbol | `mobility` |
| `infra` | symbol | `infra` |
| `panel` | symbol | `panel` |
| `device` | symbol | `entities[0]` |
| `remote` | symbol | `controls`: the first that is not `hm:`, by its whole id (`ir:study-ac`); `''` if none |
| `links` | symbol | `null`, or when there is more than the remote: every control that is not `hm:` (its whole id, the remote first) and the `entities[1…]` that no reading names (`ha:<entity>`) |
| `haDevices` | symbol | `haDevices` |
| `standalone` | symbol | `standalone` |
| `readings` | symbol | `readings`: the ticked ones, by the product's key (`temp` ↔ `temperature`, `readingKeys`); entity and attribute from `readingRefs`; their entities stay in `entities` |
| `stateEntity` | symbol | `stateSource.entity` |
| `stateAttr` | symbol | `stateSource.attribute` |
| `feedback` | symbol | `stateSource.readingType` (optimistic ↔ reported, transmitter ↔ sendOnly) |
| `stateSensor` | symbol | `stateSource.sensor` |
| `stateThreshold` | symbol | `stateSource.threshold` |
| `mods` | symbol | `modules` |
| `scale` | symbol | `look.scale` |
| `roomScale` | symbol | `look.roomScale` |
| `opacity` | symbol | `look.opacity` |
| `shape` | symbol | `look.shape` |
| `color` | symbol | `look.color` |
| `symStyle` | symbol | `look.style` |
| `data` | symbol | `data` (`src` ↔ `source`, a reading by its key; `decimals` text ↔ number; `open` is interface state, the first item open at first) |
| `anim` | symbol | `anim` |
| `alertLook` | symbol | `alertLook.anim`, `.border`, `.mark`, `.pos` (`halo` comes from `anim`) |
| `sevColors` | symbol | `alertLook.colors` |
| `tap` | symbol | `gestures.tap.do` (a piece id ↔ `@piece` plus `piece`) |
| `tapX` | symbol | `gestures.tap.path`, `url`, `mobile`, `fallback`, `control`, `piece`, `options` (`fbPath` is dropped) |
| `hold` | symbol | `gestures.hold.do` |
| `holdX` | symbol | `gestures.hold.*`, as `tapX` |
| `pieces` | symbol | `pieces` (the side pieces of every control of the symbol) |
| `alerts` | home | `alerts.rules` where `symbol` is the id (`src` ↔ `source.reading` by its key, `dur` ↔ `minutes`, `sev` ↔ `severity`, `≠` ↔ `!=`) |
| `mine` | home | `settings.palette` («Mi paleta», shared by every symbol) |
| `controls` | design | the pieces of the design of `ctl`; each `plan` ↔ the symbol's side pieces of that control |
| `canvas` | design | the design's canvas |
| `tmpl` | design | the design's template |
| `via` | derived | from the remote's control: `ir`, `rf`, else `ha` |
| `controlIds` | derived | `controls`, the document's ids (the way back of `remote` and `links`) |
| `entityOrder` | derived | `entities`, in the document's order (the way back keeps it) |
| `ctl` | interface | the control whose design the Ficha shows (`controls[0]` by default) |
| `readingRefs` | interface | every reading the Ficha knows, ticked or not |
| `ctlVal` | interface | the value each piece shows now (the product's `valsFor`) |
| `palette` | interface | the palette tab |
| `devOn` | interface | on or off in the Ficha's own preview |

The rest of the state is interface only and starts as the mockup's `makeInit` starts it (`'…'`
being an empty text, `false` or `null`): `use`, `symSel`, `toast`, `help`, `flash`, `open`,
`colOpen`, `undo`, `picking`, `addingData`, `test`, `simulate`, `gPick`, `ctlUndo`, `adding`,
`ask`, `useView`, `dsel`, `dtab`, `dmode`, `dundo`, `dredo`, `cpview`, `cpRemote`, `fixedOk`.
Unknown fields a part adds are kept with the interface state of the symbol. Interface state is
never saved ([app-schema.md](app-schema.md), «Interface state, never saved»).

## The split of KINDS

The mockup's `KINDS` mixed what the program ships with what one home has. The model splits them:
the **product** part is `product.kinds[type]`, the same for every home; the **world** part is
each symbol and the world's Home Assistant.

| Field of `KINDS[kind]` | Part | Where it is now |
| --- | --- | --- |
| `name` | world | `symbol.name` (one text, as the owner wrote it) |
| `icon` | product | `product.kinds[type].icon`, then `symbol.icon` |
| `entity` | world | `symbol.entities[0]` |
| `room` | world | `symbol.space` |
| `at` | world | `symbol.position` |
| `via` | world | derived from the remote's control |
| `remote` | world | the first of `symbol.controls` that is not `hm:` |
| `others` | world | the other symbols on the same control: `symbolsUsingControl` |
| `links` | world | `symbol.controls` but `hm:` ones, the `symbol.entities[1…]` that no reading names |
| `alerts` | world | `home.alerts.rules` of the symbol |
| `read.<key>.n` (name), `.u` (unit), `.kind`, `.min`, `.max`, `.opts`, `.icon` | product | `product.kinds[type].read[key]` |
| `read.<key>.src` | world | the symbol's reading of that key (`readTable(id)[key].entity`, `.attribute`) |
| `read.<key>.v` | world | `ha.states[entity]` (`readTable(id)[key].v`) |
| `data` | product | the data items a new symbol of the type starts with (`addSymbol`); then `symbol.data` |

The robot's cleaning time (`rTime`), which the mockup added to `KINDS.robot.read` apart, is a
product reading like the others (`cleaning_time`), with its `src` and `v` from the world.

## Designs by control

The mockup kept one design per remote in `RDES23`, and the Ficha and the Editor edited the same
one (v6-14). The model keeps one design per control id:

- `designKey(symbolId)`: the key of the design the symbol's Ficha shows: the id of its `ctl`
  (`controls[0]` by default), or `@<symbol id>` for a symbol with no control.
- `design(key)`: the design (`{ controls, canvas, tmpl }`). The first time, it comes from
  `ha.controls[key].design`, else the template of the type of the first symbol using it
  (`product.fromTemplate`), with stable piece ids (`acMode` → `ac-mode`). A light key in another
  type's template (the fan's «Light» and «Brightness») drives that symbol's own `light.*` entity
  (`src: 'ha:light.…'`) when it has one, as v24's ceiling fan did with a fixed one; without it, the
  key waits for a learned button (dimmed, with «!»). The create wizard and the Editor's «Design»
  build the same way for the symbol they are on (`buildDesign(kind, id, half, entities)`).
- `setDesign(key, patch | fn)`: what the Editor writes. Every symbol whose Ficha shows that
  control sees it (`KEYS.control(key)` and their `KEYS.symbol(id)`).
- `copyDesign(from, to)`: «Duplicar control»: the copy keeps the piece ids.
- Where a piece sits beside a symbol is not in the design but in that symbol's `pieces`
  (`SidePiece`, keyed by control and piece). Two symbols on one control share the design and keep
  their own placements.

- `savedDesign(key)`: the design before any edit made here. `editedDesigns()`: the keys of those that differ from it.
  `startingDesign(key)`: the template of a control with no design of its own. `replaceDesign(key, design)`: another
  version in its place, as `replaceHome` is for the home.

The world gives a design as `ha.controls[id].design`: null when the control has none of its own, missing when the list
did not say (an older server). How it is saved is in [Saving a control's design](#saving-a-controls-design).

### What the server holds of a design

Each stored control (`rf:`, `ir:`, `hm:`) has a `design` beside its `layout`, which stays as it is for the screens that
use it. `homemanager/remotes/control/design/save` saves it and the list of controls gives it, null while there is none
([remotes.md](remotes.md#diseño-de-la-interfaz-nueva), `control_design.py`).

- **As it is edited here:** `{ controls, canvas, tmpl }` (`MockDesign`), without which piece is open. A field the server
  does not know is kept, never dropped.
- **What it checks:** the size, the ids of the pieces, and that every button named by id is one of the control's or `''`.
- **Names are not ids.** The interface's pieces still name their buttons in `cmds`, by the mockup's command or the
  button's name, so the server cannot tell a wrong one from one nobody learned yet. `buttons`, `holdButton` and
  `sequence` (`DesignPiece`) are the fields it checks, for when the pieces use them (stage 5).
- **A deleted button** is `''` in the list where the design named it by id.

**Why not `layout`.** `validate_layout` (`rf_model.py`, `piece_look.py`) cannot hold a design: given the pieces of the 18
templates and of the 70 functions, it drops without an error what a piece does (`fn`), its gestures, `disp`, `presets`,
`progs`, `cell` or `tmpl`, and refuses an empty slot, the interface's icons and 19 of the 30 forms. So there is no
conversion between the two.

## Panels

A symbol opens its type's panel unless it has chosen an own panel (`symbol.panel`). A panel is
named by a `PanelRef`:

| Ref | Panel |
| --- | --- |
| `now` | Now |
| `type:<type>` | The panel of every symbol of the type whose `panel` is `''`. A type with no entry in `panels.types` shows the type's template. |
| `own:<id>` | An own panel: only the symbols whose `panel` is its id. |

- `panel(ref)`, `panelOf(symbolId)`: `{ ref, kind, type, name, blocks, template }`; `template` is
  true while a type's panel is still its template.
- `setPanelBlocks(ref, blocks | fn)`: writing a type's template makes its entry.
- `symbolsWithPanel(ref)`: «Símbolos con este panel» (m:8958).
- `symbolsFreeFor(ref)`: «Usar en otro símbolo»: the symbols of the same type that open another
  panel.
- `giveOwnPanel(symbolId)`: «Que tenga su propio panel» (m:8959): a copy of the panel the symbol
  opens now, named `''` (the symbol's name), that only this symbol opens. The copy keeps the
  template's block ids (`t-…`); blocks added from the catalogue get new ids (`b-…`). Returns the
  own panel's id, made from the symbol's id.
- `useOn(symbolId, ref)`: the symbol opens this panel. An own panel serves one type (m:8960):
  false for a symbol of another type.
- `resetPanel(ref)`: «Volver a como venía» (m:8963): a type's panel goes back to its template
  (its entry leaves `panels.types`); an own panel gets the type's template; Now gets its template.

Template panels come from `product.panelTemplate(type)` as document blocks. The interface's are
`panelTemplate` in `panels.ts`: Now, `ac`, `light`, `fan`, `cover`, `purifier` and `plant`; `[]` for the
other types. Each block has the id `t-<type>` and the title `''`; a type's blocks read the symbol's
readings by id (`{ reading: 'temperature' }`). Now's template has no Energy block, no values and no
shortcuts: they need an entity of the home, which the product does not know.

### Between the document and the screen

Pure functions in `panels.ts`; `panel(ref).screen` carries the ones the part uses (`PANEL_SCREEN`).

- `screenBlock(doc, panel, catalogue)`: the block as the screen draws it. `kept` holds what the
  screen does not: the document's block, whole, and the title and names it showed. An item says in
  `at` which one of the document's it is.
- `docBlock(block, lang)`: the way back. Each field the user did not change is the document's own
  value, so an untouched block is the very block it came from.
- `homeWithPanels(home, [[ref, blocks]…], lang)`: the home with those panels, or the same home when
  nothing changed. A type's panel gets its entry once it differs from the template, and loses it when
  it is the template again.
- `newBlock(id, type, fields)`: a block of the catalogue with every field of its type.

| The document has | The screen draws | It comes back |
| --- | --- | --- |
| A title or name `''` | The template's name for that block or reading, else the catalogue's | `''`, unless another was typed. |
| `{ entity, attribute }` or `{ reading }` | The entity or the reading | Whole, attribute included; another entity picked has no attribute. |
| A Control block's `symbol` or `control` | One choice (`ctl`) | In the field it came from: a control's id has its kind before a colon (`ir:x`). |
| A shortcut's action | A text: `scene:x`, `auto:x`, `open:symbol`, `key:symbol:key`, `svc:entity:service` | The same object, a service's `data` included; another text makes a new action. |
| A timer shortcut that calls a service | Nothing | In its place, after the one it followed. |
| `keys: null` («the first three») | Those keys | `null`, until a button is changed. |

What the user has not finished goes to the document as it is (a value with no source, a shortcut with
no action), and `validateHome` refuses it and says where: nothing is dropped unseen.

## Live values

`liveValues(id)` (`live.ts`) is what Home Assistant's states say about a symbol now, one flat object for every type:
`on`, `state`, `mode`, `set`, `temp`, `humidity`, `bri`, `ct`, `pos`, `vol`, `source`, `battery`, `speed`, `pm`, `power`,
`moisture`… Nothing in it is a default: a value nobody reports is null, and Uso shows `—` for it. Uso reads nothing
else of a device (`liveOf(id)`), so its plan, its device screens, the Control tab and Now follow each new state as it arrives.

- **On or off** follows the symbol's `stateSource`: `reported` reads the entity or its attribute with the server's own
  words (`state_source.py`; a test compares the two lists); `measured` is on while the power sensor is above the
  threshold, at once (the server waits 10 s); `sendOnly` is never known. A door's or a cover's `on` is «open».
- **Assumed** (`assumed: { on, at }`, and then `on` is null): what the last thing sent leaves the device at, which nobody
  confirms. It comes from the server for a `sendOnly` symbol (`homemanager/state/subscribe`: the last press, or a
  correction), and from the entity itself for a `reported` one whose entity has `assumed_state: true`, as the fans and
  lights of a learned remote do. With nothing sent it is null too, and Uso shows `—`. An assumed value is written as a
  question («¿Prendido?», «¿50 %?»), its name on hover says «Assumed, not confirmed» and since when, and Diagnostics has it
  in a row of its own. It lights, moves and marks nothing as on. «On now» lists it, with its question. The other values
  of such an entity (its speed, its target) are the last ones asked for.
- **The other values** come from the symbol's reading of that kind first (`temperature`, `humidity`, `battery`, `power`,
  `pm25`, `moisture`, `current_position`), else from the attribute of its entity (`climate`, `light`, `cover`,
  `media_player`, `vacuum`, `fan`). An unavailable entity says nothing, whatever attributes it kept. A closed cover is
  0 % open; one that is open and gives no position has none.
- **On the plan** (`liveText`): an air's target, a light's brightness, a cover's position, a TV's source, a robot's
  battery, a fan's speed, a purifier's particles, a meter's or a fridge's power, a sensor's temperature, a plant's
  moisture; when that is missing, on or off (open or closed, the robot's state), and `—` when not even that is known.
  Only a light known to be on glows, only an open door has its halo and only a cleaning robot turns.
- **Pieces and controls** (`ctlLive`): each function has its value (`LIVE_FN`), and `Ctl` with `live` draws a null one
  as `—`, with no fill, no thumb and nothing chosen.
- **A tap on a device changes nothing shown**: only what Home Assistant reports does. Without the panel's `orders`
  ([Orders](#orders)) it sends nothing either: Uso says «Nothing is sent yet», and a slider goes back to its value.
- **The active alerts** (`alerts()`) are the server's list (`homemanager/alerts/subscribe`): Now, the count on top and its
  list, the count of each space, a door's screen and Paneles' own Now show them (`alertList`). Null, nobody can
  say (HomeManager is loading, reloading or refuses, or the connection is lost), is `—` in Now and in the count on top;
  an empty list is «Nothing to check», with no count. The assumed states go to `—` at the same moments. A silenced alert is still active: it
  stays, marked. The interface works none out by itself.
- **«Mute 1 h»** on a door's screen, one for each of its alerts, asks the server (`silence(alertId)` of `joinHome`,
  `homemanager/alerts/silence`). Until it answers nothing is said to be muted and the button waits. The mark and its hour
  are the ones of the server's list, which also says when the silence ends: this device's clock decides nothing. A refusal
  leaves it as it was; with the answer lost it is «Not confirmed by the server», and the list says which once it is back.
  Nothing is sent again by itself. A panel with no home of the server (`saving` missing, as Home Assistant has it today)
  sends nothing.
- **The past** (every chart, the day's use, a door's openings) is what Home Assistant recorded ([Records](#records)).
- **Not read yet**, and shown as `—`: the last clean, the rooms a robot can clean, the day's activity and what each
  device of a meter uses.
- The types with no screen of their own (fan, purifier, plant, custom) list their entities and readings in Diagnostics,
  as every other type does.

The Control tab shows for a symbol of a type with a remote in Uso that has a control or an entity (`ctlOf`): a light,
TV, cover or robot that only Home Assistant drives has it too, as the mockup's lamp.

`liveValues('switch.x')` gives the same of one entity by itself, for what a panel names without a symbol (its switches,
scenes and buttons); null when Home Assistant does not have it.

## Records

What Home Assistant recorded of a value, for the charts of Uso and Paneles (`records.ts`, `createRecords`;
`Joined.records`). It only reads, and only what a chart on show asks for.

- `of(entity, attribute, span)` gives its marks (`{ at, value }`: what it was from then until the next) and a `phase`:
  `waiting` («…»), `known`, `none` («No data») or `failed` («Could not be read»; asked again a minute later at the
  earliest, while the chart is there). `24h` and `7d` read `history/history_during_period`; `30d` of a sensor with
  `state_class: measurement` reads its hourly means (`recorder/statistics_during_period`), and its states for the last
  hours, since the recorder keeps the states for a few days only.
- **From then on it follows the states** that Home Assistant reports. With the connection lost nobody knows: the line stops
  there, and once it is back what was missed is read.
- **Nothing is filled in.** Unavailable, unknown and what was not recorded are null, and the line has a gap there.
  `stretches(span, now)` are the hours or the days of a chart, by this device's calendar, and `measure` the mean of each
  over the time it was known. A total (kWh, the time on today, how many openings) is given only when the whole of it was
  recorded, else `—`; a peak or a range is of what was seen.
- **Where a value is recorded** (`recorded(id, field)`) is where [`liveValues`](#live-values) takes it from: the symbol's
  reading, else its climate's attribute; `on` by its state source. What only sends, or assumes its state, has no past.
- **In Paneles** a chart, the energy and the tiles read the entity or the attribute that the block names, or that reading
  of the panel's symbol; `state` is its time on. Nothing moves by itself.
- **The pieces of a control's design** with a chart (`SparkOf`), alone or behind a button, draw the record of the reading
  they name, the same in the editor's and the Ficha's preview as in Uso: no example of it anywhere, and «No data» when
  there is none. They are read while they are on screen. `1h` is the last hour, by its five minutes, out of the last 24.
- **In Controles** nobody records the pulses of a learned signal: its «Signal» says «No data» in a joined home.

## Indicators

What the interface says of the home without being asked. Each comes from the states or from the [records](#records), and
is «No data» or `—` without them; nothing here is kept or sent.

| Where | What | From |
| --- | --- | --- |
| Energy, «Who uses the most» | Every other symbol with a recorded power, most first, with its line when tapped. Its share only when the home has one meter and all of it was recorded. | the record of `power`: its reading, else the plug its state is measured by. No kWh of what was not recorded whole. |
| Now, the curve of «Energy» | The meter's power in the block's period; none for one space. | the record of `power` |
| «Today's activity», Paneles' `log` | What it was at since midnight, the last first, twelve at most and how many more. A value that is only measured has none. | the record of `on` |
| A door's «Since» | When its state began. Nothing when the record has a gap just before. | the record of `on` |
| The mark on an open door | How many of the server's alerts are its own | the alerts (`alerts()`) |
| A robot's «Last clean» | When the last one began and how long it cleaned, without its pauses, in the last seven days | the record of its state |
| Paneles' `readings` | Every reading of the symbol now | `readTable(id)` |
| «Home status» | Devices with an entity that is `unavailable`, that Home Assistant does not have, or with a battery below the home's own limit (`alerts.general.battery`). Without a connection, «No data». | the states |

Not backed by anything, so they stay at `—`: a robot's rooms, a curtain's next automation, and what was sent, answered or
learned of each signal in Controles.

## Orders

What a person asks of a device from Uso or from Paneles' «Use», and what became of it (`orders.ts`, `createOrders`; `Joined.orders`). It is a
yes of its own: the panel sends only with `config: { saving: true, orders: true }`, which only the tests ask for, over
invented devices. The integration registers `config={}`, so in Home Assistant it sends nothing.

`send(symbol, wish)` turns a wish («`temp`, one up», «`power`, on») into messages by the rule of
[app-schema.md](app-schema.md) «Keys» (`planOrder`): the button of the symbol's controls that serves it
(`homemanager/remotes/press`), else an action of its entity (`call_service`). It gives null, or why nothing was sent.

Paneles asks two more things. `{ key }` is a key of the symbol's type (`keyWish`): what its first function means, sent by
the button or the action the panel offers it for. And an entity's id in place of a symbol's (`entityDevice`) takes
`power`, as its switches do, or `service`, one action of its own with its values, as its shortcuts do; a scene, an
automation and a button are only ever received.

Why nothing was sent:

| Refusal | Uso says | When |
|---|---|---|
| `no_way` | «There is no button or action for that» | no button with a signal, and the entity does not list it |
| `unknown_value` | «What it is at now is not known» | so many steps from a level nobody knows |
| `busy` | «Another order is being sent» | another function of the same symbol is on its way |
| `offline` | «No connection, not sent» | the connection is lost; it is not kept for when it is back |

What was sent has one phase at a time, on a mark over the symbol, in its header and on the piece that was tapped, and in
a line below:

| `phase` | Uso says | What is known |
|---|---|---|
| `sending` | «Sending…» | nothing yet |
| `received`, `waiting` | «Received, not confirmed yet» | the server took it. For a remote: the signal went out, not that the device heard it |
| `received` | «Received, it cannot be confirmed» | the same, and nobody will report it: a `sendOnly` symbol, an entity with `assumed_state`, a key with no state of its own |
| `received`, `already` | «Received, it already was» | it was reported so before it was sent, so a report proves nothing |
| `confirmed` | «Confirmed by Home Assistant», «Confirmed by its power use» (`by: 'power'`) | the state that Uso shows is the one asked for |
| `expired` | «Received, but nothing confirmed it» | 30 s without that report (`CONFIRM_MS`); 90 s for what a cover travels |
| `failed` | by its `code`: «It could not be done», «The emitter does not answer», «Not allowed»… | the server refused it |
| `failed`, answer lost | «It may not have arrived» | `connection_lost`, `no_answer` (30 s, `ANSWER_MS`), `invalid_answer`: it may have been done |

- **A confirmation is only a report.** Each plan has the check (`met`) that `liveValues` must pass, over the symbol's own
  reading; the answer to the message is never one. A state that comes before the answer counts once the answer came. A
  report after it expired is shown as any other state and changes nothing of the order.
- **Nothing is sent again by itself**: not after an error, not when it expires, not when the connection is back. Only
  another tap sends. The one thing that may press twice is the server's own «Did it respond?» of a control with
  `on_fail: retry`, which its owner chose ([responses.py](../custom_components/homemanager/responses.py)).
- **While one is on its way** the same one is not sent twice. Steps of the same function add up and go one by one, at
  most 40 (`MAX_PRESSES`); a held finger leaves one waiting at most, so nothing runs on once it is lifted; another level
  replaces the one that waits. When one fails, those after it do not go.
- A slider and the dial send once, on release, and go back to what is reported.
- A finished order is told for 10 s (`KEEP_MS`). It is of this panel only: another one shows just the state.
- **A fan's speed** is asked as one of so many levels, and the fan takes it up to its own next one: 83 % of a fan of three
  speeds is confirmed at 100 %, not at the 67 % it had.
- Timers and automations have their own way: see below.

## Timers

`src/hm-ui/model/timers.ts` (`createTimers`, `Joined.timers`) starts and cancels the server's timers
([timers.py](../custom_components/homemanager/timers.py)), for a panel's block and for Ajustes. As the orders, only the
laboratory sends them (`config: { saving: true, orders: true }`); without `orders` they are only read.

- **One runs because the server lists it** (`World.timers.running`), never because it was asked for: `start` and `cancel`
  give a `TimerAsk` that is `sending`, `done` when the server answered, or `failed` with its code. The row leaves the list
  when the server's list says so. The countdown is this device's clock against the server's `end`; at zero nothing is said
  here.
- **What a timer does is resolved when it is started** (`resolveKey(symbol, key, 'timer')`): a service, or a button of the
  symbol's control with `when` if it is a toggle. A key that could only toggle blindly is not offered, and a shortcut that
  has one says that there is no way. The menus list only the devices and the keys that a timer can do.
- **What came of it is what the server tells** (`ended` in the event), shown for a minute (`OVER_MS`):

| `result` | It says |
|---|---|
| `running` | «Sending…»: its moment came and the action has not answered |
| `sent` | «It was sent»: Home Assistant took the action, or the signal went out. What the device did is only its own state |
| `skipped` | «Not sent», and why: it already was so (`other_state`), nobody knows what it was at (`unknown_state`), the symbol is gone (`gone`) |
| `failed` | the reason, with the orders' words |
| `late` | «Not sent, its time had passed»: the server was off for more than 15 minutes |
| `cancelled` | nothing: it leaves the list, and who asked is told «Cancelled» |

- **Cancelling one whose moment came** is refused (`unknown_timer`, «It was no longer running»): it is out of the list
  before its action starts, so nothing that went is told as cancelled.
- **Nothing is sent again by itself**, and the same start or cancel is not sent twice while it is on its way. With the
  answer lost (`connection_lost`, or none in 30 s) «It may not have arrived»: the list tells, once it is back.
- **While the server cannot be heard** (no connection, HomeManager unloaded) the list is «No data», and what was over is
  dropped: whether one ran meanwhile is not known.

## Automations

`src/hm-ui/model/automations.ts` (`createAutomations`, `Joined.automations`) lists Home Assistant's `automation.*`, runs
them, stops them and pauses them, for a panel's block and shortcuts and for Ajustes. As the timers, without `orders` they
are only read.

- **Running is Home Assistant's own state** (`current`, `last_triggered`): the row says «Running» while it shows it,
  whoever started it, and its button is then «Cancel».
- **A run** (`automation.trigger`, which skips the conditions, as Home Assistant's own button) is answered only when it is
  over, which may be hours: while it is seen to run nothing expires. The answer is the same when a step fails, so how it
  ended is read from its trace (`trace/list`, and `trace/get` to find the one whose context came from this call):

| The trace says | It says |
|---|---|
| `finished` | «It finished»: every step was gone through, not that each device obeyed |
| `error`, or any `error` text | «A step failed» |
| `cancelled` | «Cancelled» |
| `aborted` | «It stopped before the end»: a condition or a stop of its own |
| `failed_single`, `failed_max_runs` | «It did not run, it already was running» |
| nothing: no `id`, no traces kept, or a user who is not an administrator | «Received, how it ended is not known» |

- **Cancelling** is one command of HomeManager's ([automations.py](../custom_components/homemanager/automations.py),
  `homemanager/automations/cancel`): Home Assistant only stops a run by turning the automation off, and a connection lost
  before turning it on again would leave it paused. The server does both, answers `{ stopped, on }`, and says
  `left_paused` if it could not turn it on.
- **Pausing** (`turn_off` with `stop_actions: false`) stops nothing that runs. It is told as done when Home Assistant
  reports it, else «Received, but nothing confirmed it» after 30 s.
- **Nothing is sent again by itself**, and one like it is not sent while it is on its way.
- **The history** is the traces that Home Assistant keeps (five by default), and **how it is written** its
  `automation/config`; what cannot be read is «No data».

### Creating and editing them

`src/hm-ui/model/automation-edits.ts` (`createAutomationEdits`, `Joined.automationEdits`) creates, changes and deletes
them. It is null without `orders`, since a new automation runs as soon as it is saved, and without `hass.callApi`.

- **Where they are:** `automations.yaml`, through the API of Home Assistant's own editor
  (`config/automation/config/<id>`: `GET`, `POST`, `DELETE`, administrators only). HomeManager keeps no copy, and Home
  Assistant validates, writes the file under its own lock and loads the automation again. One that is in another file, or
  has no `id`, is `elsewhere`: that API does not have it, so it is not edited.
- **Stored means read back.** That API has no revision, so the configuration is the revision: a save reads the file, is
  refused (`revision_conflict`) if it is not what the edits started from, writes, and reads it again. Only then is it
  saved. The rest are [the home's rules](#saving) (`saving.ts`): a conflict waits for the owner, a lost answer is looked
  for and never written twice, one save at a time.
- **None is a document too** (`null`): creating goes over «there is none» and deleting leaves none, so both have the same
  conflicts. A deletion waits for the save like any other change.
- **What is left blank** (a name, an entity, a state, an action, a time) is `invalid` and is not sent. What Home Assistant does not
  take is `refused` with `invalid_automation`, and nothing is stored.
- **Undo** (`undo`, `redo`, `can`) is one history for all of them, 60 steps, with quick edits as one. What was saved can be
  undone and is then something to save: undoing a creation takes it away, undoing a deletion puts back the very same
  configuration. Another version of an automation (`discard`, `takeTheirs`, another device's) clears its steps.
- **What another device saves** shows by itself when that changes its state (its name, active or paused), when it is
  opened again and when the connection comes back.

**What the editor can say** (`automation-draft.ts`). `toHa` writes the editor's «when, only if, do» for Home Assistant, and
`draftOf` reads one that Home Assistant has, also in its older or shorter ways of writing the same (`platform`, `service`,
`for: "00:05:00"`, one entity in a list). It gives a draft only when writing it back says the very same; anything else is
null, and that automation is not edited here: a blueprint, a template, a device, event or zone trigger, several entities or
areas at once, `from`, seconds, a brightness of 255, more data than the one value of the action, a step with a name of its
own, `choose`, `wait_for_trigger` or any other kind of step. `configOf` keeps what the editor does not show (`description`,
`mode`, `variables`), and gives the stored configuration itself when the draft says what it says, so going back by hand is
no change.

**What it offers** (`automation-catalog.ts`) is what Home Assistant has: its entities by their place, without the hidden
ones and the settings of a device, each with its states, unit and limits; an action's value only where the device supports
it; the remotes with a `button` entity, by the attributes HomeManager gives them; and whoever the home's alerts are sent
to (`alerts.phones`). One that an automation names and Home Assistant no longer has shows its id. «HomeManager» is an alert
in the Alerts block (`homemanager.raise_alert`), of 80 characters at most, in every home of this Home Assistant.

**Limits.** Between the reading and the writing of one save there are some milliseconds in which another editor could
save the same automation: if that one was first, it is lost without asking (if it was last, it is a conflict). What is
not saved is lost when the panel is closed: these have no drafts in the browser. What another editor changes inside an
open automation without changing its name shows when it is opened again, or as a conflict when it is saved. Saving one that is running stops that
run, as in Home Assistant's own editor.

## Ids

Every id is unique in its home, and the same rule makes it every time.

| What | Form | Made by |
| --- | --- | --- |
| A symbol | `^[a-z0-9][a-z0-9_-]{0,63}$`, from the entity's object id, else the name (`light.desk_lamp` → `desk_lamp`, `Desk lamp` → `desk-lamp`), then `-2`, `-3`… | `newSymbolId`, `symbolIdFor` |
| A template's block | `t-<type>`, then `t-<type>-2`… unique within its panel | `newBlockId(type, 'template', ref)` |
| A catalogue block (`BID`) | `b-<6 random>`, unique in the home | `newBlockId(type)` |
| An own panel | the symbol's id, made unique | `giveOwnPanel` |
| A data item, an alert rule, a side piece | `<prefix>-<6 random>` | `newId(prefix, taken)` |
| A design's piece | its `fn` as an id (`acMode` → `ac-mode`), made unique | `pieceIdFor` |
| A control, everywhere | the whole id (`ir:study-ac`); a control the wizard creates gets its kind too (`ir:r…`, `rf:r…`, `hm:r…`) | |

Ids are written in plain letters (`é` → `e`, `ß` → `ss`). A symbol's id keeps `_` and drops the
other characters; every other id turns anything but letters and digits into `-`.

## Equipment

One list replaces the mockup's three (`EMIT19` for emitters and receivers, `MICS20` and `MICS`,
the same microphones twice). It comes with the world as `ha.equipment` until its real source
(stage 5).

```ts
interface Equipment {
  id: string; // ^[a-z0-9][a-z0-9_-]{0,63}$
  kind: 'emitter' | 'mic';
  name: string; // as Home Assistant names the device, one text
  model: string; // shown under the name, e.g. 'ESPHome · IR + RF'
  area: string; // the Home Assistant area, or ''
  tx: ('IR' | 'RF')[]; // signals it sends ([] for a receiver alone; [] for a microphone)
  rx: ('IR' | 'RF')[]; // signals it learns ([] for a microphone)
  on: boolean; // online (an emitter) or listening (a microphone)
}
```

- `emitters()`, `microphones()`; `emittersFor(list, 'tx' | 'rx', signal)` for the pickers.
- `equipmentById(id, kind?)`: the one with that id, else the first of its kind (as `em19` did),
  else `NO_EQUIPMENT`.
- `equipmentSpace(e)`: the name of the home's space with the same area, else the area's own name
  (`ha.areas`), else `''`. The equipment keeps Home Assistant's area, not a name in two languages as
  the mockup did.
- `placeOf(id)`: where a symbol is, as Uso's sheet says it: its space's name, else the area of the
  first of its entities that has one (`ha.registry[entity].area_id`, `ha.areas`), else `''` (the
  meter on the electrical panel). `areaName(area)`: an area's name, `''` when unknown.
- `entityPlace(entity)`: where an entity is: the place of the first symbol that has it (`placeOf`),
  else the home's space that holds its Home Assistant area, else that area's name, else `''`.
  `controlPlace(id)`: where a control is: the place of the first symbol that uses it and has one,
  else `''`. The Ficha's device lists say each device's and each control's place with them.
- `entityReadings(entity)`: what an entity can be read for: `''` (its state) and each attribute that
  holds a number or a text, leaving out the ones Home Assistant uses to describe the entity (its
  name, unit, class, features, limits, steps and lists of options). The Ficha's «N readings».
- `checkEquipment(list)`: the list's problems as `equipment[i].field: code` (`unknown`,
  `required`, `pattern`, `duplicate`, `enum`, `length`, `type`, `rule` for a microphone that
  sends or learns).

An invented example:

```json
[
  { "id": "hall-node", "kind": "emitter", "name": "Hall node", "model": "ESPHome · IR + RF", "area": "hall", "tx": ["IR", "RF"], "rx": ["IR", "RF"], "on": true },
  { "id": "office-mic", "kind": "mic", "name": "Office microphone", "model": "ESPHome · mic", "area": "office", "tx": [], "rx": [], "on": true }
]
```

## Coordinates

There is one coordinate system ([app-schema.md](app-schema.md), «One coordinate system»): a place
on the plan is a share of the plan's width and height, 0 to 1, with 5 decimals. Every view turns
shares into its own pixels.

- **Plan pixels:** `toPlanPx(share, size)`, `fromPlanPx(px, size)`, with `size` the plan's size.
- **A view** is `{ size, scale, tx, ty }`: view x = share x × size.w × scale + tx (and y alike).
  `toView(share, view)` and `fromView(px, view)` go each way; `viewTransform(view)` is the plan
  layer's CSS transform, written as Uso writes it.
- `makeView(size, box, scale, center)`: a view at a scale with a share at the middle of the box.
- `wholeView(size, box, k, base)`: the whole house at zoom `k` (`ZOOM`: 0.6 to 3,
  `clampZoom`). `base` is the scale at zoom 1: the contain scale by default; 1 for Uso, whose plan
  is drawn at its own size.
- `focusView(size, box, zoneBox(space.zone), k)`: one space up close, as Uso's room zoom: scale
  min(box.w ÷ (zone w + 140), box.h ÷ (zone h + 140), 2.4) × `k`, the zone's middle at the
  middle.
- **Placing:** `placeShare(share, grid)` rounds, snaps to the grid of Ajustes (`GRID`: fine 0.5 %,
  normal 1 %, coarse 2.5 %) and keeps the place inside the plan. `moveSymbol` uses it.
- **Backgrounds:** `backgroundRect(bg, size, dark)` is where a background image sits over the plan
  in plan pixels: fitted inside the plan, `fit.scale` %, moved by `fit.x`, `fit.y` shares, turned
  by `fit.rotate`. `backgroundTransform(fit, box)` and `fitFromPreview(px, box)` are Ajustes ›
  Fondo's preview transform and its way back. `backgroundInUse(home, images, dark)` is the
  model's `background(dark)` as a pure function.
- `symbolAt(id, view)`: a symbol's place in a view.

### The plan in the interface

`PlanBg` (`parts/01d-plano.js`) draws the home's background inside a screen's plan layer, whose numbers
are plan pixels (Uso's `.uplan`, moved and scaled by the zoom): one `<img data-hm-plan-bg>` at
`background(dark).rect` (left = cx − w ÷ 2, top = cy − h ÷ 2, turned by `rotate`). When the light and dark
pictures differ it draws both, `.l` and `.d`, and the panel's theme (`:host([data-theme])` or the browser's)
shows one, so a theme change needs no new drawing. No background, nothing. Symbols and pieces go in the same
layer at `planPx(position)` (`uDev`), so they keep their place on the picture at any width and zoom. Uso's
stage is `overflow: clip`: the plan moves only with its zoom, never by the browser's scrolling (a focused symbol
does not shift it). Uso, the Ficha, Controles and Ajustes all draw it this way.

## Saving

`src/hm-ui/model/session.ts` keeps, beside the model, the home as the server has it, and is the only code that saves
it. `createSession({ model, homeId, stored, send, appVersion, drafts })` gets the home as `app/home/get` gave it and a
`send` for the commands of [app-home.md](app-home.md); it has no DOM and no connection of its own. The rules below are in
`saving.ts` (`createSaving`), which each control's design uses too.
**In the screens**, only when the host passes the joined home (`env.join`); otherwise «Guardar» counts clicks, as in the
mockup. The Ficha on show is written to the model on each edit (`fichaToHome`), and Ajustes writes its alerts, sizes,
initial view, background and areas (`homePut`). «Guardar» calls `save()`, «Descartar» `discard()`, and the «unsaved»
marks and lists come from `dirty()` and `changes()`. Paneles writes its blocks as they change (`panelsToHome22`, by `homeWithPanels22`), and drops its copy
when another version of the home is put in place. One save stores the whole home. While it is on its way both buttons
are off. When a save does not finish, `cannotSave19` says why in one line: a conflict offers «Ver lo nuevo»
and «Guardar igual», a deleted home «Guardar igual», and closing the question changes nothing. On opening, `hmRecover20` offers the drafts an earlier visit left.
The Editor is one more place of the same saving when the designs have where to be saved ([Saving a control's
design](#saving-a-controls-design)); else its save stays the mockup's and says that the server does not have the control
yet.

**What is not saved** comes from comparing the model with the saved home (`dirty()`, `changes()`), never from counting
clicks: a change that is undone by hand is no change. Both sides are compared as the server stores them (defaults filled
in, shares rounded to 5 decimals). `changes()` names each place: a symbol, a space, a panel, an alert…

**Two devices.** A save sends the revision it started from. When the server answers `revision_conflict`, the session
reads the home there and decides:

| On the server | What happens |
|---|---|
| This same home, or an earlier save of this session whose answer was lost | It is this session's own: it goes on without asking |
| The home the edits started from | The save is sent again over its new revision |
| Anything else | `problem.kind` is `conflict`, with `mine` and `others`; nothing is sent until the owner chooses |

- `takeTheirs()` («Ver lo nuevo») shows the other home and leaves the changes made here.
- `keepMine()` («Guardar igual») saves over the home the conflict showed, and only over that one: a newer save is a new
  conflict.
- Another device's save shows by itself when nothing is pending here; with changes, `behind` turns true and saving asks.
- A home deleted elsewhere is `deleted`; only `keepMine()` creates it again.

**Other problems** keep the changes too: `reload` (this tab runs another release), `invalid` (nothing was sent),
`refused` (the server's code) and `offline` (no answer: the next save finds out whether it was stored). A home that this
release cannot read whole is never shown nor saved over, so that what it does not know is not lost.

**One save at a time.** What is changed while a save is on its way stays unsaved and goes in the next one. The event of
a save arrives before its answer, so events wait until the answer is known.

**Drafts.** One second after a change, what is not saved is kept in this browser (`src/hm-ui/host/drafts.ts`, IndexedDB,
by user and home) with the revision it started from. The next visit offers it (`recoverable()`, `recover()`,
`forget()`) and nothing is written over it meanwhile. A draft of an older revision always asks before it is saved.
The panel does not wait for that second when a phone puts the page away (`flush()`) or when it is closed (`leave()`):
the browser undoes an IndexedDB write that a closing page left halfway, so that last draft goes to `localStorage`, before
`leave()` returns, and the next visit reads the newest of both. A draft too big for `localStorage` has only IndexedDB.

### Saving a control's design

`createDesigns({ model, store, drafts })` (`design-session.ts`) saves each control's design by itself, with the rules above and
the control's `updated_at` as its revision. It is created with the model, before anything is edited.

`store` is a `DesignStore` (`read`, `save`); `serverDesigns(send, appVersion)` makes it over the server's commands
`homemanager/remotes/control/get` and `homemanager/remotes/control/design/save` ([remotes.md](remotes.md)). The server
refuses a design with an id it cannot take, so the interface gives a new piece one that fits (`pieceId19`).

**In the screens:** what is not saved of the home and of the designs is one list, «Guardar» saves each
design by itself and then the home, and «Descartar» leaves all that the list names. A save that does not finish stops
there and says of which it was. Another version of a design is shown at once and clears the Editor's own undo. A symbol
with two controls opens the design of the one that was chosen. A control that no symbol uses has no saving: the Editor
says that it is not stored.

- `of(controlId)`: the saving of one design, with the home's names (`dirty`, `changes`, `save`, `takeTheirs`,
  `keepMine`, `discard`, `state`), or null when there is no such control. Always by the whole id: `ir:lamp` and `rf:lamp`
  are two.
- `unsaved()`: the controls whose design is not saved. Which piece is open in the Editor does not count.
- **Changed elsewhere:** the list of controls brings it (`replaceWorld`). With nothing pending the new design shows; with
  changes, saving asks. A control that only changed its name or its buttons is no conflict: the design goes over its new
  `updated_at`.
- **A late list:** one read before a save and delivered after it has an older `updated_at` and changes nothing.
- **Deleted elsewhere:** with changes here it is `deleted`: a design never creates a control, which would have no signals,
  so nothing is sent and `discard()` lets it go. With none, it just leaves.
- **A list that did not bring the design:** the first save looks at the server before it stores anything, so it never goes
  over a design nobody saw.
- **Drafts:** one per control (`drafts`, a `DesignDrafts`; `browserDesignDrafts` in the panel), with the home's rules.
  `recoverable()` lists the ones an earlier visit left, each for its session's `recover()` or `forget()`. A draft of a
  control that is not there any more is not offered.

## Undo and redo

`createHistory({ model })` (`src/hm-ui/model/history.ts`) keeps what can be undone, one history per context: `plan` (the
plan and its Fichas), `panels`, `settings` and `control:<design key>`. Undoing in one leaves what was done in the others,
whatever was done last. Create it with the model: what was edited before is no step.

- **Whose edit it is.** A screen says where the owner is with `enter('plan' | 'panels' | 'settings')`, and the home's
  edits from then on are undone there. A design's edits are always its control's, by its whole id (`ir:x` and `rf:x` are
  two), wherever they were made: the Ficha and the Editor edit the same design.
- **`undo(context)`, `redo(context)`** give `{ done, problems }`; `can(context)` gives `{ undo, redo }`; `subscribe(fn)`
  tells when that may have changed.
- **A step** is an edit; edits of the same context closer than 280 ms are one (a drag, a slider), as in the mockup. Each
  context keeps its last 60. What changes nothing to save is no step: opening a piece, selecting, what Home Assistant
  tells.
- **How it goes back.** The same change is made backwards on the home as it is now (`carry`): field by field, and in a
  list of things with an id (symbols, blocks, spaces, rules, pieces) thing by thing. What another context wrote over
  since stays; a step with nothing left to undo is skipped and waits. A Ficha's interface state, the open pieces and
  the symbol on show stay too.
- **What it refuses.** An undo that would leave a home the server refuses, because of what another context did since
  (the symbol an alert rule was then made for), is not made: `problems` says why (`validateHome`'s) and the step stays.
- **What clears it.** Another version of the home (`discard`, `takeTheirs`, a draft recovered, another device's home when
  nothing was unsaved here) clears the plan's, the panels' and the settings', and no control's. Another version of a
  design clears that control's only. A save clears nothing: what was saved can be undone, and is then something to save.

No screen uses it yet: the parts still have their own undo (`undo`, `dundo`, `dredo`, `ctlUndo`).

## The pieces together

`joinHome({ connection, adapter, appVersion, model, drafts, designDrafts })` (`src/hm-ui/host/join.ts`) puts one open home
together: it creates the model from what the adapter has read, the saving of the home and of the designs, and the undo.
The rules stay in each piece; this one only says who tells whom.

```ts
const adapter = createAdapter(hass.connection, { states: hass.states, admin: hass.user.is_admin });
await adapter.ready;
const { model, history, session, designs, silence, orders, close } = joinHome({ connection: hass.connection, adapter, appVersion });
await session()?.save(); // the owner pressed «Guardar»
close(); // then adapter.close()
```

- **States, controls, registry, areas, equipment, images, alerts, assumed states and timers** go from the adapter to the model (`replaceWorld`).
- **The home** does not: the adapter says which revision there is, and the session decides (`told`). Its own save is not
  taken for another device's. `home_not_found` is a home that was deleted.
- **A home that cannot be read yet** (HomeManager still loading): the empty home shows and `session()` is null; when the
  adapter gets it, it opens. Nothing should be edited until then.
- **The connection comes back:** both savings look at what the server has, so a save whose answer was lost is known to be
  stored. Nothing is sent again by itself: the owner saves again.
- **`orders`** is null unless `joinHome` was given `orders: true` ([Orders](#orders)); `automationEdits` also needs `api`.
- **Closing** stops every piece but the adapter; what was not saved stays as a draft.
- **One home:** to open another, close this one first.

What is wired today:

| Piece | In the panel |
|---|---|
| The model (`createModel`) | yes, over the world the panel is given: an empty home |
| The adapter, `replaceWorld` | with `config: { saving: true }`, which only the tests ask for. A new state of an entity some symbol uses, a new list of alerts or a new assumed state draws the screen in view again, at most four times a second; it is no change to save |
| Saving the home, its drafts | the same |
| Saving a design, its drafts | the same |
| Sending orders | with `config: { saving: true, orders: true }`, which only the tests ask for |
| Creating, editing and deleting automations | the same as the orders, and over `hass.callApi` |
| Undo and redo | only of the automations, in their page; the other screens keep their own |
| `joinHome` | by `panel-class.ts`, the same |

## Tests

`tests/model/hm-ui-joined.test.mjs` joins several devices to one stand-in server, each through the adapter's fake
connection: opening, editing, saving, another device's event, a conflict, a lost connection and its return, a home
deleted. No screen, and only a dry run presses anything.

`tests/model/hm-ui-history.test.mjs` undoes and redoes in every context with edits of the others in between, and checks
what clears each history.

`tests/model/hm-ui-world.test.mjs` changes each part of Home Assistant's world and checks exactly who is told and that
nothing edited here is lost.

`tests/model/hm-ui-session.test.mjs` saves from several devices over a stand-in server that keeps the rules of
app-home.md, all in memory: the round trip of the demo home, the smallest and a home at the size limits; simultaneous
saves; lost answers; drafts. `tests/model/hm-ui-design-session.test.mjs` does the same with controls and their designs,
over a stand-in that keeps the rules of `control_revision.py`. `tests/hm-ui/drafts.browser.spec.mjs` checks the drafts
in a real browser.

`tests/model/hm-ui-model.test.mjs` runs over the demo home and its Home Assistant, with a stub
product, a seeded random and an invented equipment list:

- the empty world (no world, `{}`, a world with only `ha`);
- two symbols of the same type never share name, place, data, panel state, live state or control
  design;
- a type panel serves every symbol of its type, an own panel only its own; own panel, use on
  another symbol, back to the template;
- document → Ficha → document for every symbol of the demo; writes of single fields land where
  `FICHA_FIELDS` says, and the home stays valid;
- several devices and controls per symbol; one control's design shared by the Ficha and the
  Editor;
- subscriptions; ids; equipment;
- shares → view → shares, and the views against the mockup's own transforms;
- the background in use and its image for each theme, from the world's images;
- `FICHA_FIELDS` covers every field of the mockup's `makeInit` and of a symbol.

`tests/model/hm-ui-live.test.mjs` checks the live values of every type over the demo home, each state source, what is
assumed, and that every one of them is null when its entities are gone, unavailable or unknown.
`tests/hm-ui/uso-live.browser.spec.mjs` opens the panel on the stand-in server: the tag of each of the thirty symbols, the
changes with no reload, the device screens, the Control tab, the alerts, the devices that only send, and a tap that,
without `orders`, sends and changes nothing.

`tests/model/hm-ui-orders.test.mjs` checks the orders over the demo home and a server that is a function: what each wish
sends, each phase, each failure, and that nothing goes twice. `tests/hm-ui/uso-orders.browser.spec.mjs` does it on the
panel, over the stand-in server and its invented devices, which obey, obey late or do not, and
`tests/hm-ui/paneles-orders.browser.spec.mjs` the same from Paneles' «Use». `tests/hm-ui/ajustes-claims.browser.spec.mjs` checks that
Ajustes tells nothing as done, running or in order without it.

`tests/model/hm-ui-timers.test.mjs` checks the timers over a server that is a function, and
`tests/hm-ui/timers.browser.spec.mjs` from Paneles and Ajustes over the stand-in server, by the page's own clock: started,
refused, lost, cancelled, sent, failed and reloaded. `tests/model/hm-ui-automations.test.mjs` and
`tests/hm-ui/automations.browser.spec.mjs` do the same with the automations; what they take as Home Assistant's answers is
asked of a real core in `tests/integration/test_automations.py`. Creating and editing them is in
`tests/model/hm-ui-automation-edits.test.mjs`, over the API that `tests/integration/test_automation_config.py` asks of a
real core. `tests/model/hm-ui-automation-draft.test.mjs` reads and writes every kind of trigger, condition and action the
editor has (`tests/fixtures/automation-drafts.json`), which that same core stores as they are. `tests/hm-ui/automation-editor.browser.spec.mjs` does it in Ajustes: creating, editing,
conflicts, lost answers, undo and deleting test ones, over the stand-in server's file.

`tests/model/hm-ui-records.test.mjs` checks the records over a server that is a function: the means, the gaps, what fails,
the lost connection. `tests/hm-ui/charts.browser.spec.mjs` checks the charts that Uso and Paneles draw of them, over the
stand-in server's invented recorder, and those of a control's pieces. `tests/hm-ui/indicators.browser.spec.mjs` does it with what
«Indicators» lists, with a part unrecorded and with the connection lost.

`tests/hm-ui/plan.browser.spec.mjs` opens Uso on the demo home at 400, 900, 1024 and 1280 px: each symbol's
middle falls on its share of the background's picture (±0.5 %), zoomed out and zoomed in; each theme shows its
own picture; and focusing every symbol leaves the stage unscrolled.

## Open questions

1. **A symbol with no control** shows a design under the key `@<symbol id>`, kept in the interface
   only: its side pieces cannot be saved, because a side piece names one of the symbol's
   controls. Saving them needs an `hm:` control of its own (stage 3 or 5).
2. **Lookups by control** (`REMOTES[s.remote]`, `CONFIRM`, `REMOTE_KIND`, `REMOTE_AREA`, `LEARNED22`, `missOf`):
   every one of those tables goes by the control's whole id, as the Ficha's `remote` and `links` do (since stage 3;
   before, by the id without its kind, so a home with `ir:x` and `rf:x` kept one of them). `REMOTES` and
   `REMOTE_KIND` are filled from `ha.controls` ([Controles](#controles)); `CONFIRM`, `REMOTE_AREA` and
   `LEARNED22` stay world tables until stages 3 to 5: a world that fills them names each control by its whole id.
3. **«Volver a como venía» on an own panel** gives it the type's template. The mockup had no own
   panels to go back with; the other choice would be a copy of the type's panel as it is now.
4. **Starting live values:** none, in Uso nor in Paneles. A type's panel that no symbol uses shows the mockup's in «Edit»
   (`PAN_ST0`).
5. **Template panels** exist for Now and six types; the other types have `[]` until stage 4 (see [Panels](#panels)).
6. **Names in one language:** a link's `name` is `[name, name]`, from the world (a control's
   `name`, an entity's `friendly_name`), where `makeInit` had one per language.
7. **One change to the home document's schema:** a control's button may keep its own `label`,
   the name the mockup gave a learned button.
