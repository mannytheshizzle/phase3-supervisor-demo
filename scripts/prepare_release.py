#!/usr/bin/env python3
"""Build the Phase 3 Pages artifact and verify its exact release ledger."""

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "survey-app"
LEGACY_COMMIT = "ebe3d499a4919ed089681ea0793e6d5537f4cf91"
URL = "https://mannytheshizzle.github.io/phase3-supervisor-demo/"
SOURCE_FILES = ("index.html", "package.json", "package-lock.json", "vite.config.ts", "tsconfig.json")
SOURCE_FOLDERS = ("src", "public", "schemas")
ASSET_NAME = re.compile(r"[A-Za-z0-9_-]+-[A-Za-z0-9_-]+\.(css|js)\Z")


def checksum(data):
    return hashlib.sha256(data).hexdigest()


def canonical(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode()


def inventory(directory):
    return {
        file.relative_to(directory).as_posix(): checksum(file.read_bytes())
        for file in sorted(directory.rglob("*"))
        if file.is_file()
    }


def save_json(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")


def source_digest():
    inputs = {name: checksum((APP / name).read_bytes()) for name in SOURCE_FILES}
    for name in SOURCE_FOLDERS:
        inputs.update({f"{name}/{key}": value for key, value in inventory(APP / name).items()})
    inputs["scripts/prepare_release.py"] = checksum(Path(__file__).read_bytes())
    return checksum(canonical(inputs))


def preserve_notices(output):
    prefix = "site/licenses/"
    names = subprocess.check_output(
        ["git", "ls-tree", "-r", "--name-only", LEGACY_COMMIT, "--", prefix], cwd=ROOT, text=True
    ).splitlines()
    licenses = output / "licenses"
    licenses.mkdir()
    for name in names:
        (licenses / name.removeprefix(prefix)).write_bytes(
            subprocess.check_output(["git", "show", f"{LEGACY_COMMIT}:{name}"], cwd=ROOT)
        )
    lock = json.loads((APP / "package-lock.json").read_text(encoding="utf-8"))
    parts = ["Third-party software notices for the Shared Spaces browser demonstration."]
    for path, item in sorted(lock["packages"].items()):
        if not path or item.get("dev"):
            continue
        notices = sorted((APP / path).glob("LICENSE*"))
        if not notices:
            raise RuntimeError(f"Missing license for {path}. Run npm ci in survey-app.")
        name = path.removeprefix("node_modules/")
        parts.extend(
            f"{name} {item['version']} ({item['license']})\n{file.read_text(encoding='utf-8').strip()}"
            for file in notices
        )
    (licenses / "SURVEY_SOFTWARE.txt").write_text("\n\n".join(parts) + "\n", encoding="utf-8")
    (licenses / "CURRENT_RELEASE.txt").write_text(
        "Shared Spaces is a non-commercial research demonstration.\n"
        "The legacy dataset notices are retained for attribution and provenance.\n"
        "This release uses original schematic illustrations and sends no participant data.\n"
        "It includes no legacy 3D meshes or recorded responses.\n", encoding="utf-8"
    )


def stage_site(output, release_id, digest):
    output.mkdir()
    dist = APP / "dist"
    for name in ("index.html", "demo-notice.html"):
        shutil.copy2(dist / name, output / name)
    (output / ".nojekyll").touch()
    assets = output / "assets"
    assets.mkdir()
    for file in sorted((dist / "assets").iterdir()):
        if not file.is_file() or not ASSET_NAME.fullmatch(file.name):
            raise RuntimeError(f"Unexpected Vite output: {file.name}")
        shutil.copy2(file, assets / file.name)
    (output / "schemas").mkdir()
    shutil.copy2(APP / "schemas" / "session.schema.json", output / "schemas" / "session.schema.json")
    preserve_notices(output)
    save_json(output / "build-info.json", {
        "release_id": release_id,
        "source_sha256": digest,
        "data_kind": "demonstration",
        "base_path": "/phase3-supervisor-demo/",
    })


def prepare():
    subprocess.run([sys.executable, "verify_release.py"], cwd=ROOT, check=True)
    digest = source_digest()
    release_id = f"phase3-{digest[:12]}"
    subprocess.run(["npm", "run", "build"], cwd=APP, env={**os.environ, "PHASE3_RELEASE_ID": release_id}, check=True)

    with tempfile.TemporaryDirectory(prefix="phase3-release-", dir=ROOT) as temp:
        stage = Path(temp)
        stage_site(stage / "site", release_id, digest)
        files = inventory(stage / "site")
        ledger = {
            "release_id": release_id,
            "data_kind": "demonstration",
            "manifest_hash": checksum(canonical(files)),
            "source_sha256": digest,
            "required_license_scope": "Non-commercial research demonstration; retain source and software attribution",
            "previous_release": {"id": "167dd2eb985bef18", "commit": LEGACY_COMMIT},
            "live_url": URL,
            "files": files,
        }
        save_json(stage / "RELEASE.json", ledger)
        shutil.copy2(ROOT / "verify_release.py", stage / "verify_release.py")
        subprocess.run([sys.executable, str(stage / "verify_release.py")], check=True)

        (ROOT / "site").rename(stage / "previous-site")
        (ROOT / "RELEASE.json").rename(stage / "previous-ledger.json")
        try:
            (stage / "site").rename(ROOT / "site")
            (stage / "RELEASE.json").rename(ROOT / "RELEASE.json")
            subprocess.run([sys.executable, "verify_release.py"], cwd=ROOT, check=True)
        except (OSError, subprocess.CalledProcessError):
            if (ROOT / "site").exists():
                (ROOT / "site").rename(stage / "failed-site")
            (stage / "previous-site").rename(ROOT / "site")
            (stage / "previous-ledger.json").replace(ROOT / "RELEASE.json")
            raise


if __name__ == "__main__":
    prepare()
