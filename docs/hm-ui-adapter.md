# The adapter: Home Assistant to the interface's world

`createAdapter(connection, options)` builds the `World` that `createModel` takes
([hm-ui-model.md](hm-ui-model.md)) from a Home Assistant connection and HomeManager's own commands, and keeps it up
to date. It reads and follows. It does not save, and it never sends a signal.

- **Code:** `src/hm-ui/adapter/` (`index.ts` has the public names). Pure TypeScript: no DOM, no React.
- **Tests:** `tests/hm-ui/adapter.test.mjs`, over a fake connection (`fake.ts`).
- **Wired but off:** the panel uses it only when it is registered with `config: { saving: true }`, which only the tests
  do. `joinHome` puts it together with the model and the saving ([hm-ui-model.md](hm-ui-model.md), «The pieces
  together»).

```ts
const adapter = createAdapter(hass.connection, { states: hass.states, admin: hass.user.is_admin });
await adapter.ready;
const model = createModel(adapter.world(), { product });
adapter.setStates(hass.states); // on every new `hass`
adapter.subscribe(WORLD_KEYS.states, () => model.replaceWorld(adapter.world())); // and the other keys
adapter.close(); // when the panel goes away
```

## Options

| Option | Meaning |
|---|---|
| `homeId` | the home to open; the first of the list when missing |
| `states` | `hass.states` now |
| `admin` | `hass.user.is_admin`; true when missing. For anyone else the emitters are reported `unauthorized` without asking, because Home Assistant writes every refusal in its log |
| `transport` | what a press goes through ([Pressing](#pressing)); a dry run when missing |

`connection` is `HaConnection`: `sendMessagePromise`, `subscribeMessage`, and `addEventListener` /
`removeEventListener` for `ready` and `disconnected`, the only way to know of a reconnect. `hass.connection` fits as it
is.

## What it gives

| Name | What |
|---|---|
| `ready` | a promise that settles when everything was read once or reported; it never rejects |
| `world()` | the `World` now. A new object after each change, sharing what did not change; `home` is missing until one is read |
| `homes()`, `serverVersion()` | the list of homes (`HomeSummary`, the server's names) and the release the server runs |
| `openHomeSummary()` | the summary, with the revision, of the home `world()` shows |
| `openHome(id)` | opens another home; the one on show stays until the other is read |
| `homeId()` | the home asked for, whose problems are the `home` ones |
| `problems()` | what could not be read or followed ([Problems](#problems)) |
| `setStates(states)` | Home Assistant's new states ([States](#states)) |
| `subscribe(key, fn)` | calls `fn(changedKeys)` after a change of `key`; returns the function that stops it |
| `reload()` | reads and follows everything again |
| `press(controlId, buttonId)` | [Pressing](#pressing) |
| `close()` | ends every subscription and timer; an answer that arrives later changes nothing |

The keys are `WORLD_KEYS`: `homes`, `home`, `images`, `controls`, `registry`, `areas`, `equipment`, `alerts`, `assumed`,
`timers`, `problems`, `states` (any entity) and `entity(id)`.

## What it reads

| Part | Command | Read again on |
|---|---|---|
| `homes` | `homemanager/app/homes` | an event of the open home |
| `home` | `homemanager/app/home/get` | `homemanager/app/home/subscribe` |
| `images` | `homemanager/image/get`, one per image | never: an image does not change under its sha256 |
| `controls` | `homemanager/remotes/controls` | `homemanager/remotes/controls/subscribe` |
| `areas` | `config/area_registry/list` | `area_registry_updated` |
| `devices` | `config/device_registry/list` | `device_registry_updated` |
| `entities` | `config/entity_registry/list_for_display` | `entity_registry_updated` |
| `rf`, `ir` | `homemanager/rf/devices`, `homemanager/remotes/ir/devices` | `device_registry_updated`; an ESPHome entity that becomes unavailable or comes back |

- **Home:** the document with `withDefaults`, checked with `validateHome`. One this program cannot read is
  `invalid_home`, with its first 10 problems as `path: code`.
- **Images:** the light and dark image of every background, those in use first, as `data:` addresses by sha256.
- **Controls:** by whole id (`ir:lamp` and `rf:lamp` are two). Each button is a `ControlButton`: `name` → `label`,
  `part_kind` → `partKind`, `part_entity` → `partEntity`, `has_signal` → `hasSignal`. `pieces` are the ids of the
  layout's pieces without the canvas. `updatedAt` is the server's `updated_at`, which a save of the control sends back
  as `expected_updated_at` ([app-home.md](app-home.md)); null for a control that has none yet.
- **Registry:** `{ platform, area_id?, device_id?, translation_key?, entity_category?, hidden? }` by entity. An entity
  with no area of its own gets its device's.
- **Equipment:** one row per ESPHome node that sends or learns, with its RF and its IR together (matched by Home
  Assistant device), then one per microphone. A microphone is a sensor the server accepts as one (`send_settings.py`:
  class `sound_pressure`, unit dB, dBA or dBFS, or an id ending in `sound_level`), except signal strengths. Its id is
  the entity's object id. A node's id is its ESPHome name, or its infrared hash when `rf/devices` does not know it.

### What the server says by itself

| Part | Command | What it gives |
|---|---|---|
| `alerts` | `homemanager/alerts/subscribe` | the home's active alerts, the whole list in each event: `World.alerts` |
| `assumed` | `homemanager/state/subscribe` | the state assumed of each symbol that only sends: `World.assumed`, by symbol |
| `timers` | `homemanager/timers/subscribe` | the timers of the server, of every home: the whole list in each event, and the one that is over with what came of it: `World.timers` |

- **There is no command to read them:** the first event has everything. In `assumed` the next ones have only the symbols
  that changed, so they add to it; after a reconnect the first one replaces it. `timers.over` keeps the last 32 that ended in this
  subscription.
- **Only `sendOnly` states are taken.** The `reported` and `measured` ones are Home Assistant's to say.
- **Null is «not known»**, which is not an empty list: before the first event, when the command is refused, when an event
  cannot be read (`invalid_answer`), when the home is deleted, while another home opens, and from the moment nobody can
  say it any more: the connection is lost or HomeManager is unloaded.
- **`{ home_id, closed: true }`** is the last event of the three (`timers` has no home) when HomeManager is unloaded with Home Assistant up (reloaded,
  updated or disabled). See [Following](#following).

## Following

- **Bursts:** the first event waits 100 ms for the rest, then each part named is read once. Answers that arrive within
  30 ms are one update, and a subscriber of several keys is called once.
- **One read at a time per part:** an event during a read asks once more when it ends.
- **An answer equal to the last one** tells no one and keeps the same objects.
- **A lost connection** keeps what was read; the alerts, the assumed states and the timers go to null at once. When it is back,
  everything is read and followed again. The adapter subscribes itself (`resubscribe: false`): Home Assistant's client does it without saying when it fails, as it does
  while HomeManager is still loading.
- **HomeManager unloaded** (`closed`): it has forgotten every subscription, the home's and the controls' too, which are
  told nothing. The alerts, the assumed states and the timers go to null at once, and those five parts are `not_loaded`: they are
  asked again as below, and what they read is read again, so nothing saved meanwhile is missed.
- **Not there yet:** `not_loaded`, `unknown_command` and `timeout` are asked again after 2, 5, 15 and then every 30
  seconds. Any other refusal waits for an event, a reconnect or `reload()`.

## States

`setStates` compares entity by entity, first the object and then its state and attributes, and tells at once only the
entities that changed, appeared or left. A new time (`last_updated`) alone is no change.

## Problems

Each is `{ part, doing, code, message, sha256? }`, in the order of `PARTS`:

- **`doing: 'read'`:** the part could not be read. The world keeps its last good answer.
- **`doing: 'follow'`:** its changes do not arrive.
- **`code`:** the server's (`unauthorized`, `not_loaded`, `home_not_found`, `image_not_found`…), or `connection_lost`,
  `invalid_home`, `invalid_answer` (not the expected shape), `unknown_error`.
- **`sha256`:** which image.

A problem goes away when its part is read or followed again. A home deleted by someone else stays on show with
`home_not_found`.

## Pressing

`press(controlId, buttonId)` builds `{ type: 'homemanager/remotes/press', control_id, button_id }` with the control's
whole id and hands it to the `transport` (`PressTransport`). An id without its kind is refused (`control_not_found`).

The only transport is `dryRun()`: it keeps each message in `messages` and answers `{ result: 'dry-run' }`. The
connection's type (`ReadMessage`, `FollowMessage`) has no command that sends, and a test checks that the sources name
none. What Uso and Paneles send does not go through here: `createOrders` builds its messages with `pressMessage` and hands them to
the connection itself, only when the panel has `orders` ([hm-ui-model.md](hm-ui-model.md), «Orders»).

## The fake connection

`fakeConnection(answers)` answers each command by its type and behaves as Home Assistant's client does. `emit` sends an
event (what a subscription's own answer gives, unless null, is its first one), `hold` keeps answers back, `forget` ends
subscriptions without a word, `drop` and `restore` lose the connection and bring it back, and `refusal(code)` is
what a refused command rejects with. An answer that is a function may call `drop()` itself: the command was done and only
its answer was lost. Tests import it from `.work/hm-ui/adapter/test-entry.js`; the panel's bundle does
not carry it.

## What the world has no place for

- **Of a control:** `how`, `signal`, `emitter`, `icon`, `description` and each button's `icon`. Its `layout` is not a
  `MockDesign`: what the interface shows is `design`, null when the control has none of its own.
- **Of the equipment:** the server's own ids. A row has one id, but RF uses the node's and IR uses one for the emitter
  and another for the receiver (`esphome:<hash>`, which is not a valid `Equipment.id`).
- **Home Assistant's devices:** only their areas are used, so a symbol's `haDevices` have no names.

## Known limits

- **The list of homes has no event** of its own: a home created elsewhere shows after `reload()` or a reconnect.
- **A node with RF only and no entities** says nothing when it goes offline: its `on` waits for the next read.
