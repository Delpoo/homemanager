"""Build .work/release/homemanager.zip for a HACS integration release (zip_release).

The archive contains the files of custom_components/homemanager at its root,
including the frontend bundle produced by `npm run build`. Run after the build;
it never publishes anything.
"""

from pathlib import Path
import hashlib
import json
import re
import sys
import zipfile

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "custom_components" / "homemanager"
# Outside dist/ and the publication scan: a release asset is reviewed when attached.
TARGET = ROOT / ".work" / "release" / "homemanager.zip"

ALLOWED = frozenset({
    "__init__.py", "config_flow.py", "const.py", "errors.py", "manifest.json",
    "images.py", "model.py", "plan_link.py", "storage_policy.py", "store.py", "strings.json", "svg.py",
    "validation.py", "piece_look.py", "websocket.py", "translations/en.json", "translations/es.json",
    # The card bundle for dashboards and the sidebar panel's own bundle (scripts/build.mjs).
    "frontend/homemanager.js", "frontend/homemanager-app.js",
    # RF remote manager (docs/rf-manager.md).
    "rf.py", "rf_codec.py", "rf_entity.py", "rf_model.py", "rf_websocket.py",
    "button.py", "fan.py", "light.py",
    "ir.py", "ir_model.py", "ir_proxy.py", "ir_websocket.py", "remotes.py", "signals.py",
    "diagnostics.py", "diagnostic_websocket.py",
    "absolute_profiles.py", "absolute_remotes.py", "remote_catalog.py", "remote_resources_websocket.py",
    "ir_libraries.py", "timers.py", "automations.py",
    # Controls of the new panel: one list, press, Home Assistant controls (docs/remotes.md).
    "controls.py", "controls_websocket.py", "control_revision.py", "control_design.py",
    # The home document of the new panel (docs/app-schema.md) and its commands (docs/app-home.md).
    "app_validation.py", "app_homes.py", "app_websocket.py",
    # On/off of each symbol, alerts of each home and their actions for automations, on the server.
    "state_source.py", "alerts.py", "services.yaml",
    # «Did it respond?», the backup emitter and windows to a percentage.
    "sending.py", "send_settings.py", "responses.py", "window.py",
})
SENSITIVE = re.compile(rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b|\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b")


def package(source: Path = SOURCE, target: Path = TARGET) -> None:
    files: dict[str, bytes] = {}
    for path in source.rglob("*"):
        if path.is_symlink():
            raise ValueError("symlinks are forbidden in release inputs")
        if "__pycache__" in path.parts or not path.is_file():
            continue
        name = path.relative_to(source).as_posix()
        if name not in ALLOWED:
            raise ValueError("unexpected file in release inputs; review the package allowlist")
        body = path.read_bytes()
        if len(body) > 2_000_000 or SENSITIVE.search(body):
            raise ValueError("oversized or sensitive release input; content is not logged")
        files[name] = body
    if set(files) != ALLOWED:
        raise ValueError("missing release input; build the frontend first")
    manifest = json.loads(files["manifest.json"])
    if manifest["requirements"] != []:
        raise ValueError("new runtime dependencies require an explicit package review")
    target.parent.mkdir(parents=True, exist_ok=True)
    # Fixed order, timestamp and permissions make independent builds comparable.
    with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name, body in sorted(files.items()):
            entry = zipfile.ZipInfo(name, date_time=(2020, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            entry.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(entry, body, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(target) as archive:
        if set(archive.namelist()) != ALLOWED or any(archive.read(name) != files[name] for name in files):
            raise ValueError("release archive verification failed")
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    target.with_suffix(target.suffix + ".sha256").write_text(f"{digest}  {target.name}\n", encoding="utf-8")


if __name__ == "__main__":
    try:
        package()
    except (ValueError, OSError) as error:
        sys.exit(f"Package refused: {error}")
    print(f"Wrote and verified {TARGET.relative_to(ROOT)} ({TARGET.stat().st_size} bytes)")
