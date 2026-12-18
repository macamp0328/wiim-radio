#!/usr/bin/env python3
"""Keep the On Air dashboard running on this Mac, and restart it whenever the code changes.

    python3 service.py install      run the dashboard in the background from now on, and at login
    python3 service.py restart      load the code now in the main folder (this is "deploying")
    python3 service.py status       is it running, since when, and is it on the latest commit
    python3 service.py uninstall    stop it and remove the login item and the git hooks

The service is a launchd agent that runs dashboard.py from the main checkout, never from a
worktree, so what is running is always what is on the main branch in that folder. `install`
also adds git hooks there, so that main changing (a merge, a pull, a commit) restarts the
dashboard without anyone having to remember. Nothing here touches the streamers or playback.
"""
import json
import os
import plistlib
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from typing import List, Optional

import wiim

HERE = Path(__file__).resolve().parent
ROOT = wiim.data_dir(HERE)           # the main checkout, even when this is run from a git worktree
LABEL = "local.onair.dashboard"
PLIST = Path.home() / "Library" / "LaunchAgents" / f"{LABEL}.plist"
LOG = Path.home() / "Library" / "Logs" / "onair-dashboard.log"
PYTHON = "/usr/bin/python3"          # the Mac's own Python: always there, and the version this code targets
VERSION_URL = "http://localhost:8377/api/version"
HOOKS = ("post-merge", "post-commit", "post-rewrite")   # the ways main moves in a checkout
HOOK_MARK = "# On Air dashboard: installed by service.py"
START_WAIT = 45                      # seconds to wait for a restarted dashboard to answer
NOW_URL = "http://localhost:8377/api/now"
BLOCKED = """The dashboard cannot reach any streamer, but this command can reach {names}.
macOS is blocking the background dashboard from the local network. To allow it:
System Settings > Privacy & Security > Local Network > turn on "Python" (or "python3").
Nothing needs restarting afterwards; the dashboard keeps trying."""


def agent(root: Path) -> dict:
    """The launchd job: run the dashboard from `root`, at login, and again if it ever exits."""
    return {
        "Label": LABEL,
        "ProgramArguments": [PYTHON, "-u", str(root / "dashboard.py")],
        "WorkingDirectory": str(root),
        "RunAtLoad": True,
        "KeepAlive": True,
        "ThrottleInterval": 30,      # if it cannot start (port taken), try again every 30s, not flat out
        "StandardOutPath": str(LOG),
        "StandardErrorPath": str(LOG),
    }


def hook_script(root: Path) -> str:
    """A git hook that restarts the dashboard, but only when main moved in the main folder.
    Hooks are shared by every worktree of the repository, so it has to check where it is."""
    return f"""#!/bin/sh
{HOOK_MARK}
# Restarts the dashboard when the main branch changes in the main folder.
[ "$(git rev-parse --show-toplevel 2>/dev/null)" = "{root}" ] || exit 0
[ "$(git symbolic-ref --short -q HEAD)" = "main" ] || exit 0
exec {PYTHON} "{root / 'service.py'}" restart --if-installed
"""


def _launchctl(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["/bin/launchctl", *args], capture_output=True, text=True)


def _target() -> str:
    return f"gui/{os.getuid()}/{LABEL}"


def installed() -> bool:
    return PLIST.exists() and _launchctl("print", _target()).returncode == 0


def _git(*args: str) -> str:
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}   # a hook sets these for its own checkout
    return subprocess.run(["git", "-C", str(ROOT), *args], capture_output=True, text=True, env=env).stdout.strip()


def running() -> Optional[dict]:
    """What the dashboard on this Mac says about itself, or None if nothing answers."""
    try:
        with urllib.request.urlopen(VERSION_URL, timeout=3) as r:
            return json.load(r)
    except (OSError, ValueError):
        return None


def blocked_from_streamers() -> List[str]:
    """Names of streamers that this command can reach while the running dashboard can reach none.

    A program started by launchd needs the user's permission to talk to devices on the local
    network (macOS asks once, or lists it under Privacy & Security > Local Network), whereas a
    command typed in Terminal borrows Terminal's. Until it is granted the dashboard runs but
    sees every streamer as off, which looks just like them all being switched off, so compare.
    """
    try:
        with urllib.request.urlopen(NOW_URL, timeout=30) as r:
            rows = json.load(r).get("devices", [])
    except (OSError, ValueError):
        return []
    if not rows or any(row.get("ok") for row in rows):
        return []
    return [d.name for d in wiim.probe_known((row["ip"] for row in rows), patience=2, attempts=1)]


