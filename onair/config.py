"""Shared local config and worktree-aware data directory helpers.

Standard library only (kept Python 3.9-parseable because house.service imports house.wiim).
"""
import json
import os
import tempfile
import threading
from pathlib import Path
from typing import Callable, Optional

CONFIG_LOCK = threading.Lock()


def data_dir(code_dir) -> Path:
    """The folder that holds config.json and runtime state.

    Normally that is the project folder itself. When the code runs from a git worktree it is
    the main checkout instead, so every worktree shares one list of streamers and a preset
    backup is not thrown away with the worktree that made it. Anything unexpected (not a
    worktree, a submodule, a bare repository) falls back to code_dir.
    """
    code_dir = Path(code_dir)
    pointer = code_dir / ".git"          # a folder in the main checkout, a one-line file in a worktree
    try:
        if not pointer.is_file():
            return code_dir
        text = pointer.read_text().strip()
        if not text.startswith("gitdir:"):
            return code_dir
        gitdir = code_dir / text[len("gitdir:"):].strip()      # an absolute path replaces code_dir
        common = (gitdir / (gitdir / "commondir").read_text().strip()).resolve()
    except OSError:
        return code_dir
    if common.name != ".git" or not common.parent.is_dir():
        return code_dir
    return common.parent


def _read_config_unlocked(path: Path) -> dict:
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def read_config(config_path) -> dict:
    path = Path(config_path)
    with CONFIG_LOCK:
        return _read_config_unlocked(path)


def update_config(config_path, updater: Callable[[dict], Optional[dict]]) -> dict:
    """Atomically read-modify-write config.json under CONFIG_LOCK with 0600 permissions."""
    path = Path(config_path)
    with CONFIG_LOCK:
        cfg = _read_config_unlocked(path)
        updated = updater(cfg)
        if isinstance(updated, dict):
            cfg = updated
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(dir=str(path.parent), prefix=".config-", suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                os.fchmod(handle.fileno(), 0o600)
                handle.write(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n")
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_name, str(path))
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise
        return cfg
