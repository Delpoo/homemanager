"""Home document of the new program: the same fixtures and cases as tests/model/app-schema.test.mjs.

Both validators must return the same problems (path and code) on every fixture."""
import json
from pathlib import Path

import pytest

from custom_components.homemanager import app_validation
from custom_components.homemanager.app_validation import (
    BUTTON_FUNCTIONS,
    FIELD_DEFAULTS,
    LIMITS,
    RF_ROLE_FUNCTIONS,
    SCHEMA_VERSION,
    TYPE_KEYS,
    home_bytes,
    is_button_function,
    normalize_home,
    validate_home,
    with_defaults,
)

FIXTURES = Path(__file__).parents[1] / "fixtures"
BASES = {
    "minimal": "app-schema/valid/minimal.json",
    "size": "app-schema/valid/size.json",
    "world-demo": "world-demo.json",
}
CASES = json.loads((FIXTURES / "app-schema" / "cases.json").read_text(encoding="utf-8"))
SHARED = json.loads((FIXTURES / "app-schema" / "limits.json").read_text(encoding="utf-8"))


def _read(rel):
    return json.loads((FIXTURES / rel).read_text(encoding="utf-8"))


def _found(problems):
    return sorted([problem["path"], problem["code"]] for problem in problems)


def _parent(doc, path):
    for key in path[:-1]:
        doc = doc[key]
    return doc


def _fill_zones(doc, spaces, rings, points):
    """The ``zones`` edit, as fillZones in tests/model/app-schema.test.mjs builds it."""

    def share(n):
        return (10000 + n % 89990) / 100000

    for index in range(len(doc["spaces"]), spaces):
        doc["spaces"].append({"id": f"extra-{index + 1}", "name": f"Extra {index + 1}", "icon": "room", "zone": None, "area": ""})
    for i, space in enumerate(doc["spaces"]):
        space["zone"] = [
            [[share(i * 997 + r * 131 + j * 17), share(i * 593 + r * 71 + j * 29)] for j in range(points)]
            for r in range(rings)
        ]


def _build(case):
    if "doc" in case:
        return case["doc"]
    doc = _read(BASES[case["base"]])
    for edit in case.get("edits", []):
        if "set" in edit:
            _parent(doc, edit["set"])[edit["set"][-1]] = edit["value"]
        elif "delete" in edit:
            del _parent(doc, edit["delete"])[edit["delete"][-1]]
        elif "push" in edit:
            _parent(doc, [*edit["push"], 0]).append(edit["value"])
        elif "zones" in edit:
            _fill_zones(doc, **edit["zones"])
        else:
            raise AssertionError(f"unknown edit in {case['name']}")
    if case.get("pad"):
        doc["padding"] = "x" * case["pad"]
    return with_defaults(doc) if case.get("defaults") else doc


@pytest.mark.parametrize("name", sorted(BASES))
def test_valid_fixtures_have_no_problems(name):
    assert validate_home(_read(BASES[name])) == []


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_each_case_gives_the_problems_it_names(case):
    problems = validate_home(_build(case))
    assert _found(problems) == sorted(case["expect"])
    assert all(isinstance(problem["message"], str) and problem["message"] for problem in problems)


def test_never_raises():
    circular = _read(BASES["minimal"])
    circular["spaces"].append({"self": circular})
    for doc in (None, 42, "home", True, [], circular):
        assert _found(validate_home(doc)) == [["", "type"]]
    keys = ["schemaVersion", "id", "name", "plan", "spaces", "symbols", "panels", "alerts", "automationsInNow", "settings"]
    assert _found(validate_home({})) == sorted([key, "required"] for key in keys)


def test_limits_and_lists_match_the_shared_copy():
    assert SHARED["schemaVersion"] == SCHEMA_VERSION
    assert SHARED["limits"] == LIMITS
    assert SHARED["defaults"] == FIELD_DEFAULTS
    assert SHARED["typeKeys"] == TYPE_KEYS
    for name, values in SHARED["vocabularies"].items():
        assert list(getattr(app_validation, name)) == values, name
    # The button functions the controls store: BUTTON_FUNCTIONS and RF_ROLE_FUNCTIONS of schema.ts.
    assert SHARED["functions"]["catalogue"] == BUTTON_FUNCTIONS
    assert SHARED["functions"]["rfRoles"] == RF_ROLE_FUNCTIONS


