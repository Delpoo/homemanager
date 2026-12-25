# The home of the new program on the server

The new program saves each home as one document ([app-schema.md](app-schema.md)). The server keeps it in a
namespace of its own, apart from the old homes:

- **Code:** `custom_components/homemanager/app_homes.py` (storage, checks, moves) and `app_websocket.py` (commands).
- **Tests:** `tests/integration/test_app_homes.py`.

The old homes (`homemanager/home/*`, with `rooms`, `catalog`, `architecture`…) are not read, touched or converted
(«sin migraciones»). `plan_link.py` and the Lovelace card keep reading them.

## Who may do what

The rule HomeManager already has (`websocket.py` `_read_allowed`):

- **A reader** is an active user who is an administrator or a viewer chosen in the integration's options.
- **Saving and deleting** are for administrators.
- **Moving a portable symbol** is the one write a reader makes.

Someone who is not a reader gets `unauthorized` from every command. An open subscription stops sending when its user
is no longer a reader.

## Commands

| Command | Who | Sends | Answers |
|---|---|---|---|
| `homemanager/app/homes` | reader | | `{homes: [Summary], app_version}` |
| `homemanager/app/home/get` | reader | `home_id` | `{...Summary, document}` |
| `homemanager/app/home/save` | administrator | `home_id`, `expected_revision` (`null` creates), `document`, `app_version` | `Summary` |
| `homemanager/app/home/delete` | administrator | `home_id`, `expected_revision`, `app_version` | `null` |
| `homemanager/app/home/subscribe` | reader | `home_id` | events `{home_id, revision, deleted}` |
| `homemanager/app/home/move` | reader | `home_id`, `expected_revision`, `moves: [{symbol, x, y}]` (1–200), `app_version` | `{...Summary, symbols: [{id, position, space}]}` |

- **Summary:** `{home_id, name, revision, updated_at, spaces, symbols, bytes}`. `spaces` and `symbols` are counts.
  `bytes` is the size the server measures for the cap.
- **`app_version`** in `app/homes` is the release the server runs.
- **Events** carry only revision numbers. A save or a move sends `{revision: N, deleted: false}`, a delete sends
  `{revision: null, deleted: true}`, and the client reads the document itself. A client subscribed to the home it
  writes gets the event before the answer.

## Saving

- **The server checks the document** with `app_validation.py`:
  1. `with_defaults` fills the fields added later;
  2. `normalize_home` rounds the shares to 5 decimals;
  3. `validate_home` must find no problem;
  4. the document's `id` must be its `home_id`.

  What is stored is the document after these steps. A document read from the server has nothing left to fill or round,
  so saving it back stores the same document, down to the order of its lists and keys, and so does a restart.
  Nothing else is changed: `''`, `0`, `false`, `null` and empty lists stay as they came.
- **The size cap:** each home fits `MAX_CONFIGURATION_BYTES` (3 MiB, `const.py`), measured as compact JSON in UTF-8,
  the same cap as the old homes.
- **Limits:** at most 20 homes (`MAX_HOMES`, counted apart from the old homes). The storage quota (64 MiB) counts the
  new homes too.
- **Revision:** `expected_revision` must equal the stored revision; `null` creates the home. Every save and every move
  that changes something adds 1. Another revision is `revision_conflict` and nothing is stored. The panel then offers
  «Ver lo nuevo» or «Guardar igual» (PLAN §4.7).
- **A home deleted and created again** never repeats a revision it had, also after a restart of Home Assistant, so a
  tab that still holds an old one gets a conflict instead of writing over the new home. A new home starts above the
  highest revision any deleted home had: the first one ever is revision 1, but a client must not take `1` for «new».
- **Two people at once:** writes wait for each other, so of two that read the same revision exactly one goes through
  and the home is wholly that one's. The other gets `revision_conflict` with the revision now stored: `revision:N`
  after a save, a move or a creation, `revision:None` after a delete. A `move` or a `delete` that arrives after a
  delete gets `home_not_found`.
