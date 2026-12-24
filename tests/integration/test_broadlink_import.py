"""Stage 5 · Broadlink files (base64 packets) in «Mis bibliotecas»: JSON, Home Assistant's own codes file and text,
one file as before or many in chunks. Every code here is invented: built from made-up pulse lengths."""

import base64
import json

import pytest

from custom_components.homemanager import ir_libraries
from custom_components.homemanager.errors import ModelError
from custom_components.homemanager.ir_libraries import DATA_IR_LIBRARIES
from custom_components.homemanager.ir_proxy import IrProxy
from custom_components.homemanager.remote_catalog import _named_code, parse_catalog

TX = "esphome:55555555555555555555555555555555"
UNIT_US = 269 / 8192 * 1000


def broadlink(pulses_us: list[int], transport: int = 0x26, repeat: int = 0, padding: bool = True) -> str:
    """An invented Broadlink packet: one byte per pulse (0x00 and two big-endian bytes when longer), then 0d 05."""
    body = bytearray()
    for pulse in pulses_us:
        units = round(pulse / UNIT_US)
        body += bytes([units]) if units < 256 else b"\x00" + units.to_bytes(2, "big")
    body += b"\x0d\x05"
    code = base64.b64encode(bytes([transport, repeat]) + len(body).to_bytes(2, "little") + bytes(body)).decode()
    return code if padding else code.rstrip("=")


def timings(pulses_us: list[int]) -> tuple[int, ...]:
    """What the import keeps of those pulses: Broadlink's units back in µs, marks positive and spaces negative."""
    values = [round(round(pulse / UNIT_US) * UNIT_US) for pulse in pulses_us]
    return tuple(value if index % 2 == 0 else -value for index, value in enumerate(values))


POWER = [9000, 4500, 560, 560, 560, 1690, 560, 40000]
VOLUME_UP = [9000, 4500, 560, 1690, 560, 1690, 560, 40000]
VOLUME_DOWN = [9000, 4500, 560, 1690, 560, 560, 560, 40000]
SPEED_1 = [1300, 400, 1300, 400, 400, 1300, 400, 7000]
SPEED_2 = [1300, 400, 400, 1300, 400, 1300, 400, 7000]
LAMP = [1300, 400, 400, 1300, 1300, 400, 400, 7000]


async def _call(client, suffix: str, **fields) -> dict:
    await client.send_json_auto_id({"type": "homemanager/remotes/" + suffix, **fields})
    return await client.receive_json()


async def _ok(client, suffix: str, **fields):
    response = await _call(client, suffix, **fields)
    assert response["success"], response
    return response["result"]


async def _error(client, suffix: str, **fields) -> str:
    response = await _call(client, suffix, **fields)
    assert not response["success"], response
    return response["error"]["code"]


def test_broadlink_json_files_are_read_by_the_path_of_each_code():
    document = json.dumps({"tv": {"power": broadlink(POWER), "volume": [broadlink(VOLUME_UP), broadlink(VOLUME_DOWN)]}})
    rows = parse_catalog("Broadlink", document)
    assert [name for name, _, _ in rows] == ["tv · power", "tv · volume · 1", "tv · volume · 2"]
    assert [signal.timings_us for _, signal, _ in rows] == [timings(POWER), timings(VOLUME_UP), timings(VOLUME_DOWN)]
    assert all(signal.carrier_hz == 38000 and reason is None for _, signal, reason in rows)
    # Home Assistant's own codes file is read from its `data`; a SmartIR-shaped file from its `commands`.
    storage = {"version": 1, "minor_version": 1, "key": "broadlink_remote_invented_codes",
               "data": {"fan": {"speed": [broadlink(SPEED_1), broadlink(SPEED_2)], "lamp": broadlink(LAMP)}}}
    rows = parse_catalog("Broadlink", json.dumps(storage))
    assert [name for name, _, _ in rows] == ["fan · speed · 1", "fan · speed · 2", "fan · lamp"]
    smartir = {"manufacturer": "Invented", "commands": {"off": broadlink(POWER), "cool": {"24": broadlink(VOLUME_UP)}}}
    assert [name for name, _, _ in parse_catalog("Broadlink", json.dumps(smartir))] == ["off", "cool · 24"]
    # A packet that is not infrared, repeats, is cut short or is not a code at all is listed as unsupported.
    odd = {"rf": broadlink(POWER, transport=0xB2), "repeat": broadlink(POWER, repeat=2),
           "short": base64.b64encode(b"\x26\x00\x10\x00\x12").decode(), "number": 12, "text": "not a code!"}
    assert [(name, signal, reason) for name, signal, reason in parse_catalog("Broadlink", json.dumps(odd))] == [
        (name, None, "unsupported_signal") for name in odd]
    with pytest.raises(ModelError) as error:
        parse_catalog("Broadlink", "{not json")
    assert error.value.code == "invalid_catalog"
    with pytest.raises(ModelError):
        parse_catalog("Broadlink", "{}")


