#!/usr/bin/env python3
"""Feature Hub: config parsing, path safety, workspace indexing."""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


DEFAULT_TEXT_EXTENSIONS = [
    ".md",
    ".markdown",
    ".mdown",
    ".mkd",
    ".mdx",
    ".txt",
    ".text",
    ".json",
    ".code-workspace",
    ".yaml",
    ".yml",
    ".toml",
    ".csv",
    ".log",
    ".py",
    ".js",
    ".ts",
    ".css",
    ".html",
    ".sh",
    ".rs",
    ".go",
    ".java",
    ".c",
    ".cpp",
    ".h",
]

DEFAULT_VIEWERS: dict[str, dict[str, str]] = {
    ".md": {"type": "markdown"},
    ".markdown": {"type": "markdown"},
    ".mdown": {"type": "markdown"},
    ".mkd": {"type": "markdown"},
    ".mdx": {"type": "markdown"},
    ".json": {"type": "json"},
    ".code-workspace": {"type": "json"},
    ".yaml": {"type": "code", "language": "yaml"},
    ".yml": {"type": "code", "language": "yaml"},
    ".toml": {"type": "code", "language": "toml"},
    ".py": {"type": "code", "language": "python"},
    ".js": {"type": "code", "language": "javascript"},
    ".ts": {"type": "code", "language": "typescript"},
    ".css": {"type": "code", "language": "css"},
    ".html": {"type": "html"},
    ".htm": {"type": "html"},
    ".sh": {"type": "code", "language": "bash"},
    ".rs": {"type": "code", "language": "rust"},
    ".go": {"type": "code", "language": "go"},
    ".java": {"type": "code", "language": "java"},
    ".c": {"type": "code", "language": "c"},
    ".cpp": {"type": "code", "language": "cpp"},
    ".h": {"type": "code", "language": "c"},
    ".txt": {"type": "plain"},
    ".text": {"type": "plain"},
    ".csv": {"type": "plain"},
    ".log": {"type": "plain"},
}

ASSET_EXTENSIONS = {
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".svg",
    ".bmp",
    ".ico",
}

VALID_VIEWER_TYPES = {"markdown", "json", "code", "plain", "html"}

# Files served under /preview/... (HTML pages + relative assets).
PREVIEW_EXTENSIONS = ASSET_EXTENSIONS | {
    ".html",
    ".htm",
    ".css",
    ".js",
    ".mjs",
    ".cjs",
    ".json",
    ".map",
    ".txt",
    ".xml",
    ".wasm",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".eot",
    ".mp3",
    ".mp4",
    ".webm",
    ".pdf",
}

DIR_KEYS = ("workspace", "knowledge", "tools")

DEFAULT_DIRS: dict[str, str] = {
    "workspace": "~/workspace",
    "knowledge": "~/knowledge",
    "tools": "~/toolbox",
}

DIR_LABELS: dict[str, str] = {
    "workspace": "Workspace",
    "knowledge": "领域知识",
    "tools": "工具",
}

TASK_META_NAME = "task.json"
TASK_STATUSES = frozenset({"active", "done", "deleted"})

# Directory names skipped while building the tasks index (pruned during walk).
DEFAULT_INDEX_IGNORE_DIRS = frozenset(
    {
        "node_modules",
        "target",
        "vendor",
        "__pycache__",
        "dist",
        "build",
    }
)


def expand_path(raw: str) -> Path:
    return Path(os.path.expanduser(raw)).resolve()


def normalize_dir_raw(raw: Any) -> str:
    return str(raw or "").strip()


def validate_dir_path(raw: Any, *, require_exists: bool = False) -> dict[str, Any]:
    text = normalize_dir_raw(raw)
    if not text:
        return {
            "ok": False,
            "raw": text,
            "resolved": None,
            "exists": False,
            "error": "路径不能为空",
        }
    try:
        resolved = expand_path(text)
    except (OSError, RuntimeError) as exc:
        return {
            "ok": False,
            "raw": text,
            "resolved": None,
            "exists": False,
            "error": f"无法解析路径：{exc}",
        }

    exists = resolved.is_dir()
    if resolved.exists() and not resolved.is_dir():
        return {
            "ok": False,
            "raw": text,
            "resolved": str(resolved),
            "exists": False,
            "error": "不是目录",
        }
    if require_exists and not exists:
        return {
            "ok": False,
            "raw": text,
            "resolved": str(resolved),
            "exists": False,
            "error": "路径不存在",
        }
    return {
        "ok": True,
        "raw": text,
        "resolved": str(resolved),
        "exists": exists,
        "error": None if exists else "目录尚不存在（可先保存）",
    }


def normalize_repo_roots(raw: Any) -> list[str]:
    items: list[Any]
    if raw is None:
        items = []
    elif isinstance(raw, list):
        items = raw
    elif isinstance(raw, str):
        items = [raw]
    else:
        items = []

    out: list[str] = []
    seen: set[str] = set()
    for item in items:
        text = normalize_dir_raw(item)
        if not text or text in seen:
            continue
        seen.add(text)
        out.append(text)
    return out


def validate_repo_roots(raw: Any) -> tuple[list[dict[str, Any]], list[str], bool]:
    """Return (statuses, accepted_raws, all_ok). Empty list is valid."""
    texts = normalize_repo_roots(raw)
    statuses: list[dict[str, Any]] = []
    accepted: list[str] = []
    all_ok = True
    seen_resolved: set[str] = set()
    for text in texts:
        status = validate_dir_path(text, require_exists=False)
        statuses.append(status)
        if not status["ok"]:
            all_ok = False
            continue
        resolved = str(status.get("resolved") or "")
        if resolved and resolved in seen_resolved:
            continue
        if resolved:
            seen_resolved.add(resolved)
        accepted.append(status["raw"])
    return statuses, accepted, all_ok


def public_repo_roots(config: dict[str, Any]) -> list[dict[str, Any]]:
    raws = list(config.get("repo_roots_raw") or [])
    out: list[dict[str, Any]] = []
    for raw in raws:
        status = validate_dir_path(raw, require_exists=False)
        out.append(
            {
                "raw": status["raw"],
                "resolved": status.get("resolved"),
                "ok": bool(status["ok"]),
                "exists": bool(status.get("exists")),
                "error": status.get("error"),
            }
        )
    return out


def public_config(config: dict[str, Any]) -> dict[str, Any]:
    dirs: dict[str, Any] = {}
    for key in DIR_KEYS:
        raw = str(config.get("dirs_raw", {}).get(key, DEFAULT_DIRS[key]))
        resolved = config.get(key)
        status = validate_dir_path(raw, require_exists=(key == "workspace"))
        dirs[key] = {
            "label": DIR_LABELS[key],
            "raw": raw,
            "resolved": str(resolved) if resolved is not None else status.get("resolved"),
            "ok": bool(status["ok"]),
            "exists": bool(status.get("exists")),
            "error": status.get("error"),
        }
    repo_roots = public_repo_roots(config)
    return {
        "host": config["host"],
        "port": config["port"],
        "workspace": dirs["workspace"]["raw"],
        "knowledge": dirs["knowledge"]["raw"],
        "tools": dirs["tools"]["raw"],
        "repoRoots": [item["raw"] for item in repo_roots],
        "dirs": dirs,
        "repoRootEntries": repo_roots,
        "rootPattern": config["root_pattern"],
        "textExtensions": sorted(config["text_extensions"]),
        "viewers": config["viewers"],
    }


def read_config_file(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, dict):
        raise ValueError("config root must be an object")
    return data


def write_config_file(path: Path, data: dict[str, Any]) -> None:
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(path)


