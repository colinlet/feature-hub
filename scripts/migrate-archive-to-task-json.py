#!/usr/bin/env python3
"""One-shot: move ~/workspace/archive tasks into workspace and write task.json.

Usage:
  python3 scripts/migrate-archive-to-task-json.py [/path/to/hub.config.json]
"""

from __future__ import annotations

import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))

from hub_lib import (  # noqa: E402
    expand_path,
    load_config,
    normalize_dir_raw,
    write_task_meta,
)


def main() -> int:
    config_path = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "hub.config.json")
    if not config_path.is_file():
        print(f"config not found: {config_path}", file=sys.stderr)
        return 1

    config = load_config(config_path)
    workspace: Path = config["workspace"]
    raw = json.loads(config_path.read_text(encoding="utf-8"))
    archive_raw = normalize_dir_raw(raw.get("archive")) or str(workspace / "archive")
    try:
        archive = expand_path(archive_raw)
    except (OSError, RuntimeError):
        archive = workspace / "archive"

    pattern = re.compile(config["root_pattern"])
    moved = 0
    tagged_active = 0
    tagged_done = 0

    if archive.is_dir() and archive.resolve() != workspace.resolve():
        for child in sorted(archive.iterdir(), key=lambda p: p.name.lower()):
            if not child.is_dir() or child.name.startswith("."):
                continue
            if not pattern.match(child.name):
                print(f"skip (pattern): {child.name}")
                continue
            dest = workspace / child.name
            if dest.exists():
                print(f"conflict, leave in archive: {child.name}")
                continue
            shutil.move(str(child), str(dest))
            write_task_meta(dest, {"status": "done"})
            moved += 1
            tagged_done += 1
            print(f"moved+done: {child.name}")

    if workspace.is_dir():
        for child in sorted(workspace.iterdir(), key=lambda p: p.name.lower()):
            if not child.is_dir() or child.name.startswith("."):
                continue
            if not pattern.match(child.name):
                continue
            meta_path = child / "task.json"
            if meta_path.is_file():
                continue
            # Newly moved tasks already have task.json; remaining get active.
            write_task_meta(child, {"status": "active"})
            tagged_active += 1
            print(f"active: {child.name}")

    print(
        f"done. moved={moved} tagged_done={tagged_done} tagged_active={tagged_active} "
        f"workspace={workspace}"
    )
    if archive.is_dir():
        try:
            leftover = [p.name for p in archive.iterdir() if not p.name.startswith(".")]
        except OSError:
            leftover = ["?"]
        if leftover:
            print(f"archive leftover (not removed): {archive} → {leftover}")
        else:
            print(f"archive empty: {archive} (safe to delete manually)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