def test_broadlink_text_files_hold_one_code_per_line():
    document = "\n".join([
        "# invented codes",
        "",
        f"power: {broadlink(POWER)}",
        f"volume up = {broadlink(VOLUME_UP)}",
        f"volume down\t{broadlink(VOLUME_DOWN)}",
        f"speed 1 {broadlink(SPEED_1, padding=False)}",
        f"  {broadlink(LAMP)}  ",
        "a line that is no code!",
    ])
    rows = parse_catalog("Broadlink", document)
    assert [(name, reason) for name, _, reason in rows] == [
        ("power", None), ("volume up", None), ("volume down", None), ("speed 1", None), ("Señal 5", None),
        ("a line that is no code!", "unsupported_signal")]
    assert [signal.timings_us for _, signal, _ in rows[:5]] == [
        timings(POWER), timings(VOLUME_UP), timings(VOLUME_DOWN), timings(SPEED_1), timings(LAMP)]
    # A line is read from its end once: a long one with many separators costs no more than its length.
    assert _named_code("x" + " " * 400_000 + "!") == ("x" + " " * 400_000 + "!", "")
    assert _named_code("name" + ":" * 400_000 + "JgA=") == ("name", "JgA=")
    # The other formats read as before.
    assert parse_catalog("SmartIR", json.dumps({"commands": {"off": broadlink(POWER)}}))[0][1].timings_us == timings(POWER)


async def test_a_broadlink_file_is_previewed_kept_recognised_and_brought_as_before(hass, setup_integration, hass_ws_client,
                                                                                    monkeypatch):
    monkeypatch.setattr(IrProxy, "devices", lambda self: {"receivers": [], "emitters": [{"id": TX, "name": "Invented"}]})
    admin = await hass_ws_client(hass)
    document = json.dumps({"power": broadlink(POWER), "rf": broadlink(POWER, transport=0xD7)})
    preview = await _ok(admin, "catalog/preview", source="Broadlink", document=document)
    assert [(row["name"], row["supported"], row["reason"]) for row in preview] == [
        ("power", True, None), ("rf", False, "unsupported_signal")]
    # One file, the message of before: the same answer.
    added = await _ok(admin, "libraries/add", source="Broadlink", document=document, name="Invented TV",
                      brand="Ejemplo", model="B1")
    assert added == {"id": added["id"], "name": "Invented TV", "source": "Broadlink", "brand": "Ejemplo", "model": "B1",
                     "count": 1, "recognise": True}
    assert await _ok(admin, "libraries/entries", library_id=added["id"]) == [{"index": 0, "name": "power"}]
    found = await hass.data[DATA_IR_LIBRARIES].async_match(timings(POWER))
    assert found[0]["entry"] == "power" and found[0]["library"] == "Invented TV" and found[0]["score"] == 1.0
    brought = await _ok(admin, "libraries/bring", library_id=added["id"], indexes=[0], names={"0": "Encender"},
                        emitter=TX, remote_name="Tele inventada")
    learned = next(item for item in (await _ok(admin, "resources"))["learned"] if item["id"] == brought["id"])
    assert learned["name"] == "Tele inventada" and learned["buttons"][0]["name"] == "Encender"
    assert learned["buttons"][0]["provenance"]["source"] == "Broadlink"
    # A file with no infrared signal makes no library.
    assert await _error(admin, "libraries/add", source="Broadlink", document=json.dumps({"rf": broadlink(POWER, 0xB2)}),
                        name="Nothing", brand="Ejemplo", model="B0") == "invalid_catalog"
    assert len(await _ok(admin, "libraries/list")) == 1