def update_dir_paths(
    config_path: Path,
    updates: dict[str, Any],
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """Validate and persist workspace path only. Returns (config, error_payload).

    Other directory fields (knowledge / tools / repoRoots) remain
    file-edited via hub.config.json; the Settings UI no longer writes them.
    """
    if not isinstance(updates, dict):
        return None, {"error": "body must be an object", "fields": {}}

    if "workspace" not in updates:
        return None, {"error": "未提供 workspace", "fields": {}}

    status = validate_dir_path(updates.get("workspace"), require_exists=True)
    fields = {"workspace": status}
    if not status["ok"]:
        return None, {"error": "Workspace 目录无效", "fields": fields}

    data = read_config_file(config_path)
    data["workspace"] = status["raw"]
    write_config_file(config_path, data)
    return load_config(config_path), None


def normalize_ext(raw: str) -> str:
    ext = str(raw or "").strip().lower()
    if not ext:
        return ""
    return ext if ext.startswith(".") else f".{ext}"


def normalize_viewer(raw: Any) -> dict[str, str] | None:
    if not isinstance(raw, dict):
        return None
    viewer_type = str(raw.get("type", "")).strip().lower()
    if viewer_type not in VALID_VIEWER_TYPES:
        return None
    out: dict[str, str] = {"type": viewer_type}
    language = str(raw.get("language", "")).strip()
    if language:
        out["language"] = language
    elif viewer_type == "code":
        out["language"] = "plaintext"
    return out


def merge_text_extensions(data: dict[str, Any]) -> set[str]:
    exts = {normalize_ext(x) for x in DEFAULT_TEXT_EXTENSIONS}
    custom = data.get("textExtensions")
    if isinstance(custom, list):
        for item in custom:
            ext = normalize_ext(item)
            if ext:
                exts.add(ext)
    return {e for e in exts if e}


def merge_viewers(data: dict[str, Any]) -> dict[str, dict[str, str]]:
    viewers: dict[str, dict[str, str]] = {
        ext: dict(spec) for ext, spec in DEFAULT_VIEWERS.items()
    }
    custom = data.get("viewers")
    if isinstance(custom, dict):
        for key, value in custom.items():
            ext = normalize_ext(key)
            spec = normalize_viewer(value)
            if ext and spec:
                viewers[ext] = spec
    return viewers


def merge_index_ignore_dirs(data: dict[str, Any]) -> frozenset[str]:
    names = set(DEFAULT_INDEX_IGNORE_DIRS)
    custom = data.get("indexIgnore")
    if isinstance(custom, list):
        for item in custom:
            name = str(item or "").strip().strip("/").strip("\\")
            if not name or "/" in name or "\\" in name or name in (".", ".."):
                continue
            names.add(name)
    return frozenset(names)


def resolve_viewer(
    ext: str,
    text_extensions: set[str],
    viewers: dict[str, dict[str, str]],
) -> dict[str, str] | None:
    """Return viewer spec if readable; viewers imply readable."""
    if ext in viewers:
        return dict(viewers[ext])
    if ext in text_extensions:
        return {"type": "plain"}
    return None


def load_config(path: Path) -> dict[str, Any]:
    data = read_config_file(path)

    dirs_raw: dict[str, str] = {}
    dirs_resolved: dict[str, Path] = {}
    for key in DIR_KEYS:
        raw = normalize_dir_raw(data.get(key, DEFAULT_DIRS[key])) or DEFAULT_DIRS[key]
        dirs_raw[key] = raw
        dirs_resolved[key] = expand_path(raw)

    repo_roots_raw = normalize_repo_roots(data.get("repoRoots", data.get("repos")))
    repo_roots_resolved: list[Path] = []
    for raw in repo_roots_raw:
        try:
            repo_roots_resolved.append(expand_path(raw))
        except (OSError, RuntimeError):
            continue

    pattern = str(data.get("taskPattern", r"^\d{2}-.+"))
    try:
        root_re = re.compile(pattern)
    except re.error as exc:
        raise SystemExit(f"invalid taskPattern: {exc}") from exc

    text_extensions = merge_text_extensions(data)
    viewers = merge_viewers(data)
    # Any mapped viewer is readable.
    text_extensions |= set(viewers.keys())

    editor_bin = normalize_dir_raw(data.get("grokBuildBin")) or normalize_dir_raw(
        data.get("cursorBin")
    )
    index_ignore_dirs = merge_index_ignore_dirs(data)

    return {
        "host": str(data.get("host", "127.0.0.1")),
        "port": int(data.get("port", 9527)),
        "config_path": path.resolve(),
        "dirs_raw": dirs_raw,
        "repo_roots_raw": repo_roots_raw,
        "workspace": dirs_resolved["workspace"],
        "knowledge": dirs_resolved["knowledge"],
        "tools": dirs_resolved["tools"],
        "repo_roots": repo_roots_resolved,
        "editor_bin": editor_bin or None,
        "cursor_bin": editor_bin or None,  # compat alias
        "root_re": root_re,
        "root_pattern": pattern,
        "text_extensions": text_extensions,
        "viewers": viewers,
        "index_ignore_dirs": index_ignore_dirs,
    }


ROOT_KINDS = ("workspace",)


def normalize_root_kind(raw: Any) -> str | None:
    """Normalize kind. Legacy 'archive' maps to workspace (status lives in task.json)."""
    kind = str(raw or "").strip().lower()
    if kind in ROOT_KINDS or kind == "archive":
        return "workspace"
    if not kind:
        return None
    return None


def base_for_kind(config: dict[str, Any], kind: str) -> Path | None:
    kind = normalize_root_kind(kind) or ""
    if kind != "workspace":
        return None
    base = config.get("workspace")
    return base if isinstance(base, Path) else None


def normalize_task_status(raw: Any) -> str:
    text = str(raw or "").strip().lower()
    if text in {"deleted", "删除", "已删除"}:
        return "deleted"
    if text in {"done", "completed", "已完成"}:
        return "done"
    return "active"


def normalize_template_id(raw: Any) -> str | None:
    text = str(raw or "").strip()
    if not text or text in {".", ".."}:
        return None
    if any(ch in text for ch in ("/", "\\", "\0")):
        return None
    if len(text) > 80:
        return None
    return text


def task_meta_path(root_path: Path) -> Path:
    return root_path / TASK_META_NAME


def read_task_meta(root_path: Path) -> dict[str, Any]:
    """Load task.json; missing/invalid → status active (template omitted)."""
    path = task_meta_path(root_path)
    if not path.is_file():
        return {"status": "active"}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"status": "active"}
    if not isinstance(data, dict):
        return {"status": "active"}
    out: dict[str, Any] = {"status": normalize_task_status(data.get("status"))}
    template = normalize_template_id(data.get("template"))
    if template:
        out["template"] = template
    return out


def write_task_meta(
    root_path: Path,
    meta: dict[str, Any],
    *,
    merge: bool = True,
) -> dict[str, Any]:
    """Persist task.json. With merge=True, preserves existing template unless overridden."""
    current = read_task_meta(root_path) if merge else {}
    status = normalize_task_status(
        meta["status"] if "status" in meta else current.get("status")
    )
    payload: dict[str, Any] = {"status": status}
    if "template" in meta:
        template = normalize_template_id(meta.get("template"))
    else:
        template = normalize_template_id(current.get("template"))
    if template:
        payload["template"] = template
    path = task_meta_path(root_path)
    text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(path)
    return payload


def find_root(
    config: dict[str, Any],
    root_id: str,
    root_kind: Any = None,
) -> tuple[Path | None, str | None]:
    """Resolve a task folder under workspace. Returns (path, kind)."""
    if not root_id or "/" in root_id or "\\" in root_id or root_id in (".", ".."):
        return None, None
    if not config["root_re"].match(root_id):
        return None, None

    _ = normalize_root_kind(root_kind)  # accept legacy archive kind in URLs
    base = config.get("workspace")
    if not isinstance(base, Path) or not base.is_dir():
        return None, None
    # root_id is a single path segment; allow first-level outbound symlinks.
    entry = base / root_id
    if entry.is_dir():
        return entry.resolve(), "workspace"
    return None, None


def safe_join(root_path: Path, relative: str) -> Path | None:
    """Join a task-relative path without resolving symlinks for containment.

    Intentional outbound links (e.g. knowledge includes) stay reachable; ``..``
    and absolute segments are still rejected. Callers may follow symlinks via
    ``is_dir()`` / ``is_file()`` / open.
    """
    relative = urllib.parse.unquote(relative or "").lstrip("/")
    if not relative:
        return root_path
    parts = Path(relative).parts
    if not parts or any(p in ("", ".", "..") for p in parts):
        return None
    if any(Path(p).is_absolute() for p in parts):
        return None
    candidate = root_path.joinpath(*parts)
    try:
        candidate.relative_to(root_path)
    except ValueError:
        return None
    return candidate


def _visible_children(directory: Path) -> list[Path]:
    try:
        return [c for c in directory.iterdir() if not c.name.startswith(".")]
    except PermissionError:
        return []


def _dir_item_count(directory: Path) -> int:
    return len(_visible_children(directory))


def _tree_file_stats(
    directory: Path,
    ignore_dirs: frozenset[str] | None = None,
) -> tuple[int, int]:
    ignore = ignore_dirs if ignore_dirs is not None else DEFAULT_INDEX_IGNORE_DIRS
    md_count = 0
    file_count = 0
    md_suffixes = {".md", ".markdown"}
    try:
        # Prune ignored directory names while walking; rglob cannot skip subtrees.
        for root, dirs, files in os.walk(directory, followlinks=False):
            dirs[:] = [
                name
                for name in dirs
                if not name.startswith(".") and name not in ignore
            ]
            for name in files:
                if name.startswith("."):
                    continue
                file_count += 1
                if Path(name).suffix.lower() in md_suffixes:
                    md_count += 1
    except PermissionError:
        pass
    return md_count, file_count


def entry_payload(child: Path, root_path: Path, config: dict[str, Any]) -> dict[str, Any]:
    rel = child.relative_to(root_path).as_posix()
    if child.is_dir():
        return {
            "type": "dir",
            "name": child.name,
            "path": rel,
            "itemCount": _dir_item_count(child),
        }
    suffix = child.suffix.lower()
    viewer = resolve_viewer(suffix, config["text_extensions"], config["viewers"])
    size_bytes = 0
    try:
        size_bytes = child.stat().st_size
    except OSError:
        size_bytes = 0
    payload: dict[str, Any] = {
        "type": "file",
        "name": child.name,
        "path": rel,
        "ext": suffix.lstrip("."),
        "size": size_bytes,
        "readable": viewer is not None,
        "markdown": bool(viewer and viewer.get("type") == "markdown"),
    }
    if viewer:
        payload["viewer"] = viewer
    return payload


def list_kind_roots(config: dict[str, Any], kind: str = "workspace") -> list[dict[str, Any]]:
    kind = normalize_root_kind(kind) or "workspace"
    base = base_for_kind(config, kind)
    root_re: re.Pattern[str] = config["root_re"]
    if base is None or not base.is_dir():
        return []

    entries: list[dict[str, Any]] = []
    try:
        children = sorted(base.iterdir(), key=lambda p: p.name.lower())
    except PermissionError:
        return []

    for child in children:
        if not child.is_dir() or child.name.startswith("."):
            continue
        if not root_re.match(child.name):
            continue
        ignore_dirs = config.get("index_ignore_dirs")
        if not isinstance(ignore_dirs, frozenset):
            ignore_dirs = DEFAULT_INDEX_IGNORE_DIRS
        md_count, file_count = _tree_file_stats(child, ignore_dirs)
        meta = read_task_meta(child)
        entry: dict[str, Any] = {
            "type": "dir",
            "name": child.name,
            "path": child.name,
            "prefix": child.name.split("-", 1)[0],
            "title": child.name.split("-", 1)[1] if "-" in child.name else child.name,
            "status": meta["status"],
            "rootKind": "workspace",
            "mdCount": md_count,
            "fileCount": file_count,
        }
        if meta.get("template"):
            entry["template"] = meta["template"]
        entries.append(entry)
    return entries


def list_workspace_roots(config: dict[str, Any]) -> list[dict[str, Any]]:
    """All task roots under workspace (status from task.json)."""
    return list_kind_roots(config, "workspace")


def list_dir(directory: Path, root_path: Path, config: dict[str, Any]) -> list[dict[str, Any]]:
    if not directory.is_dir():
        return []
    entries: list[dict[str, Any]] = []
    try:
        children = sorted(
            directory.iterdir(),
            key=lambda p: (not p.is_dir(), p.name.lower()),
        )
    except PermissionError:
        return []

    for child in children:
        if child.name.startswith("."):
            continue
        entries.append(entry_payload(child, root_path, config))
    return entries