- **Images:** a save removes, at once, the images no saved home shows any more (the image a background replaced).
  Images uploaded and never saved still wait 2 days (`UNSAVED_GRACE`). See [Images](#images).

## Controls saved at the same time

A control (`rf:`, `ir:`, `hm:`) has no revision number: it has `updated_at` (`control_revision.py`), which the list of
controls gives. A write sends the one it read as `expected_updated_at`; without it, the write goes through as it did
before revisions existed.

- **Which writes take it:** `rf/remote/save`, `rf/remote/delete`, `rf/button/save`, `rf/button/delete`, `rf/parts/save`,
  `rf/layout/save`, `remotes/ir/remote/edit`, `remotes/ir/button/edit` (a `null` change deletes),
  `remotes/control/save`, `remotes/control/delete`, `remotes/control/learn`, `remotes/control/parts/save` and
  `remotes/absolute`. `remotes/control/design/save` requires it.
- **What it answers:** the new `updated_at`, except when the control was deleted. It is the one of that same write,
  never a later one.
- **Changed in between:** `revision_conflict`, message `updated_at:<the stored one>`, and nothing is stored.
- **Deleted in between:** `revision_conflict`, message `updated_at:null`, the same for the three kinds. Without
  `expected_updated_at` the answer stays `remote_not_found` or `control_not_found`.
- **Learned in between:** an `hm:` control without signals that became infrared or radio is a conflict too, with the
  `updated_at` it has now.
- **A new control** whose id the server makes from its name never writes over another one: two with one name get two
  ids (`lamp`, `lamp-2`). `rf/remote/save` with a `remote_id` of the caller's own creates with
  `expected_updated_at: null`.
- **`null` of an old RF control:** a control saved before revisions existed is read with `updated_at: null` until it
  changes. If it was changed or deleted meanwhile, `null` is a conflict (`updated_at:null` once it is deleted), never a
  creation. The RF library keeps the ids of those controls for it (`had_no_revision` in `.storage/homemanager.rf`, at
  most one per old control). To create a control with such an id on purpose, leave `expected_updated_at` out; without
  `remote_id` the server chooses the id, as always.
- **The settings of how a control sends** (`remotes/send_settings/save`) have no revision. Two saves at once are both
  kept, field by field; the last one wins only where both changed the same field.

Tests: `tests/integration/test_controls_at_once.py` and, for the designs, `test_control_design.py`.

## Moving a portable symbol

`app/home/move` changes only positions, and only of symbols whose `mobility` is `portable`.

- **Refused:** a fixed or editable symbol (`not_portable`), an unknown symbol (`symbol_not_found`) or one moved twice
  in the request (`invalid_move`). The whole move is refused and nothing changes.
- **The command's schema** refuses any other field and any position outside 0–1 (`invalid_format`).
- **Positions** are rounded as a save rounds them.
- **The space:** the server sets each moved symbol's `space` from the zones ([app-schema.md, «A portable symbol's
  space»](app-schema.md#symbols)). The zone that holds the point wins: inside the outline and outside its holes. Where
  zones overlap the smallest wins, and with equal areas the later space. Outside every zone the symbol keeps its space.
- **No change:** the same position and space leave the revision as it was, and `symbols` is `[]`.
- **Revision:** it respects the home's revision like a save. After a reader's move, an administrator's save that read
  the earlier revision is a conflict.

## A tab older than the program

A tab left open across an update runs the old program («Recargá la página», `diferencias-v25.md`).

- **The check:** every write (`save`, `delete`, `move`) sends `app_version`, the release the panel was built with.
  That is `VERSION` in `src/version.ts`, from `package.json` `version`, which equals `manifest.json` `version`.
- **Another release** is refused with `version_mismatch`, message `server:<release>`, and nothing changes.
- **What the panel does:** it says «Recargá la página». The draft stays in the browser (PLAN §4.7), so nothing is lost.
- **At opening:** `app/homes` gives the server's `app_version`, so a panel can offer to reload before anything is
  edited.
- **Between an update and the restart of Home Assistant,** a newly opened tab may run the new program against the old
  server. It gets the same refusal until Home Assistant restarts.

## Images

Backgrounds are uploaded with `image/put`, as for the old homes (`images.py`). `referenced_images` reads both
`planViews` (old homes) and `plan.backgrounds` (new homes).

- **Never removed:** an image a background of a new home shows. This holds when the cleanup runs after saving or
  purging an old home, after saving or deleting a new one, and from `images/prune`.
- **Unreadable homes:** a stored new home this release cannot read still counts: its backgrounds are kept. If a home's
  images cannot be known at all (its file, or the list of homes, is unreadable), nothing is removed. Then `images/prune`
  answers `storage_error`.
- **`storage/status`:** it adds `breakdown.app_homes` (the bytes of the new homes) and `app_homes` (how many). Their
  images are in `breakdown.images` and `image_bytes`, with every plan image, and everything is in `bytes`.

## Storage

- `.storage/homemanager.app_homes`: `{home_ids: [...], revision_floor: N}`. `revision_floor` is the highest revision any
  deleted home had, one number for all of them; it is left out until a home is deleted. If it is not a whole number, 0 or
  more, the list counts as unreadable: nothing is written until a backup is restored.
- `.storage/homemanager.app_home.<home_id>`: `{revision, updated_at, updated_by, document}`, the revision beside the
  document, so a save writes one file.

Writes share the old homes' lock and storage accounting, because both kinds of home use the same plan images.

- **Creating:** the home's file first, then the list. If the list fails, the file is taken back.
- **Deleting:** the list first, with its new `revision_floor`, then the file.
- **A failed write** is `storage_error`, and nothing changes in memory.
- **A stored home this release cannot read** (a field it does not know, a newer storage version) is kept as it is. It
  is not listed, saving over it is refused with `storage_error`, and its backgrounds are kept.

## Errors

| Code | When |
|---|---|
| `unauthorized` | not a reader, or not an administrator for `save` and `delete` |
| `invalid_format` | the command's schema (a field missing or extra, a position outside 0–1, no moves) |
| `invalid_home_id` | `home_id` is not kebab-case of at most 64 characters |
| `home_not_found` | no such home (`get`, `subscribe`, `move`, `delete`) |
| `invalid_home` | the schema refuses the document; the message lists up to 10 problems as `path: code` (`symbols[3].position.x: range; id: reference`). The browser runs the same checks and words its own message |
| `configuration_too_large` | the home is over 3 MiB |
| `too_many_homes` | 20 homes already |
| `revision_conflict` | another revision is stored; message `revision:N` (`revision:None` when the home does not exist) |
| `version_mismatch` | the panel was built for another release; message `server:<release>` |
| `not_portable`, `symbol_not_found`, `invalid_move` | a move ([Moving a portable symbol](#moving-a-portable-symbol)) |
| `storage_quota`, `storage_error` | the storage quota, a failed write, or a stored home that cannot be read |
| `subscription_limit` | 40 subscriptions per connection, 400 in all |
| `not_loaded` | the integration is not loaded |