async def test_many_broadlink_files_arrive_in_chunks(hass, setup_integration, hass_ws_client):
    admin = await hass_ws_client(hass)
    first = [
        {"name": "tv.json", "document": json.dumps({"tv": {"power": broadlink(POWER), "volume": [
            broadlink(VOLUME_UP), broadlink(VOLUME_DOWN)]}})},
        # The same power code again is not kept twice.
        {"name": "fan.txt", "document": f"speed 1: {broadlink(SPEED_1)}\npower: {broadlink(POWER)}\n"},
        {"name": "broken.json", "document": "{oops"},
        {"document": json.dumps({"rf": broadlink(SPEED_2, transport=0xB2)})},
    ]
    added = await _ok(admin, "libraries/add", source="Broadlink", documents=first, name="Invented home",
                      brand="Ejemplo", model="Varios")
    library_id = added["id"]
    assert added == {"id": library_id, "name": "Invented home", "source": "Broadlink", "brand": "Ejemplo",
                     "model": "Varios", "count": 4, "recognise": True, "added": 4, "files": [
                         {"name": "tv.json", "added": 3, "duplicates": 0, "unsupported": 0, "error": None},
                         {"name": "fan.txt", "added": 1, "duplicates": 1, "unsupported": 0, "error": None},
                         {"name": "broken.json", "added": 0, "duplicates": 0, "unsupported": 0, "error": "invalid_catalog"},
                         {"name": "#4", "added": 0, "duplicates": 0, "unsupported": 1, "error": None}]}
    assert [row["name"] for row in await _ok(admin, "libraries/entries", library_id=library_id)] == [
        "tv.json · tv · power", "tv.json · tv · volume · 1", "tv.json · tv · volume · 2", "fan.txt · speed 1"]
    # A later chunk names the library and adds to it; its name, brand and model stay.
    second = [{"name": "lamp.txt", "document": f"{broadlink(LAMP)}\nspeed 2: {broadlink(SPEED_2)}\n"
                                               f"speed 1: {broadlink(SPEED_1)}"}]
    more = await _ok(admin, "libraries/add", source="Broadlink", documents=second, library_id=library_id, name="Other")
    assert (more["name"], more["count"], more["added"]) == ("Invented home", 6, 2)
    assert more["files"] == [{"name": "lamp.txt", "added": 2, "duplicates": 1, "unsupported": 0, "error": None}]
    assert [row["name"] for row in await _ok(admin, "libraries/entries", library_id=library_id)][4:] == [
        "lamp.txt · Señal 1", "lamp.txt · speed 2"]
    # A chunk with nothing new changes nothing.
    again = await _ok(admin, "libraries/add", source="Broadlink", documents=second, library_id=library_id)
    assert (again["count"], again["added"], again["files"][0]["duplicates"]) == (6, 0, 3)
    # One format per library, an existing library, and a new library needs one readable signal.
    flipper = [{"name": "demo.ir", "document": "Filetype: IR signals file\nVersion: 1\n#\nname: Demo\ntype: raw\n"
                                               "frequency: 38000\nduty_cycle: 0.33\ndata: 500 700 500 800\n"}]
    assert await _error(admin, "libraries/add", source="Flipper-IRDB", documents=flipper,
                        library_id=library_id) == "invalid_catalog"
    assert await _error(admin, "libraries/add", source="Broadlink", documents=second, library_id="nope") == "library_not_found"
    assert await _error(admin, "libraries/add", source="Broadlink", documents=first[2:], name="Broken",
                        brand="Ejemplo", model="X") == "invalid_catalog"
    # The message is one file with its name, brand and model, or files; never both, never neither.
    one = dict(source="Broadlink", document=first[0]["document"], name="A", brand="B", model="C")
    for wrong in ({**one, "documents": first}, {k: v for k, v in one.items() if k != "document"},
                  {**one, "library_id": library_id}, {k: v for k, v in one.items() if k != "model"},
                  dict(source="Broadlink", documents=first, name="A", brand="B"),
                  dict(source="Broadlink", documents=first * 9, name="A", brand="B", model="C"),
                  dict(source="Broadlink", documents=[{"name": "empty"}], name="A", brand="B", model="C")):
        assert await _error(admin, "libraries/add", **wrong) == "invalid_format"
    assert len(await _ok(admin, "libraries/list")) == 1
    # Kept across a restart.
    assert await hass.config_entries.async_reload(setup_integration.entry_id)
    await hass.async_block_till_done()
    admin = await hass_ws_client(hass)
    assert [(row["name"], row["count"]) for row in await _ok(admin, "libraries/list")] == [("Invented home", 6)]
    entries = hass.data[DATA_IR_LIBRARIES].items[library_id]["entries"]
    assert entries[3] == {"name": "fan.txt · speed 1", "carrier_hz": 38000, "timings_us": list(timings(SPEED_1))}