def wait_for_start(after: float) -> Optional[dict]:
    """Wait for a dashboard that started after `after` to answer."""
    deadline = time.time() + START_WAIT
    while time.time() < deadline:
        now = running()
        if now and now.get("started", 0) >= after:
            return now
        time.sleep(1)
    return None


def report(now: Optional[dict]) -> int:
    """Say what is running and whether it is the code in the main folder. 0 if it is."""
    wanted = _git("rev-parse", "--short", "HEAD")
    if not now:
        print(f"On Air dashboard: NOT answering. Log: {LOG}")
        return 1
    since = time.strftime("%H:%M:%S on %d %b", time.localtime(now.get("started", 0)))
    where = "" if now.get("folder") == str(ROOT) else f", from {now.get('folder')} (not the main folder)"
    if now.get("commit") == wanted and not where:
        print(f"On Air dashboard: running commit {wanted}, the latest in the main folder, since {since}")
        reachable = blocked_from_streamers()
        if reachable:
            print(BLOCKED.format(names=", ".join(reachable)))
            return 2
        return 0
    print(f"On Air dashboard: running commit {now.get('commit') or 'unknown'} since {since}{where}; "
          f"the main folder is at {wanted}")
    return 1


def install_hooks() -> List[str]:
    """Add the restart hooks. Returns the names of any hook left alone because it is someone else's."""
    folder = Path(_git("rev-parse", "--git-common-dir"))
    folder = (folder if folder.is_absolute() else ROOT / folder) / "hooks"
    folder.mkdir(exist_ok=True)
    kept = []
    for name in HOOKS:
        path = folder / name
        if path.exists() and HOOK_MARK not in path.read_text():
            kept.append(name)
            continue
        path.write_text(hook_script(ROOT))
        path.chmod(0o755)
    return kept


def remove_hooks() -> None:
    folder = Path(_git("rev-parse", "--git-common-dir"))
    folder = (folder if folder.is_absolute() else ROOT / folder) / "hooks"
    for name in HOOKS:
        path = folder / name
        if path.exists() and HOOK_MARK in path.read_text():
            path.unlink()


def install() -> int:
    PLIST.parent.mkdir(parents=True, exist_ok=True)
    LOG.parent.mkdir(parents=True, exist_ok=True)
    _launchctl("bootout", _target())             # replace an earlier install; fails harmlessly if there is none
    PLIST.write_bytes(plistlib.dumps(agent(ROOT)))
    began = time.time()
    loaded = _launchctl("bootstrap", f"gui/{os.getuid()}", str(PLIST))
    if loaded.returncode != 0:
        print(f"launchd would not load {PLIST}: {loaded.stderr.strip() or loaded.stdout.strip()}")
        return 1
    kept = install_hooks()
    print(f"Installed: {PLIST}")
    print(f"Runs {ROOT / 'dashboard.py'} at login and keeps it running. Log: {LOG}")
    if kept:
        print(f"Left alone, not ours: git hook {', '.join(kept)}. Updates to main will NOT restart the dashboard "
              f"through {'it' if len(kept) == 1 else 'them'}; run `python3 service.py restart` yourself.")
    return report(wait_for_start(began))


def restart(only_if_installed: bool = False) -> int:
    if not installed():
        if only_if_installed:
            return 0                             # the hooks outlived an uninstall, or this is another Mac
        print("The dashboard service is not installed. Run: python3 service.py install")
        return 1
    began = time.time()
    done = _launchctl("kickstart", "-k", _target())
    if done.returncode != 0:
        print(f"launchd would not restart it: {done.stderr.strip() or done.stdout.strip()}")
        return 1
    return report(wait_for_start(began))


def status() -> int:
    if not installed():
        print("The dashboard service is not installed (python3 service.py install).")
    return report(running())


def uninstall() -> int:
    _launchctl("bootout", _target())
    if PLIST.exists():
        PLIST.unlink()
    remove_hooks()
    print("Removed the login item and the git hooks. The dashboard is no longer running in the background.")
    return 0


def main(argv: List[str]) -> int:
    commands = {"install": install, "status": status, "uninstall": uninstall,
                "restart": lambda: restart("--if-installed" in argv)}
    if len(argv) < 2 or argv[1] not in commands:
        sys.exit(__doc__)
    if sys.platform != "darwin":
        sys.exit("service.py uses launchd, so it only works on a Mac.")
    return commands[argv[1]]()


if __name__ == "__main__":
    sys.exit(main(sys.argv))
