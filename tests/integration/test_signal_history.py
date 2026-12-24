"""The raw timings of a learned signal in `diagnostics/sheet` (stage 5), in the fake world of tests/ha_fake.

The sheet gives the timings of the signal as it was heard (`original`) and as it is sent (`prepared`),
for IR and RF, without naming a trial; the list of trials (`history`) carries none. All names, codes and
timings are synthetic.
"""

from __future__ import annotations

from homeassistant.core import HomeAssistant

from .sending_support import IR_TIMINGS, RF, ir_emitters, ir_remote, ok

SHEET = "homemanager/remotes/diagnostics/sheet"


async def test_the_sheet_gives_the_raw_timings_of_a_learned_ir_signal(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    remote_id = await ir_remote(hass, admin, (await ir_emitters(admin))["Test IR node"])
    sheet = await ok(admin, SHEET, source="ir", remote_id=remote_id, button_id="power")
    assert sheet["original"]["timings_us"] == IR_TIMINGS
    # Heard by the combo node's receiver.
    receivers = (await ok(admin, "homemanager/remotes/ir/devices"))["receivers"]
    assert sheet["original"]["node"] == next(item["id"] for item in receivers if item["device_name"] == "Test combo node")
    assert sheet["prepared"]["timings_us"] == IR_TIMINGS
    assert sheet["comparison"]["different"] == 0
    assert all("timings_us" not in row for row in sheet["history"])


async def test_the_sheet_gives_the_raw_timings_of_a_learned_rf_signal(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    await ok(admin, f"{RF}/remote/save", remote_id="fan", remote={"name": "Fan", "transmitter": "test_rf_node"})
    await ok(admin, f"{RF}/capture", transmitter="test_rf_node", seconds=5)
    await hass.services.async_call("hm_fake", "capture", {"node": "test_rf_node", "code": "101101011001011001110101"},
                                   blocking=True, return_response=True)
    candidate = (await admin.receive_json())["event"]["candidate"]
    await ok(admin, f"{RF}/button/save", remote_id="fan", candidate_id=candidate["candidate_id"], button={"name": "Speed 1"})
    # What was heard is kept a moment after the save.
    await hass.async_block_till_done()
    sheet = await ok(admin, SHEET, source="rf", remote_id="fan", button_id="speed-1")
    heard, sent = sheet["original"]["timings_us"], sheet["prepared"]["timings_us"]
    assert heard and all(isinstance(value, int) and value != 0 for value in heard)
    assert sheet["original"]["node"] == "test_rf_node"
    # What is sent is the code at the remote's pulse length: alternating marks and spaces.
    assert sent and all((value > 0) == (index % 2 == 0) for index, value in enumerate(sent))
    assert sheet["prepared"]["analysis"]["decoded"]["bits"] == "101101011001011001110101"