def entries_to_tasks(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    tasks: list[dict[str, Any]] = []
    for e in entries:
        task: dict[str, Any] = {
            "id": e["name"],
            "name": e["name"],
            "prefix": e["prefix"],
            "title": e["title"],
            "status": e.get("status", "active"),
            "rootKind": e.get("rootKind", "workspace"),
            "mdCount": e.get("mdCount", 0),
            "fileCount": e.get("fileCount", 0),
        }
        if e.get("template"):
            task["template"] = e["template"]
        tasks.append(task)
    return tasks


TASK_WORKSPACE_NAME = "main.code-workspace"
_TASK_PREFIX_RE = re.compile(r"^(\d+)-")

# Default Cursor/VS Code settings baked into new task workspaces.
DEFAULT_WORKSPACE_SETTINGS: dict[str, Any] = {
    "git.autoRepositoryDetection": "openEditors",
    "git.repositoryScanMaxDepth": 0,
    "git.autorefresh": False,
    "git.autofetch": False,
    "search.followSymlinks": False,
    "files.watcherExclude": {
        "**/target/**": True,
        "**/vendor/**": True,
        "**/node_modules/**": True,
        "**/.git/objects/**": True,
        "**/.git/subtree-cache/**": True,
    },
    "search.exclude": {
        "**/target": True,
        "**/vendor": True,
        "**/node_modules": True,
    },
    "files.exclude": {
        "**/target": True,
    },
}


def _workspace_folder_path(dest: Path, target: Path) -> str:
    """Prefer a short relative path; fall back to absolute when too deep."""
    dest_r = Path(os.path.realpath(dest))
    target_r = Path(os.path.realpath(target))
    try:
        rel = Path(os.path.relpath(target_r, dest_r)).as_posix()
    except ValueError:
        return target_r.as_posix()
    ups = 0
    for part in Path(rel).parts:
        if part == "..":
            ups += 1
        else:
            break
    if ups > 4:
        return target_r.as_posix()
    return rel


def default_workspace_settings() -> dict[str, Any]:
    return json.loads(json.dumps(DEFAULT_WORKSPACE_SETTINGS))


def build_task_code_workspace(
    title: str,
    dest: Path,
    repo_paths: list[str] | None = None,
    *,
    extra_folders: list[str] | None = None,
) -> dict[str, Any]:
    """Build a VS Code / Cursor multi-root workspace for a new task.

    Folder order: task root → extra_folders (toolbox etc.) → repo_paths.
    """
    folders: list[dict[str, str]] = [
        {"name": title, "path": "."},
    ]
    seen: set[str] = {str(Path(os.path.realpath(dest)))}
    for raw in list(extra_folders or []) + list(repo_paths or []):
        folder = Path(raw).expanduser().resolve()
        key = str(Path(os.path.realpath(folder)))
        if key in seen:
            continue
        seen.add(key)
        path = _workspace_folder_path(dest, folder)
        folders.append(
            {
                "name": folder.name or path,
                "path": path,
            }
        )
    return {"folders": folders, "settings": default_workspace_settings()}


def task_title_from_id(root_id: str) -> str:
    text = str(root_id or "").strip()
    match = _TASK_PREFIX_RE.match(text)
    if match:
        return text[match.end() :] or text
    if "-" in text:
        return text.split("-", 1)[1] or text
    return text


def task_workspace_path(root_path: Path) -> Path:
    return root_path / TASK_WORKSPACE_NAME


def _normalize_workspace_folder_entry(
    raw: Any,
    *,
    dest: Path,
) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    path_text = normalize_dir_raw(raw.get("path"))
    if not path_text:
        return None
    name = str(raw.get("name") or "").strip()
    locked = path_text in {".", "./"}
    if locked:
        path_text = "."
        resolved = str(dest.resolve())
        exists = dest.is_dir()
        ok = True
        error = None
    else:
        candidate = Path(path_text)
        if not candidate.is_absolute():
            candidate = (dest / candidate).resolve()
        else:
            candidate = candidate.expanduser().resolve()
        status = validate_dir_path(str(candidate), require_exists=False)
        ok = bool(status["ok"])
        error = status.get("error")
        exists = bool(status.get("exists"))
        resolved = status.get("resolved")
        path_text = _workspace_folder_path(dest, candidate) if ok and resolved else path_text
        if not name and resolved:
            name = Path(str(resolved)).name
    if not name:
        name = Path(path_text).name or path_text
    return {
        "name": name,
        "path": path_text,
        "resolved": resolved,
        "ok": ok,
        "exists": exists,
        "locked": locked,
        "error": error,
    }


def ensure_task_workspace_doc(root_path: Path, root_id: str) -> dict[str, Any]:
    """Load main.code-workspace or synthesize a default document."""
    path = task_workspace_path(root_path)
    data: dict[str, Any] | None = None
    if path.is_file():
        try:
            loaded = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                data = loaded
        except (OSError, json.JSONDecodeError):
            data = None
    if data is None:
        data = build_task_code_workspace(task_title_from_id(root_id), root_path)

    folders_raw = data.get("folders")
    if not isinstance(folders_raw, list):
        folders_raw = []
    folders: list[dict[str, Any]] = []
    seen: set[str] = set()
    has_dot = False
    for item in folders_raw:
        entry = _normalize_workspace_folder_entry(item, dest=root_path)
        if entry is None:
            continue
        key = str(entry.get("resolved") or entry["path"])
        if key in seen:
            continue
        seen.add(key)
        if entry["locked"]:
            has_dot = True
        folders.append(entry)

    if not has_dot:
        folders.insert(
            0,
            {
                "name": task_title_from_id(root_id),
                "path": ".",
                "resolved": str(root_path.resolve()),
                "ok": True,
                "exists": root_path.is_dir(),
                "locked": True,
                "error": None,
            },
        )

    settings = data.get("settings")
    if not isinstance(settings, dict):
        settings = {}
    return {
        "folders": folders,
        "settings": settings,
        "exists": path.is_file(),
        "path": str(path),
    }


def public_task_workspace(
    config: dict[str, Any],
    root_id: str,
    root_kind: Any = None,
) -> dict[str, Any]:
    root_path, kind = find_root(config, root_id, root_kind)
    if root_path is None or kind is None:
        raise ValueError("unknown folder")
    doc = ensure_task_workspace_doc(root_path, root_id)
    meta = read_task_meta(root_path)
    out: dict[str, Any] = {
        "root": root_id,
        "rootKind": kind,
        "status": meta["status"],
        "title": task_title_from_id(root_id),
        "workspaceFile": doc["path"],
        "exists": doc["exists"],
        "folders": doc["folders"],
        "settings": doc["settings"],
        "editable": True,
    }
    if meta.get("template"):
        out["template"] = meta["template"]
    return out


_GIT_TIMEOUT_SEC = 3.0
_GIT_DIFF_TIMEOUT_SEC = 8.0
_GIT_NETWORK_TIMEOUT_SEC = 60.0
_GIT_DIFF_MAX_CHARS = 400_000
_GIT_LOG_LIMIT = 50
_GIT_BINARY_DIFF_RE = re.compile(r"^Binary files .+ differ\s*$", re.M)
_GIT_SHA_RE = re.compile(r"^[0-9a-fA-F]{7,40}$")


def _run_git(
    cwd: Path,
    *args: str,
    timeout: float = _GIT_TIMEOUT_SEC,
    strip_stdout: bool = True,
    input_text: str | None = None,
) -> tuple[int, str, str]:
    try:
        proc = subprocess.run(  # noqa: S603
            ["git", "-C", str(cwd), *args],
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
            input=input_text,
        )
        stdout = proc.stdout or ""
        stderr = (proc.stderr or "").strip()
        if strip_stdout:
            stdout = stdout.strip()
        return proc.returncode, stdout, stderr
    except subprocess.TimeoutExpired:
        return 1, "", "git timeout"
    except OSError as exc:
        return 1, "", str(exc)


def _git_status_for_folder(folder: dict[str, Any]) -> dict[str, Any]:
    """Read-only git summary for one workspace folder entry."""
    name = str(folder.get("name") or folder.get("path") or "")
    path = str(folder.get("path") or "")
    resolved = folder.get("resolved")
    base: dict[str, Any] = {
        "name": name,
        "path": path,
        "resolved": resolved,
        "ok": bool(folder.get("ok", True)),
        "exists": bool(folder.get("exists", False)),
        "isGit": False,
    }
    if folder.get("error"):
        base["error"] = folder["error"]
    if not resolved or not folder.get("ok", True):
        base["error"] = base.get("error") or "path unavailable"
        return base
    root = Path(str(resolved))
    if not root.is_dir():
        base["error"] = "directory missing"
        return base

    code, out, err = _run_git(root, "rev-parse", "--is-inside-work-tree")
    if code != 0 or out != "true":
        return base

    base["isGit"] = True
    code_b, branch, _ = _run_git(root, "branch", "--show-current")
    if code_b == 0 and branch:
        base["branch"] = branch
        base["detached"] = False
    else:
        code_h, short, _ = _run_git(root, "rev-parse", "--short", "HEAD")
        base["branch"] = short if code_h == 0 and short else "(unknown)"
        base["detached"] = True

    code_s, porcelain, err_s = _run_git(root, "status", "--porcelain")
    if code_s != 0:
        base["error"] = err_s or err or "git status failed"
        base["dirty"] = None
        base["dirtyCount"] = None
        return base
    lines = [ln for ln in porcelain.splitlines() if ln.strip()] if porcelain else []
    base["dirty"] = bool(lines)
    base["dirtyCount"] = len(lines)

    code_l, branch_out, _ = _run_git(
        root, "for-each-ref", "--format=%(refname:short)", "refs/heads/"
    )
    branches: list[str] = []
    if code_l == 0 and branch_out:
        branches = [ln.strip() for ln in branch_out.splitlines() if ln.strip()]
    base["branches"] = branches
    _attach_upstream_info(root, base)
    return base


def _validate_git_branch_name(branch: str) -> str:
    name = str(branch or "").strip()
    if not name or name.startswith("-") or not _BRANCH_NAME_RE.match(name):
        raise ValueError("无效的分支名")
    if ".." in name or name.endswith(".lock") or name.endswith("/"):
        raise ValueError("无效的分支名")
    return name


def _validate_git_ref(ref: str) -> str:
    text = str(ref or "").strip()
    if not text or text.startswith("-") or ".." in text or "\n" in text or "\0" in text:
        raise ValueError("无效的提交引用")
    if _GIT_SHA_RE.match(text):
        return text
    if _BRANCH_NAME_RE.match(text):
        return text
    raise ValueError("无效的提交引用")


def _git_is_dirty(repo: Path) -> bool:
    code, porcelain, err = _run_git(repo, "status", "--porcelain")
    if code != 0:
        raise ValueError(err or "git status failed")
    return any(ln.strip() for ln in (porcelain or "").splitlines())


def _git_require_clean(repo: Path) -> None:
    if _git_is_dirty(repo):
        raise ValueError("有未提交改动，无法执行该操作")


def _git_remote_branch_map(repo: Path) -> dict[str, str]:
    """Map local-style branch name -> remote ref (prefer origin/)."""
    mapping: dict[str, str] = {}
    for remote in _git_remotes_tree(repo):
        for branch in remote.get("branches") or []:
            name = str(branch.get("name") or "")
            ref = str(branch.get("ref") or "")
            if not name or not ref:
                continue
            if name in mapping and not ref.startswith("origin/"):
                continue
            mapping[name] = ref
    return mapping


def _git_remotes_tree(repo: Path) -> list[dict[str, Any]]:
    """Remote names with their remote-tracking branches."""
    code_r, remotes_out, _ = _run_git(repo, "remote")
    remote_names = [
        ln.strip() for ln in (remotes_out or "").splitlines() if ln.strip()
    ]
    if code_r != 0:
        remote_names = []
    code, out, _ = _run_git(
        repo, "for-each-ref", "--format=%(refname:short)", "refs/remotes/"
    )
    by_remote: dict[str, list[dict[str, str]]] = {name: [] for name in remote_names}
    if code == 0 and out:
        for ln in out.splitlines():
            short = ln.strip()
            if not short or short.endswith("/HEAD"):
                continue
            parts = short.split("/", 1)
            if len(parts) != 2:
                continue
            remote, branch = parts[0], parts[1]
            if remote not in by_remote:
                by_remote[remote] = []
            by_remote[remote].append({"name": branch, "ref": short})
    result: list[dict[str, Any]] = []
    ordered = list(remote_names)
    for name in by_remote:
        if name not in ordered:
            ordered.append(name)
    for name in ordered:
        branches = by_remote.get(name) or []
        branches.sort(key=lambda b: str(b.get("name") or ""))
        url = ""
        code_u, url_out, _ = _run_git(repo, "remote", "get-url", name)
        if code_u == 0 and url_out:
            url = url_out.strip()
        result.append({"name": name, "url": url or None, "branches": branches})
    return result


def _git_ahead_behind(repo: Path, left: str, right: str) -> tuple[int | None, int | None]:
    code, out, _ = _run_git(
        repo, "rev-list", "--left-right", "--count", f"{left}...{right}"
    )
    if code != 0 or not out:
        return None, None
    parts = out.split()
    if len(parts) != 2:
        return None, None
    try:
        return int(parts[0]), int(parts[1])
    except ValueError:
        return None, None


def _attach_upstream_info(repo: Path, base: dict[str, Any]) -> None:
    if base.get("detached"):
        base["upstream"] = None
        base["ahead"] = None
        base["behind"] = None
        return
    code, upstream, _ = _run_git(repo, "rev-parse", "--abbrev-ref", "@{upstream}")
    if code != 0 or not upstream:
        base["upstream"] = None
        base["ahead"] = None
        base["behind"] = None
        return
    base["upstream"] = upstream
    behind, ahead = _git_ahead_behind(repo, upstream, "HEAD")
    base["behind"] = behind
    base["ahead"] = ahead


def _git_local_branch_rows(repo: Path) -> list[dict[str, Any]]:
    code, out, err = _run_git(
        repo,
        "for-each-ref",
        "--format=%(refname:short)%00%(upstream:short)%00%(HEAD)",
        "refs/heads/",
    )
    if code != 0:
        raise ValueError(err or "无法列出本地分支")
    remote_map = _git_remote_branch_map(repo)
    rows: list[dict[str, Any]] = []
    for ln in (out or "").splitlines():
        parts = ln.split("\0")
        if not parts or not parts[0].strip():
            continue
        name = parts[0].strip()
        upstream = parts[1].strip() if len(parts) > 1 else ""
        head_mark = parts[2].strip() if len(parts) > 2 else ""
        ahead = behind = None
        if upstream:
            behind, ahead = _git_ahead_behind(repo, upstream, name)
        remote_ref = remote_map.get(name)
        rows.append(
            {
                "name": name,
                "current": head_mark == "*",
                "upstream": upstream or None,
                "ahead": ahead,
                "behind": behind,
                "hasRemoteSame": bool(remote_ref),
                "remoteRef": remote_ref,
            }
        )
    rows.sort(key=lambda r: (not r["current"], str(r["name"])))
    return rows


def _git_commit_log(repo: Path, ref: str, *, limit: int = _GIT_LOG_LIMIT) -> list[dict[str, str]]:
    safe_ref = _validate_git_ref(ref)
    code, out, err = _run_git(
        repo,
        "log",
        f"-n{max(1, min(int(limit), 100))}",
        "--format=%H%x00%h%x00%s%x00%an%x00%ae%x00%aI",
        safe_ref,
        strip_stdout=False,
    )
    if code != 0:
        raise ValueError(err or "无法读取提交历史")
    commits: list[dict[str, str]] = []
    for ln in (out or "").splitlines():
        parts = ln.split("\0")
        if len(parts) < 3:
            continue
        commits.append(
            {
                "hash": parts[0].strip(),
                "short": parts[1].strip(),
                "subject": parts[2].strip(),
                "author": parts[3].strip() if len(parts) > 3 else "",
                "email": parts[4].strip() if len(parts) > 4 else "",
                "date": parts[5].strip() if len(parts) > 5 else "",
            }
        )
    return commits


def _git_rebase_state(repo: Path) -> dict[str, Any]:
    git_dir_code, git_dir, _ = _run_git(repo, "rev-parse", "--git-path", ".")
    base = Path(git_dir) if git_dir_code == 0 and git_dir else repo / ".git"
    if not base.is_absolute():
        base = repo / base
    in_progress = (base / "rebase-merge").is_dir() or (base / "rebase-apply").is_dir()
    dirty = False
    try:
        dirty = _git_is_dirty(repo)
    except ValueError:
        dirty = True
    return {"inProgress": in_progress, "dirty": dirty}


def task_git_status(
    config: dict[str, Any],
    root_id: str,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Git branch + dirty flag for each Git folder in main.code-workspace."""
    root_path, kind = find_root(config, root_id, root_kind)
    if root_path is None or kind is None:
        raise ValueError("unknown folder")
    doc = ensure_task_workspace_doc(root_path, root_id)
    folders = list(doc.get("folders") or [])
    results: list[dict[str, Any] | None] = [None] * len(folders)
    if folders:
        workers = min(6, len(folders))
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = {
                pool.submit(_git_status_for_folder, folder): idx
                for idx, folder in enumerate(folders)
            }
            for fut in as_completed(futures):
                idx = futures[fut]
                try:
                    results[idx] = fut.result()
                except Exception as exc:  # noqa: BLE001 — surface per-folder failure
                    folder = folders[idx]
                    results[idx] = {
                        "name": str(folder.get("name") or folder.get("path") or ""),
                        "path": str(folder.get("path") or ""),
                        "resolved": folder.get("resolved"),
                        "ok": bool(folder.get("ok", True)),
                        "exists": bool(folder.get("exists", False)),
                        "isGit": False,
                        "error": str(exc),
                    }
    git_folders = [r for r in results if r is not None and r.get("isGit")]
    return {
        "root": root_id,
        "rootKind": kind,
        "title": task_title_from_id(root_id),
        "folders": git_folders,
    }


_BRANCH_NAME_RE = re.compile(r"^[A-Za-z0-9._/\-]+$")


def _resolve_workspace_git_folder(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    *,
    root_kind: Any = None,
) -> tuple[Path, dict[str, Any], str]:
    """Return (repo_dir, folder_entry, kind) for a workspace folder path."""
    root_path, kind = find_root(config, root_id, root_kind)
    if root_path is None or kind is None:
        raise ValueError("unknown folder")
    doc = ensure_task_workspace_doc(root_path, root_id)
    needle = str(folder_path or "").strip()
    if not needle:
        raise ValueError("path 不能为空")
    match: dict[str, Any] | None = None
    for folder in doc.get("folders") or []:
        if not isinstance(folder, dict):
            continue
        if str(folder.get("path") or "") == needle:
            match = folder
            break
        resolved = str(folder.get("resolved") or "")
        if resolved and resolved == needle:
            match = folder
            break
    if match is None:
        raise ValueError("path 不在该任务的 Workspace folders 中")
    resolved = match.get("resolved")
    if not resolved:
        raise ValueError("folder 路径不可用")
    repo = Path(str(resolved))
    if not repo.is_dir():
        raise ValueError("directory missing")
    code, out, _ = _run_git(repo, "rev-parse", "--is-inside-work-tree")
    if code != 0 or out != "true":
        raise ValueError("不是 Git 仓库")
    return repo, match, kind


def task_git_checkout(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    branch: str,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Checkout a local branch, or create/switch from a remote-tracking ref.

    Remote refs like origin/feat/x become local feat/x via
    ``git checkout -B feat/x --track origin/feat/x``.
    """
    branch_name = str(branch or "").strip()
    if not branch_name or branch_name.startswith("-") or not _BRANCH_NAME_RE.match(branch_name):
        raise ValueError("无效的分支名")
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )

    code_s, porcelain, err_s = _run_git(repo, "status", "--porcelain")
    if code_s != 0:
        raise ValueError(err_s or "git status failed")
    if any(ln.strip() for ln in (porcelain or "").splitlines()):
        raise ValueError("有未提交改动，无法切换分支")

    remote_map = {
        str(b.get("ref") or ""): str(b.get("name") or "")
        for remote in _git_remotes_tree(repo)
        for b in (remote.get("branches") or [])
        if b.get("ref")
    }
    if branch_name in remote_map:
        local_name = remote_map[branch_name] or branch_name.split("/", 1)[-1]
        local_name = _validate_git_branch_name(local_name)
        code_c, _, err_c = _run_git(
            repo,
            "checkout",
            "-B",
            local_name,
            "--track",
            branch_name,
            timeout=8.0,
        )
        if code_c != 0:
            # Fallback without --track when remote config is odd.
            code_c, _, err_c = _run_git(
                repo, "checkout", "-B", local_name, branch_name, timeout=8.0
            )
        if code_c != 0:
            raise ValueError(err_c or f"无法从远端检出 {branch_name}")
    else:
        code_c, _, err_c = _run_git(repo, "checkout", branch_name, timeout=8.0)
        if code_c != 0:
            raise ValueError(err_c or f"无法切换到 {branch_name}")

    status = _git_status_for_folder(folder)
    return {
        "ok": True,
        "root": root_id,
        "rootKind": kind,
        "folder": status,
    }


def task_git_branches(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    *,
    ref: str | None = None,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Local branch list + commit log for branch management UI."""
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    summary = _git_status_for_folder(folder)
    branches = _git_local_branch_rows(repo)
    remotes = _git_remotes_tree(repo)
    log_ref = str(ref or "").strip() or str(summary.get("branch") or "HEAD")
    try:
        commits = _git_commit_log(repo, log_ref)
    except ValueError:
        commits = []
    rebase = _git_rebase_state(repo)
    return {
        "ok": True,
        "root": root_id,
        "rootKind": kind,
        "path": str(folder.get("path") or folder_path),
        "folder": summary,
        "branches": branches,
        "remotes": remotes,
        "ref": log_ref,
        "commits": commits,
        "rebase": rebase,
    }


def task_git_branch_create(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    name: str,
    *,
    base: str | None = None,
    checkout: bool = True,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Create local branch Y from base X; optionally check it out."""
    branch_name = _validate_git_branch_name(name)
    base_ref = _validate_git_ref(base) if str(base or "").strip() else "HEAD"
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    if checkout:
        _git_require_clean(repo)
        code, _, err = _run_git(
            repo, "checkout", "-b", branch_name, base_ref, timeout=8.0
        )
    else:
        code, _, err = _run_git(repo, "branch", branch_name, base_ref, timeout=8.0)
    if code != 0:
        raise ValueError(err or f"无法创建分支 {branch_name}")
    return task_git_branches(config, root_id, folder_path, root_kind=root_kind)


def task_git_branch_delete(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    name: str,
    *,
    delete_remote: bool = False,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Delete a non-current local branch; optionally delete origin/<name>."""
    branch_name = _validate_git_branch_name(name)
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    code_b, current, _ = _run_git(repo, "branch", "--show-current")
    if code_b == 0 and current and current == branch_name:
        raise ValueError("不能删除当前分支")
    remote_map = _git_remote_branch_map(repo)
    has_remote = branch_name in remote_map
    code, _, err = _run_git(repo, "branch", "-D", branch_name, timeout=8.0)
    if code != 0:
        raise ValueError(err or f"无法删除本地分支 {branch_name}")
    remote_deleted = False
    if delete_remote:
        if not has_remote:
            raise ValueError("远端没有同名分支")
        code_r, _, err_r = _run_git(
            repo,
            "push",
            "origin",
            "--delete",
            branch_name,
            timeout=_GIT_NETWORK_TIMEOUT_SEC,
        )
        if code_r != 0:
            raise ValueError(err_r or f"本地已删除，但远端删除失败：{branch_name}")
        remote_deleted = True
    payload = task_git_branches(config, root_id, folder_path, root_kind=root_kind)
    payload["deleted"] = branch_name
    payload["hadRemoteSame"] = has_remote
    payload["remoteDeleted"] = remote_deleted
    return payload


def task_git_branch_rename(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    old_name: str,
    new_name: str,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Rename a local branch with git branch -m."""
    src = _validate_git_branch_name(old_name)
    dst = _validate_git_branch_name(new_name)
    if src == dst:
        raise ValueError("新分支名与原名相同")
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    code, _, err = _run_git(repo, "branch", "-m", src, dst, timeout=8.0)
    if code != 0:
        raise ValueError(err or f"无法重命名分支 {src} → {dst}")
    payload = task_git_branches(config, root_id, folder_path, root_kind=root_kind)
    payload["renamedFrom"] = src
    payload["renamedTo"] = dst
    return payload


def task_git_fetch(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    """git fetch --prune for remotes."""
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    code, out, err = _run_git(
        repo,
        "fetch",
        "--all",
        "--prune",
        timeout=_GIT_NETWORK_TIMEOUT_SEC,
        strip_stdout=False,
    )
    if code != 0:
        raise ValueError(err or out.strip() or "git fetch failed")
    payload = task_git_branches(config, root_id, folder_path, root_kind=root_kind)
    payload["fetched"] = True
    return payload


def task_git_pull(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    """git pull on the current branch."""
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    _git_require_clean(repo)
    code_u, upstream, _ = _run_git(repo, "rev-parse", "--abbrev-ref", "@{upstream}")
    if code_u != 0 or not upstream:
        raise ValueError("当前分支未设置上游，无法 Pull")
    code, out, err = _run_git(
        repo, "pull", "--ff-only", timeout=_GIT_NETWORK_TIMEOUT_SEC, strip_stdout=False
    )
    if code != 0:
        # retry without --ff-only if rejected? Keep ff-only for safety.
        raise ValueError(err or out.strip() or "git pull failed")
    payload = task_git_branches(config, root_id, folder_path, root_kind=root_kind)
    payload["pulled"] = True
    payload["upstream"] = upstream
    return payload


def task_git_push(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    *,
    force: bool = False,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Push current branch to its upstream (optional --force)."""
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    _git_require_clean(repo)
    code_b, branch, _ = _run_git(repo, "branch", "--show-current")
    if code_b != 0 or not branch:
        raise ValueError("分离头指针，无法推送")
    code_u, upstream, _ = _run_git(repo, "rev-parse", "--abbrev-ref", "@{upstream}")
    if code_u != 0 or not upstream:
        raise ValueError("当前分支未设置上游，无法推送")
    args = ["push"]
    if force:
        args.append("--force")
    code, out, err = _run_git(
        repo,
        *args,
        timeout=_GIT_NETWORK_TIMEOUT_SEC,
        strip_stdout=False,
    )
    if code != 0:
        raise ValueError(err or out.strip() or "git push failed")
    payload = task_git_branches(config, root_id, folder_path, root_kind=root_kind)
    payload["pushed"] = True
    payload["force"] = bool(force)
    payload["upstream"] = upstream
    payload["branch"] = branch
    return payload


def task_git_push_force(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Force-push current branch to its upstream (requires upstream)."""
    return task_git_push(
        config, root_id, folder_path, force=True, root_kind=root_kind
    )


def task_git_reset(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    commit: str,
    *,
    mode: str = "soft",
    root_kind: Any = None,
) -> dict[str, Any]:
    """Reset current branch to a commit (soft/mixed/hard)."""
    target = _validate_git_ref(commit)
    mode_norm = str(mode or "soft").strip().lower()
    if mode_norm not in {"soft", "mixed", "hard"}:
        raise ValueError("reset 模式无效")
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    if mode_norm != "hard":
        # soft/mixed ok with dirty? soft with dirty can be confusing; require clean for all
        pass
    _git_require_clean(repo)
    code_v, _, err_v = _run_git(repo, "rev-parse", "--verify", f"{target}^{{commit}}")
    if code_v != 0:
        raise ValueError(err_v or "提交不存在")
    flag = {"soft": "--soft", "mixed": "--mixed", "hard": "--hard"}[mode_norm]
    code, _, err = _run_git(repo, "reset", flag, target, timeout=8.0)
    if code != 0:
        raise ValueError(err or "git reset failed")
    payload = task_git_branches(config, root_id, folder_path, root_kind=root_kind)
    payload["reset"] = {"mode": mode_norm, "commit": target}
    return payload


def task_git_rebase(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    *,
    onto: str | None = None,
    action: str = "start",
    root_kind: Any = None,
) -> dict[str, Any]:
    """Start / continue / abort a rebase onto a branch."""
    act = str(action or "start").strip().lower()
    if act not in {"start", "continue", "abort"}:
        raise ValueError("rebase action 无效")
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    if act == "start":
        onto_ref = _validate_git_ref(onto) if str(onto or "").strip() else ""
        if not onto_ref:
            raise ValueError("请指定 rebase 目标分支")
        _git_require_clean(repo)
        code, out, err = _run_git(
            repo, "rebase", onto_ref, timeout=30.0, strip_stdout=False
        )
    elif act == "continue":
        code, out, err = _run_git(
            repo,
            "-c",
            "core.editor=true",
            "rebase",
            "--continue",
            timeout=30.0,
            strip_stdout=False,
        )
    else:
        code, out, err = _run_git(
            repo, "rebase", "--abort", timeout=15.0, strip_stdout=False
        )
    rebase = _git_rebase_state(repo)
    if code != 0:
        payload = task_git_branches(config, root_id, folder_path, root_kind=root_kind)
        payload["ok"] = False
        payload["rebase"] = rebase
        payload["error"] = err or out.strip() or "git rebase failed"
        if rebase.get("inProgress"):
            payload["conflict"] = True
            return payload
        raise ValueError(payload["error"])
    payload = task_git_branches(config, root_id, folder_path, root_kind=root_kind)
    payload["rebaseAction"] = act
    return payload


def _unquote_porcelain_path(raw: str) -> str:
    text = raw.strip()
    if len(text) >= 2 and text[0] == '"' and text[-1] == '"':
        try:
            return bytes(text[1:-1], "utf-8").decode("unicode_escape")
        except Exception:  # noqa: BLE001 — fall back to raw quoted text
            return text[1:-1]
    return text


def _change_status_from_xy(xy: str) -> str:
    code = (xy or "  ")[:2]
    if code == "??":
        return "untracked"
    if code == "!!":
        return "ignored"
    if "U" in code or code in {"DD", "AA", "AU", "UA", "DU", "UD"}:
        return "unmerged"
    if "R" in code:
        return "renamed"
    if "C" in code:
        return "copied"
    x, y = code[0], code[1]
    if x == "A" or y == "A":
        return "added"
    if x == "D" and y in {" ", "D"}:
        return "deleted"
    if y == "D" and x in {" ", "D"}:
        return "deleted"
    if x == "D" or y == "D":
        return "modified"
    return "modified"


def _parse_porcelain_line(line: str) -> dict[str, Any] | None:
    raw = line.rstrip("\n")
    if not raw or len(raw) < 3:
        return None
    xy = raw[:2]
    payload = raw[3:] if raw[2:3] == " " else raw[2:].lstrip()
    if not payload:
        return None
    old_path: str | None = None
    path = payload
    if " -> " in payload and ("R" in xy or "C" in xy):
        left, right = payload.split(" -> ", 1)
        old_path = _unquote_porcelain_path(left)
        path = _unquote_porcelain_path(right)
    else:
        path = _unquote_porcelain_path(payload)
    if not path:
        return None
    status = _change_status_from_xy(xy)
    if status == "ignored":
        return None
    entry: dict[str, Any] = {
        "path": path,
        "xy": xy,
        "status": status,
        "isDir": path.endswith("/"),
    }
    if old_path:
        entry["oldPath"] = old_path
    return entry


def _safe_repo_relpath(repo: Path, rel: str) -> str:
    text = str(rel or "").replace("\\", "/").strip()
    if not text or text.startswith("/") or text.startswith("../") or "/../" in f"/{text}/":
        raise ValueError("invalid path")
    if text in {".", "./"}:
        raise ValueError("invalid path")
    repo_res = repo.resolve()
    full = (repo / text).resolve()
    try:
        full.relative_to(repo_res)
    except ValueError as exc:
        raise ValueError("path outside repo") from exc
    return text.rstrip("/") if not text.endswith("/") else text


def task_git_changes(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    """List changed files for one workspace Git folder (porcelain)."""
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    code_s, porcelain, err_s = _run_git(
        repo, "status", "--porcelain", "-u", strip_stdout=False
    )
    if code_s != 0:
        raise ValueError(err_s or "git status failed")
    files: list[dict[str, Any]] = []
    for ln in (porcelain or "").splitlines():
        if not ln.strip():
            continue
        parsed = _parse_porcelain_line(ln)
        if parsed:
            files.append(parsed)
    latest_mtime: float | None = None
    for entry in files:
        for key in ("path", "oldPath"):
            rel = str(entry.get(key) or "").strip()
            if not rel:
                continue
            try:
                candidate = (repo / rel).resolve()
                candidate.relative_to(repo.resolve())
            except (OSError, ValueError):
                continue
            try:
                mt = candidate.stat().st_mtime
            except OSError:
                continue
            if latest_mtime is None or mt > latest_mtime:
                latest_mtime = mt
    summary = _git_status_for_folder(folder)
    latest_iso = None
    if latest_mtime is not None:
        latest_iso = datetime.fromtimestamp(latest_mtime, tz=timezone.utc).isoformat()
    return {
        "root": root_id,
        "rootKind": kind,
        "path": str(folder.get("path") or folder_path),
        "name": str(folder.get("name") or folder.get("path") or ""),
        "resolved": str(repo),
        "branch": summary.get("branch"),
        "detached": bool(summary.get("detached")),
        "dirtyCount": len(files),
        "latestMtime": latest_iso,
        "files": files,
    }


def task_git_diff(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    file_path: str,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Unified diff for one changed file relative to HEAD (or untracked as added)."""
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    rel = _safe_repo_relpath(repo, file_path)
    if rel.endswith("/"):
        return {
            "root": root_id,
            "rootKind": kind,
            "path": str(folder.get("path") or folder_path),
            "file": rel,
            "status": "directory",
            "binary": False,
            "truncated": False,
            "diff": "",
            "error": "directory",
        }

    code_s, porcelain, err_s = _run_git(
        repo, "status", "--porcelain", "-u", "--", rel, strip_stdout=False
    )
    if code_s != 0:
        raise ValueError(err_s or "git status failed")
    entry: dict[str, Any] | None = None
    for ln in (porcelain or "").splitlines():
        parsed = _parse_porcelain_line(ln)
        if not parsed:
            continue
        if parsed.get("path") == rel or parsed.get("oldPath") == rel:
            entry = parsed
            break
    # Also accept path that appears dirty via rename target mismatch
    if entry is None:
        # Fallback: allow diff if file exists or existed in HEAD
        code_h, _, _ = _run_git(repo, "cat-file", "-e", f"HEAD:{rel}")
        exists = (repo / rel).is_file()
        if code_h != 0 and not exists:
            raise ValueError("file is not changed in this repo")

    status = str((entry or {}).get("status") or "modified")
    old_path = (entry or {}).get("oldPath")
    binary = False
    truncated = False
    diff_text = ""

    if status == "untracked":
        code_d, out_d, err_d = _run_git(
            repo,
            "diff",
            "--no-index",
            "--",
            "/dev/null",
            rel,
            timeout=_GIT_DIFF_TIMEOUT_SEC,
            strip_stdout=False,
        )
        # --no-index exits 1 when files differ
        if code_d not in {0, 1} and not out_d:
            raise ValueError(err_d or "git diff failed")
        diff_text = out_d or ""
    else:
        args = ["diff", "HEAD", "--"]
        if old_path and status == "renamed":
            try:
                safe_old = _safe_repo_relpath(repo, str(old_path))
                args.extend([safe_old, rel])
            except ValueError:
                args.append(rel)
        else:
            args.append(rel)
        code_d, out_d, err_d = _run_git(
            repo,
            *args,
            timeout=_GIT_DIFF_TIMEOUT_SEC,
            strip_stdout=False,
        )
        if code_d != 0 and not out_d:
            raise ValueError(err_d or "git diff failed")
        diff_text = out_d or ""

    # Match git's binary marker line only — do not use `"Binary files " in text`
    # (source files like this module contain that substring and would false-positive).
    if "\0" in diff_text or _GIT_BINARY_DIFF_RE.search(diff_text):
        binary = True
        if not _GIT_BINARY_DIFF_RE.search(diff_text):
            diff_text = "Binary files differ\n"

    if len(diff_text) > _GIT_DIFF_MAX_CHARS:
        diff_text = diff_text[:_GIT_DIFF_MAX_CHARS] + "\n\n… [truncated]\n"
        truncated = True

    return {
        "root": root_id,
        "rootKind": kind,
        "path": str(folder.get("path") or folder_path),
        "file": rel,
        "oldPath": old_path,
        "status": status,
        "xy": (entry or {}).get("xy"),
        "binary": binary,
        "truncated": truncated,
        "diff": diff_text,
    }


def _git_change_entry(repo: Path, rel: str) -> dict[str, Any] | None:
    code_s, porcelain, err_s = _run_git(
        repo, "status", "--porcelain", "-u", "--", rel, strip_stdout=False
    )
    if code_s != 0:
        raise ValueError(err_s or "git status failed")
    for ln in (porcelain or "").splitlines():
        parsed = _parse_porcelain_line(ln)
        if not parsed:
            continue
        if parsed.get("path") == rel or parsed.get("oldPath") == rel:
            return parsed
    return None


def _build_hunk_patch(rel: str, hunk_text: str, status: str) -> str:
    hunk = str(hunk_text or "").strip("\n")
    if not hunk or not hunk.lstrip().startswith("@@"):
        raise ValueError("invalid hunk")
    hunk = hunk + "\n"
    if status in {"untracked", "added"}:
        return (
            f"diff --git a/{rel} b/{rel}\n"
            f"new file mode 100644\n"
            f"--- /dev/null\n"
            f"+++ b/{rel}\n"
            f"{hunk}"
        )
    if status == "deleted":
        return (
            f"diff --git a/{rel} b/{rel}\n"
            f"deleted file mode 100644\n"
            f"--- a/{rel}\n"
            f"+++ /dev/null\n"
            f"{hunk}"
        )
    return (
        f"diff --git a/{rel} b/{rel}\n"
        f"--- a/{rel}\n"
        f"+++ b/{rel}\n"
        f"{hunk}"
    )


def task_git_discard_hunk(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    file_path: str,
    hunk_text: str,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Reverse-apply one unified diff hunk onto the working tree."""
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    rel = _safe_repo_relpath(repo, file_path)
    if rel.endswith("/"):
        raise ValueError("不能丢弃目录块")
    entry = _git_change_entry(repo, rel)
    if entry is None:
        raise ValueError("file is not changed in this repo")
    status = str(entry.get("status") or "modified")
    if status == "unmerged":
        raise ValueError("冲突文件请先解决，再丢弃改动")
    if status == "ignored":
        raise ValueError("ignored file")

    patch = _build_hunk_patch(rel, hunk_text, status)
    code, _, err = _run_git(
        repo,
        "apply",
        "-R",
        "--recount",
        "--whitespace=nowarn",
        "-",
        timeout=_GIT_DIFF_TIMEOUT_SEC,
        strip_stdout=False,
        input_text=patch,
    )
    if code != 0:
        raise ValueError(err or "丢弃失败（上下文可能已变化，请刷新后重试）")

    # Untracked file may become empty after reversing all adds — remove if empty leftover.
    if status == "untracked":
        target = repo / rel
        if target.is_file() and target.stat().st_size == 0:
            try:
                target.unlink()
            except OSError:
                pass

    return {
        "ok": True,
        "root": root_id,
        "rootKind": kind,
        "path": str(folder.get("path") or folder_path),
        "file": rel,
        "changes": task_git_changes(
            config, root_id, folder_path, root_kind=root_kind
        ),
    }


def task_git_discard_file(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    file_path: str,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Discard all uncommitted changes for one path (tracked restore or untracked delete)."""
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    rel = _safe_repo_relpath(repo, file_path)
    entry = _git_change_entry(repo, rel)
    if entry is None and rel.endswith("/"):
        entry = _git_change_entry(repo, rel.rstrip("/") + "/")
    if entry is None:
        raise ValueError("file is not changed in this repo")
    status = str(entry.get("status") or "modified")
    if status == "unmerged":
        raise ValueError("冲突文件请先解决，再丢弃改动")
    if status == "ignored":
        raise ValueError("ignored file")

    target = str(entry.get("path") or rel)
    old_path = entry.get("oldPath")
    err = ""

    if status == "untracked":
        clean_args = ["clean", "-fd" if entry.get("isDir") or target.endswith("/") else "-f"]
        code, _, err = _run_git(
            repo, *clean_args, "--", target.rstrip("/"), timeout=8.0
        )
        if code != 0:
            raise ValueError(err or "丢弃未跟踪文件失败")
    elif status == "added":
        code, _, err = _run_git(repo, "rm", "-f", "--", target, timeout=8.0)
        if code != 0:
            code2, _, err2 = _run_git(repo, "clean", "-f", "--", target, timeout=8.0)
            if code2 != 0:
                raise ValueError(err or err2 or "丢弃新增文件失败")
    elif status == "renamed":
        if old_path:
            safe_old = _safe_repo_relpath(repo, str(old_path))
            code_o, _, err_o = _run_git(
                repo,
                "restore",
                "--source=HEAD",
                "--staged",
                "--worktree",
                "--",
                safe_old,
                timeout=8.0,
            )
            if code_o != 0:
                code_o, _, err_o = _run_git(
                    repo, "checkout", "HEAD", "--", safe_old, timeout=8.0
                )
            if code_o != 0:
                raise ValueError(err_o or "恢复重命名源文件失败")
        _run_git(repo, "rm", "-f", "--", target, timeout=8.0)
        _run_git(repo, "clean", "-f", "--", target, timeout=8.0)
    else:
        code, _, err = _run_git(
            repo,
            "restore",
            "--source=HEAD",
            "--staged",
            "--worktree",
            "--",
            target,
            timeout=8.0,
        )
        if code != 0:
            code, _, err = _run_git(
                repo, "checkout", "HEAD", "--", target, timeout=8.0
            )
        if code != 0:
            raise ValueError(err or "丢弃文件改动失败")

    return {
        "ok": True,
        "root": root_id,
        "rootKind": kind,
        "path": str(folder.get("path") or folder_path),
        "file": target,
        "changes": task_git_changes(
            config, root_id, folder_path, root_kind=root_kind
        ),
    }


def task_git_commit(
    config: dict[str, Any],
    root_id: str,
    folder_path: str,
    files_raw: Any,
    message_raw: Any,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    """Stage selected paths and create a commit for those paths only."""
    repo, folder, kind = _resolve_workspace_git_folder(
        config, root_id, folder_path, root_kind=root_kind
    )
    message = str(message_raw or "").strip()
    if not message:
        raise ValueError("提交说明不能为空")
    if "\0" in message or len(message) > 4000:
        raise ValueError("提交说明无效")
    if not isinstance(files_raw, list) or not files_raw:
        raise ValueError("请选择要提交的文件")

    rels: list[str] = []
    seen: set[str] = set()
    for item in files_raw:
        rel = _safe_repo_relpath(repo, str(item or ""))
        if rel.endswith("/"):
            raise ValueError(f"不能提交目录：{rel}")
        if rel in seen:
            continue
        entry = _git_change_entry(repo, rel)
        if entry is None:
            raise ValueError(f"不是改动文件：{rel}")
        if entry.get("status") == "unmerged":
            raise ValueError(f"冲突未解决：{rel}")
        seen.add(rel)
        rels.append(rel)

    code_a, _, err_a = _run_git(repo, "add", "--", *rels, timeout=8.0)
    if code_a != 0:
        raise ValueError(err_a or "git add failed")

    code_c, out_c, err_c = _run_git(
        repo,
        "commit",
        "-m",
        message,
        "--",
        *rels,
        timeout=20.0,
        strip_stdout=False,
    )
    if code_c != 0:
        raise ValueError(err_c or out_c.strip() or "git commit failed")

    summary = _git_status_for_folder(folder)
    return {
        "ok": True,
        "root": root_id,
        "rootKind": kind,
        "path": str(folder.get("path") or folder_path),
        "committed": rels,
        "message": message,
        "folder": summary,
        "changes": task_git_changes(
            config, root_id, folder_path, root_kind=root_kind
        ),
    }


def update_task_workspace(
    config: dict[str, Any],
    root_id: str,
    folders_raw: Any,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    root_path, kind = find_root(config, root_id, root_kind)
    if root_path is None or kind is None:
        raise ValueError("unknown folder")
    if not isinstance(folders_raw, list):
        raise ValueError("folders 必须是数组")

    current = ensure_task_workspace_doc(root_path, root_id)
    next_folders: list[dict[str, str]] = []
    seen: set[str] = set()
    has_dot = False

    for item in folders_raw:
        entry = _normalize_workspace_folder_entry(item, dest=root_path)
        if entry is None:
            raise ValueError("folders 项无效")
        if not entry["ok"]:
            raise ValueError(entry.get("error") or f"无效路径：{entry['path']}")
        key = str(entry.get("resolved") or entry["path"])
        if key in seen:
            continue
        seen.add(key)
        if entry["locked"]:
            has_dot = True
            next_folders.insert(
                0,
                {
                    "name": str(entry["name"] or task_title_from_id(root_id)),
                    "path": ".",
                },
            )
            continue
        # External folders should exist when saving.
        status = validate_dir_path(entry.get("resolved") or entry["path"], require_exists=True)
        if not status["ok"]:
            raise ValueError(status.get("error") or f"目录不存在：{entry['path']}")
        next_folders.append(
            {
                "name": str(entry["name"]),
                "path": _workspace_folder_path(root_path, Path(str(status["resolved"]))),
            }
        )

    if not has_dot:
        next_folders.insert(
            0,
            {"name": task_title_from_id(root_id), "path": "."},
        )

    # Keep first "." unique at front.
    deduped: list[dict[str, str]] = []
    seen_paths: set[str] = set()
    for folder in next_folders:
        path = folder["path"]
        if path in seen_paths:
            continue
        seen_paths.add(path)
        deduped.append(folder)
    if deduped and deduped[0]["path"] != ".":
        rest = [f for f in deduped if f["path"] != "."]
        head = next((f for f in deduped if f["path"] == "."), None)
        if head is None:
            head = {"name": task_title_from_id(root_id), "path": "."}
        deduped = [head, *rest]

    payload = {
        "folders": deduped,
        "settings": current.get("settings") or {},
    }
    out_path = task_workspace_path(root_path)
    out_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return public_task_workspace(config, root_id, kind)


def resolve_editor_bin(config: dict[str, Any] | None = None) -> str | None:
    """Find Grok Build / Cursor CLI for launching classic editor windows."""
    candidates: list[str] = []
    configured = None
    if config:
        configured = (
            config.get("editor_bin")
            or config.get("grokBuildBin")
            or config.get("cursor_bin")
            or config.get("cursorBin")
        )
    if configured:
        candidates.append(str(configured))

    for name in ("grok-build", "cursor"):
        which = shutil.which(name)
        if which:
            candidates.append(which)

    home = Path.home()
    candidates.extend(
        [
            "/Applications/Grok Build.app/Contents/Resources/app/bin/grok-build",
            "/Applications/Grok Build.app/Contents/Resources/app/bin/cursor",
            str(home / "Applications/Grok Build.app/Contents/Resources/app/bin/grok-build"),
            str(home / "Applications/Grok Build.app/Contents/Resources/app/bin/cursor"),
            "/Applications/Cursor.app/Contents/Resources/app/bin/cursor",
            str(home / "Applications/Cursor.app/Contents/Resources/app/bin/cursor"),
            "/usr/local/bin/grok-build",
            "/usr/local/bin/cursor",
            str(home / ".local/bin/grok-build"),
            str(home / ".local/bin/cursor"),
        ]
    )

    seen: set[str] = set()
    for raw in candidates:
        text = normalize_dir_raw(raw)
        if not text or text in seen:
            continue
        seen.add(text)
        try:
            path = Path(text).expanduser()
            if not path.is_absolute():
                found = shutil.which(text)
                path = Path(found) if found else path
            path = path.resolve()
        except (OSError, RuntimeError):
            continue
        if path.is_file() and os.access(path, os.X_OK):
            return str(path)
    return None


resolve_cursor_bin = resolve_editor_bin


def open_task_in_cursor(
    config: dict[str, Any],
    root_id: str,
    *,
    root_kind: Any = None,
) -> dict[str, Any]:
    root_path, kind = find_root(config, root_id, root_kind)
    if root_path is None or kind is None:
        raise ValueError("unknown folder")

    ws = task_workspace_path(root_path)
    target = ws if ws.is_file() else root_path
    target_s = str(target.resolve())

    editor_bin = resolve_editor_bin(config)
    if not editor_bin:
        raise ValueError(
            "未找到 Grok Build CLI。"
            "请在 Grok Build 中执行 “Shell Command: Install 'grok-build' command in PATH”，"
            "或在 hub.config.json 设置 grokBuildBin 为可执行文件路径"
            "（例如 /Applications/Grok Build.app/Contents/Resources/app/bin/grok-build）"
        )

    subprocess.Popen(  # noqa: S603
        [editor_bin, "--classic", target_s],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    bin_name = Path(editor_bin).name
    return {
        "ok": True,
        "opened": target_s,
        "method": f"{bin_name} --classic",
        "editorBin": editor_bin,
        "cursorBin": editor_bin,  # compat
        "root": root_id,
        "rootKind": kind,
    }


def _cleanup_task_dir(dest: Path) -> None:
    try:
        if not dest.exists():
            return
        # Symlinks are removed as links (targets untouched); nested dirs ok.
        shutil.rmtree(dest, ignore_errors=True)
    except OSError:
        pass


TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates"


def templates_dir(config: dict[str, Any] | None = None) -> Path:
    if config and isinstance(config.get("templates_dir"), Path):
        return config["templates_dir"]
    return TEMPLATES_DIR


def _normalize_str_list(raw: Any) -> list[str]:
    if not isinstance(raw, list):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for item in raw:
        text = str(item or "").strip()
        if not text or text in seen:
            continue
        seen.add(text)
        out.append(text)
    return out


def parse_template_file(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(data, dict):
        return None
    tid = str(data.get("id") or path.stem).strip()
    if not tid:
        return None
    label = str(data.get("label") or tid).strip()
    description = str(data.get("description") or "").strip()
    artifact = str(data.get("artifact") or "").strip()
    presets_raw = data.get("presets") if isinstance(data.get("presets"), dict) else {}
    knowledge_raw = (
        presets_raw.get("knowledge") if isinstance(presets_raw.get("knowledge"), dict) else {}
    )
    knowledge = {
        "root": normalize_dir_raw(knowledge_raw.get("root")) or "~/knowledge",
        "includes": _normalize_str_list(knowledge_raw.get("includes")),
    }
    presets = {
        "knowledge": knowledge,
        "toolbox": _normalize_str_list(presets_raw.get("toolbox")),
        "repository": _normalize_str_list(presets_raw.get("repository")),
    }
    return {
        "id": tid,
        "label": label,
        "description": description,
        "artifact": artifact,
        "presets": presets,
        "path": str(path),
    }


def list_templates(config: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    root = templates_dir(config)
    if not root.is_dir():
        return []
    items: list[dict[str, Any]] = []
    seen: set[str] = set()
    try:
        files = sorted(root.glob("*.json"), key=lambda p: p.name.lower())
    except OSError:
        return []
    for path in files:
        parsed = parse_template_file(path)
        if not parsed or parsed["id"] in seen:
            continue
        seen.add(parsed["id"])
        items.append(parsed)
    return items


def public_template_summary(template: dict[str, Any]) -> dict[str, Any]:
    presets = template.get("presets") or {}
    knowledge = presets.get("knowledge") or {}
    return {
        "id": template["id"],
        "label": template["label"],
        "description": template.get("description") or "",
        "artifact": template.get("artifact") or "",
        "presets": {
            "knowledge": {
                "root": knowledge.get("root") or "~/knowledge",
                "includes": list(knowledge.get("includes") or []),
            },
            "toolbox": list(presets.get("toolbox") or []),
            "repository": list(presets.get("repository") or []),
        },
    }


def load_template(
    template_id: Any,
    config: dict[str, Any] | None = None,
) -> dict[str, Any]:
    tid = str(template_id or "").strip()
    if not tid:
        raise ValueError("请选择模板")
    for item in list_templates(config):
        if item["id"] == tid:
            return item
    raise ValueError(f"模板不存在：{tid}")


def apply_knowledge_links(
    dest: Path,
    knowledge: dict[str, Any],
) -> tuple[list[dict[str, Any]], list[str]]:
    """Create dest/<include> → root/<include> (flat; no knowledge/ wrapper)."""
    root_raw = normalize_dir_raw(knowledge.get("root")) or "~/knowledge"
    includes = _normalize_str_list(knowledge.get("includes"))
    links: list[dict[str, Any]] = []
    warnings: list[str] = []
    if not includes:
        return links, warnings

    try:
        root = expand_path(root_raw)
    except (OSError, RuntimeError) as exc:
        warnings.append(f"knowledge.root 无效（{root_raw}）：{exc}")
        return links, warnings

    for name in includes:
        if "/" in name or "\\" in name or name in {".", ".."} or name.startswith("."):
            warnings.append(f"跳过非法 knowledge include：{name}")
            continue
        target = (root / name).resolve()
        if not target.exists():
            warnings.append(f"knowledge 不存在，已跳过：{root_raw.rstrip('/')}/{name}")
            continue
        if not target.is_dir():
            warnings.append(f"knowledge 不是目录，已跳过：{name}")
            continue
        link_path = dest / name
        if link_path.exists() or link_path.is_symlink():
            warnings.append(f"knowledge 目标已存在，已跳过：{name}")
            continue
        try:
            os.symlink(target, link_path, target_is_directory=True)
        except OSError as exc:
            raise ValueError(f"创建 knowledge 软链失败（{name}）：{exc}") from exc
        links.append(
            {
                "name": name,
                "link": str(link_path),
                "target": str(target),
            }
        )
    return links, warnings


def resolve_workspace_folder_paths(
    raw_paths: list[str],
    *,
    require_exists: bool = False,
    label: str = "路径",
) -> tuple[list[str], list[str]]:
    """Validate path list for workspace folders. Returns (resolved, warnings)."""
    resolved: list[str] = []
    warnings: list[str] = []
    seen: set[str] = set()
    for raw in raw_paths:
        status = validate_dir_path(raw, require_exists=require_exists)
        if not status["ok"]:
            warnings.append(status.get("error") or f"{label}无效：{raw}")
            continue
        if require_exists and not status.get("exists"):
            warnings.append(f"{label} 不存在，已跳过：{raw}")
            continue
        if not status.get("exists"):
            warnings.append(f"{label} 尚不存在，已跳过：{raw}")
            continue
        path = str(status["resolved"])
        if path in seen:
            continue
        seen.add(path)
        resolved.append(path)
    return resolved, warnings


def next_task_info(config: dict[str, Any]) -> dict[str, Any]:
    workspace: Path = config["workspace"]
    root_re: re.Pattern[str] = config["root_re"]
    max_n = 0
    if workspace.is_dir():
        try:
            children = list(workspace.iterdir())
        except PermissionError:
            children = []
        for child in children:
            if not child.is_dir() or child.name.startswith("."):
                continue
            if not root_re.match(child.name):
                continue
            match = _TASK_PREFIX_RE.match(child.name)
            if match:
                max_n = max(max_n, int(match.group(1)))

    next_n = max_n + 1
    if next_n > 99:
        raise ValueError("任务编号已达 99，请先归档或调整编号规则")
    prefix = f"{next_n:02d}"
    return {
        "nextNumber": next_n,
        "nextPrefix": prefix,
        "preview": f"{prefix}-",
    }


def sanitize_task_title(raw: Any) -> str:
    title = str(raw or "").strip()
    if not title:
        raise ValueError("任务名不能为空")
    if title in {".", ".."} or title.startswith("."):
        raise ValueError("任务名不能以 . 开头")
    if any(ch in title for ch in ("/", "\\", "\0")):
        raise ValueError("任务名不能包含路径分隔符")
    if len(title) > 120:
        raise ValueError("任务名过长（最多 120 字）")
    return title


def create_task(
    config: dict[str, Any],
    title: Any,
    *,
    template: Any = None,
    index_path: Path | None = None,
) -> dict[str, Any]:
    workspace: Path = config["workspace"]
    if not workspace.is_dir():
        raise ValueError(f"Workspace 不存在：{workspace}")

    tmpl = load_template(template, config)
    presets = tmpl.get("presets") or {}
    clean_title = sanitize_task_title(title)
    info = next_task_info(config)
    task_id = f"{info['nextPrefix']}-{clean_title}"
    if not config["root_re"].match(task_id):
        raise ValueError("生成的任务名不符合 taskPattern")

    dest = (workspace / task_id).resolve()
    try:
        dest.relative_to(workspace.resolve())
    except ValueError as exc:
        raise ValueError("非法任务路径") from exc
    if dest.exists():
        raise ValueError(f"任务已存在：{task_id}")

    toolbox_paths, toolbox_warnings = resolve_workspace_folder_paths(
        list(presets.get("toolbox") or []),
        label="toolbox",
    )
    repo_paths, repo_warnings = resolve_workspace_folder_paths(
        list(presets.get("repository") or []),
        label="repository",
    )
    warnings = [*toolbox_warnings, *repo_warnings]

    dest.mkdir(parents=False, exist_ok=False)
    knowledge_links: list[dict[str, Any]] = []
    try:
        knowledge_links, knowledge_warnings = apply_knowledge_links(
            dest,
            presets.get("knowledge") or {},
        )
        warnings.extend(knowledge_warnings)

        workspace_doc = build_task_code_workspace(
            clean_title,
            dest,
            repo_paths,
            extra_folders=toolbox_paths,
        )
        (dest / TASK_WORKSPACE_NAME).write_text(
            json.dumps(workspace_doc, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        write_task_meta(
            dest,
            {"status": "active", "template": tmpl["id"]},
            merge=False,
        )
    except (OSError, ValueError):
        _cleanup_task_dir(dest)
        raise

    if index_path is not None:
        write_tasks_index(config, index_path)

    return {
        "id": task_id,
        "name": task_id,
        "prefix": info["nextPrefix"],
        "title": clean_title,
        "path": str(dest),
        "status": "active",
        "rootKind": "workspace",
        "workspaceFile": str(dest / TASK_WORKSPACE_NAME),
        "template": tmpl["id"],
        "templateLabel": tmpl.get("label") or tmpl["id"],
        "knowledgeLinks": knowledge_links,
        "toolbox": list(toolbox_paths),
        "repos": list(repo_paths),
        "warnings": warnings,
    }


def list_fs_dirs(raw_path: Any, config: dict[str, Any] | None = None) -> dict[str, Any]:
    text = normalize_dir_raw(raw_path)
    target = expand_path(text) if text else Path.home().resolve()
    if not target.exists():
        raise ValueError("路径不存在")
    if not target.is_dir():
        raise ValueError("不是目录")

    entries: list[dict[str, Any]] = []
    try:
        children = sorted(target.iterdir(), key=lambda p: p.name.lower())
    except PermissionError as exc:
        raise ValueError("无权限读取该目录") from exc

    for child in children:
        if child.name.startswith("."):
            continue
        try:
            if not child.is_dir():
                continue
        except OSError:
            continue
        entries.append(
            {
                "type": "dir",
                "name": child.name,
                "path": str(child.resolve()),
            }
        )

    parent = target.parent.resolve()
    parent_out = None if parent == target else str(parent)
    shortcuts = [
        {"label": "Home", "path": str(Path.home().resolve())},
    ]
    if config is not None:
        for key, label in (
            ("workspace", "Workspace"),
            ("knowledge", "领域知识"),
            ("tools", "工具"),
        ):
            path = config.get(key)
            if isinstance(path, Path) and path.is_dir():
                shortcuts.append({"label": label, "path": str(path.resolve())})
        for path in config.get("repo_roots") or []:
            if isinstance(path, Path) and path.is_dir():
                shortcuts.append({"label": path.name or str(path), "path": str(path.resolve())})

    return {
        "path": str(target.resolve()),
        "parent": parent_out,
        "entries": entries,
        "shortcuts": shortcuts,
    }


def update_task_status(
    config: dict[str, Any],
    root_id: str,
    status_raw: Any,
    *,
    root_kind: Any = None,
    index_path: Path | None = None,
) -> dict[str, Any]:
    root_path, kind = find_root(config, root_id, root_kind)
    if root_path is None or kind is None:
        raise ValueError("unknown folder")
    text = str(status_raw or "").strip().lower()
    if text in {"deleted", "删除", "已删除"}:
        status = "deleted"
    elif text in {"done", "completed", "已完成"}:
        status = "done"
    elif text in {"active", "进行中"}:
        status = "active"
    else:
        raise ValueError("status 必须是 active、done 或 deleted")
    meta = write_task_meta(root_path, {"status": status})
    if index_path is not None:
        write_tasks_index(config, index_path)
    out: dict[str, Any] = {
        "id": root_id,
        "name": root_id,
        "title": task_title_from_id(root_id),
        "status": meta["status"],
        "rootKind": "workspace",
        "path": str(root_path),
    }
    if meta.get("template"):
        out["template"] = meta["template"]
    return out


def build_tasks_index(config: dict[str, Any]) -> dict[str, Any]:
    entries = list_workspace_roots(config)
    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "workspace": str(config["workspace"]),
        "rootPattern": config["root_pattern"],
        "entries": entries,
        "tasks": entries_to_tasks(entries),
    }


def write_tasks_index(config: dict[str, Any], out_path: Path) -> dict[str, Any]:
    payload = build_tasks_index(config)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return payload


def read_tasks_index(path: Path) -> dict[str, Any] | None:
    if not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(data, dict):
        return None
    return data


def main_build() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Rebuild Feature Hub task index")
    parser.add_argument(
        "--config",
        default=str(repo_root / "hub.config.json"),
        help="path to hub.config.json",
    )
    parser.add_argument(
        "--out",
        default=str(repo_root / "web" / "data" / "tasks.json"),
        help="output path for tasks.json",
    )
    args = parser.parse_args()

    config_path = Path(args.config).expanduser().resolve()
    if not config_path.is_file():
        raise SystemExit(f"config not found: {config_path}")

    out_path = Path(args.out).expanduser().resolve()
    config = load_config(config_path)
    payload = write_tasks_index(config, out_path)
    print(f"Wrote {out_path}", flush=True)
    print(f"  workspace: {payload['workspace']}", flush=True)
    print(f"  tasks:     {len(payload['tasks'])}", flush=True)


if __name__ == "__main__":
    main_build()