def test_the_server_stores_only_the_functions_the_shared_catalogue_allows():
    """The same names tests/model/app-schema.test.mjs checks with isButtonFunction."""
    for name in SHARED["functions"]["valid"]:
        assert is_button_function(name), name
    for name in SHARED["functions"]["invalid"]:
        assert not is_button_function(name), repr(name)
    # Every function a key looks for is one of them.
    for keys in TYPE_KEYS.values():
        for functions in keys.values():
            assert all(is_button_function(name) for name in functions), functions
    for value in (None, 3, ["power"], "temp.2\u0663"):
        assert not is_button_function(value), repr(value)


def test_every_field_with_a_default_has_a_case_that_leaves_it_out():
    def left(field, where):
        return any(
            case.get("defaults") and any("delete" in edit and edit["delete"][-1] == field and edit["delete"][-3] == where
                                         for edit in case.get("edits", []))
            for case in CASES
        )

    for field in FIELD_DEFAULTS["ownPanel"]:
        assert left(field, "own"), f"ownPanel.{field}"
    for kind, fields in FIELD_DEFAULTS["blocks"].items():
        for field in fields:
            assert left(field, "blocks"), f"blocks.{kind}.{field}"


def test_size_fixture_stays_well_under_the_limit():
    doc = _read(BASES["size"])
    assert (len(doc["spaces"]), len(doc["symbols"]), len(doc["panels"]["own"])) == (25, 40, 10)
    assert home_bytes(doc) < LIMITS["homeBytes"] / 8


def test_integral_floats_count_as_whole_numbers():
    doc = _read(BASES["world-demo"])
    doc["plan"]["size"]["w"] = 1200.0
    doc["panels"]["now"]["blocks"][7]["shortcuts"][0]["minutes"] = 20.0
    doc["plan"]["backgrounds"][0]["fit"]["rotate"] = 90.0
    assert validate_home(doc) == []
    doc["schemaVersion"] = 1.0
    assert validate_home(doc) == []


def test_with_defaults_fills_a_copy_and_never_raises():
    doc = _read(BASES["world-demo"])
    del doc["panels"]["own"][0]["name"]
    del doc["panels"]["types"]["ac"]["blocks"][0]["win"]
    before = json.dumps(doc)
    filled = with_defaults(doc)
    assert json.dumps(doc) == before
    assert filled["panels"]["own"][0]["name"] == ""
    assert filled["panels"]["types"]["ac"]["blocks"][0]["win"] == "roller"
    assert validate_home(filled) == []
    for odd in (None, 42, "home", [], {}, {"panels": []}, {"panels": {"now": 1, "types": [], "own": {}}}):
        assert with_defaults(odd) == odd
    assert with_defaults({"panels": {"own": [None, {"blocks": [1, {"type": "hero"}]}]}}) == {
        "panels": {"own": [None, {"name": "", "blocks": [1, {"type": "hero", **FIELD_DEFAULTS["blocks"]["hero"]}]}]}
    }


def test_normalize_home_rounds_the_shares_as_normalize_home_in_typescript():
    for value, rounded in _read("app-schema/rounding.json"):
        doc = {"symbols": [{"position": {"x": value, "y": value}}], "spaces": [{"zone": [[[value, value]]]}]}
        out = normalize_home(doc)
        assert out["symbols"][0]["position"] == {"x": rounded, "y": rounded}, value
        assert out["spaces"][0]["zone"] == [[[rounded, rounded]]], value
    doc = _read(BASES["world-demo"])
    doc["symbols"][0]["position"]["x"] = 0.123456789
    doc["spaces"][0]["zone"][0][0] = [0.0000049, 0.9999951]
    before = json.dumps(doc)
    out = normalize_home(doc)
    assert json.dumps(doc) == before
    assert out["symbols"][0]["position"]["x"] == 0.12346
    assert out["spaces"][0]["zone"][0][0] == [0, 1]
    assert validate_home(out) == []
    assert normalize_home(_read(BASES["size"])) == _read(BASES["size"])
    for odd in (None, 42, "home", [], {}, {"symbols": 1, "spaces": [None, {"zone": 7}, {"zone": [1, [2]]}]}, {"symbols": [{"position": {"x": True}}]}):
        assert normalize_home(odd) == odd