async def test_a_library_made_of_chunks_has_limits(hass, setup_integration, hass_ws_client, monkeypatch):
    admin = await hass_ws_client(hass)
    monkeypatch.setattr(ir_libraries, "MAX_LIBRARY_ENTRIES", 3)
    added = await _ok(admin, "libraries/add", source="Broadlink", name="Small", brand="Ejemplo", model="S",
                      documents=[{"name": "a", "document": f"{broadlink(POWER)}\n{broadlink(VOLUME_UP)}"}])
    assert added["count"] == 2
    # A chunk that would pass the limit is refused whole.
    chunk = [{"name": "b", "document": f"{broadlink(VOLUME_DOWN)}\n{broadlink(LAMP)}"}]
    assert await _error(admin, "libraries/add", source="Broadlink", documents=chunk,
                        library_id=added["id"]) == "library_full"
    assert len(hass.data[DATA_IR_LIBRARIES].items[added["id"]]["entries"]) == 2
    monkeypatch.setattr(ir_libraries, "MAX_LIBRARY_ENTRIES", 1024)
    monkeypatch.setattr(ir_libraries, "MAX_LIBRARY_TIMINGS", 20)
    assert await _error(admin, "libraries/add", source="Broadlink", documents=chunk,
                        library_id=added["id"]) == "library_full"
    monkeypatch.setattr(ir_libraries, "MAX_LIBRARY_TIMINGS", 262_144)
    monkeypatch.setattr(ir_libraries, "MAX_BATCH_BYTES", 10)
    assert await _error(admin, "libraries/add", source="Broadlink", documents=chunk,
                        library_id=added["id"]) == "invalid_catalog"
    monkeypatch.setattr(ir_libraries, "MAX_BATCH_BYTES", 2 * 1024 * 1024)
    monkeypatch.setattr(ir_libraries, "MAX_LIBRARIES", 1)
    assert await _error(admin, "libraries/add", source="Broadlink", documents=chunk, name="Second", brand="Ejemplo",
                        model="S") == "too_many_libraries"
    # Adding to a library is not a new library.
    more = await _ok(admin, "libraries/add", source="Broadlink", documents=chunk, library_id=added["id"])
    assert more["count"] == 4
