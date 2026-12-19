#!/usr/bin/env python3
"""Keep the On Air dashboard running on this Mac, and restart it whenever the code changes.

    python3 service.py status           is it running, since when, and is it on the latest commit
    python3 service.py status --json    the same as data, for the menu bar item
    python3 service.py restart          load the code now in the main folder (this is "deploying")
    python3 service.py update           pull the latest main from GitHub, then restart onto it
    python3 service.py install --menu   the menu bar item runs the dashboard; add the git hooks only
    python3 service.py install          launchd runs the dashboard (at login, and again if it exits)
    python3 service.py uninstall        remove the launchd job and the git hooks

Something has to start the dashboard and bring it back if it stops. There are two hosts:

  the menu bar item   A Hammerspoon module (see README) starts `service.py run` and starts it again
                      whenever it exits. macOS then counts the dashboard as part of Hammerspoon, so
                      the one permission it needs (Local Network) is Hammerspoon's.
  launchd             A login item with no app behind it. macOS counts the dashboard as "Python",
                      and it sees no streamer until Python is allowed under Local Network.

Either way the dashboard always runs from the main checkout, never from a worktree, so what is
running is what is on the main branch in that folder. The git hooks make main changing there (a
merge, a pull, a commit) restart it. Nothing here touches the streamers or playback.
"""
import json
import os
import plistlib
import signal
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
SITE = "http://onair.local"
FETCH_WAIT = 60                      # seconds to wait for GitHub before giving up on an update
HOSTED_ELSEWHERE = 3                 # exit code of `run` when launchd already has the job
BLOCKED = """The dashboard cannot reach any streamer, but this command can reach {names}.
macOS is blocking the background dashboard from the local network. To allow it:
System Settings > Privacy & Security > Local Network > turn on "{app}".
Nothing needs restarting afterwards; the dashboard keeps trying."""


def agent(root: Path) -> dict:
    """The launchd job: run the dashboard from `root`, at login, and again if it ever exits.

    Tried on 18 Dec 2026 and dropped: naming Hammerspoon in `AssociatedBundleIdentifiers` so that
    macOS would count this job as Hammerspoon's. It did not; the job stayed blocked as "Python".
    """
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
    """Is launchd the host? If not, the menu bar item is (or nothing is)."""
    return PLIST.exists() and _launchctl("print", _target()).returncode == 0


def permission_name() -> str:
    """The app macOS counts the dashboard as, under Privacy & Security > Local Network."""
    return "Python" if installed() else "Hammerspoon"


def ours(now: Optional[dict]) -> bool:
    """Is this answer from a dashboard running out of the main folder (not a copy being tried elsewhere)?"""
    return bool(now) and now.get("folder") == str(ROOT) and bool(now.get("pid"))


def _git_run(*args: str, timeout: Optional[float] = None) -> subprocess.CompletedProcess:
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}   # a hook sets these for its own checkout
    env["GIT_TERMINAL_PROMPT"] = "0"             # run from a menu there is nobody to type a password
    return subprocess.run(["/usr/bin/git", "-C", str(ROOT), *args], capture_output=True, text=True,
                          env=env, timeout=timeout)


def _git(*args: str) -> str:
    return _git_run(*args).stdout.strip()


def running() -> Optional[dict]:
    """What the dashboard on this Mac says about itself, or None if nothing answers."""
    try:
        with urllib.request.urlopen(VERSION_URL, timeout=3) as r:
            return json.load(r)
    except (OSError, ValueError):
        return None


def seen_streamers() -> Optional[List[dict]]:
    """The streamers as the running dashboard sees them, or None if it does not answer."""
    try:
        with urllib.request.urlopen(NOW_URL, timeout=30) as r:
            return json.load(r).get("devices", [])
    except (OSError, ValueError):
        return None


def blocked_from_streamers(rows: Optional[List[dict]] = None) -> List[str]:
    """Names of streamers that this command can reach while the running dashboard can reach none.

    A program started by launchd needs the user's permission to talk to devices on the local
    network (macOS asks once, or lists it under Privacy & Security > Local Network), whereas a
    command typed in Terminal borrows Terminal's. Until it is granted the dashboard runs but
    sees every streamer as off, which looks just like them all being switched off, so compare.
    """
    if rows is None:
        rows = seen_streamers()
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
            print(BLOCKED.format(names=", ".join(reachable), app=permission_name()))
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


def _unload() -> None:
    """Stop the job and wait until launchd has let go of it. Loading a new one before the old
    dashboard has finished shutting down fails with "Input/output error"."""
    _launchctl("bootout", _target())             # fails harmlessly if there is none
    deadline = time.time() + 20
    while _launchctl("print", _target()).returncode == 0 and time.time() < deadline:
        time.sleep(0.5)


def _hooks_note(kept: List[str]) -> None:
    if kept:
        print(f"Left alone, not ours: git hook {', '.join(kept)}. Updates to main will NOT restart the dashboard "
              f"through {'it' if len(kept) == 1 else 'them'}; run `python3 service.py restart` yourself.")


def install_for_menu() -> int:
    """Hand the dashboard to the menu bar item: no launchd job, just the hooks that restart it."""
    stop()                                       # one started by an earlier menu, so the next one owns it
    _unload()
    if PLIST.exists():
        PLIST.unlink()
    _hooks_note(install_hooks())
    print("The menu bar item now runs the dashboard (reload Hammerspoon if the item is not there yet).")
    print(f"Git hooks restart it when main changes in {ROOT}. Log: {LOG}")
    return 0


def install() -> int:
    stop()                                       # one started by the menu bar item, which holds the ports
    PLIST.parent.mkdir(parents=True, exist_ok=True)
    LOG.parent.mkdir(parents=True, exist_ok=True)
    _unload()                                    # replace an earlier install
    PLIST.write_bytes(plistlib.dumps(agent(ROOT)))
    began = time.time()
    loaded = _launchctl("bootstrap", f"gui/{os.getuid()}", str(PLIST))
    if loaded.returncode != 0:
        print(f"launchd would not load {PLIST}: {loaded.stderr.strip() or loaded.stdout.strip()}")
        return 1
    kept = install_hooks()
    print(f"Installed: {PLIST}")
    print(f"Runs {ROOT / 'dashboard.py'} at login and keeps it running. Log: {LOG}")
    _hooks_note(kept)
    return report(wait_for_start(began))


def _ask_to_exit(now: dict) -> None:
    try:
        os.kill(int(now["pid"]), signal.SIGTERM)  # the dashboard shuts down cleanly on this
    except (OSError, ValueError):
        pass


def restart(only_if_installed: bool = False) -> int:
    began = time.time()
    if installed():
        done = _launchctl("kickstart", "-k", _target())
        if done.returncode != 0:
            print(f"launchd would not restart it: {done.stderr.strip() or done.stdout.strip()}")
            return 1
        return report(wait_for_start(began))
    now = running()
    if now and not ours(now):
        print(f"Not restarted: the dashboard answering now runs from {now.get('folder')}, not the main folder.")
        return 1
    if now:
        _ask_to_exit(now)                        # the menu bar item starts it again as soon as it exits
    elif only_if_installed:
        return 0                                 # nothing is hosting it: another Mac, or after an uninstall
    return report(wait_for_start(began))


def stop() -> int:
    """Stop a dashboard the menu bar item is running. Does nothing if launchd is the host."""
    now = running()
    if installed() or not ours(now):
        return 0
    _ask_to_exit(now)
    deadline = time.time() + 15
    while running() and time.time() < deadline:
        time.sleep(0.5)
    return 0


def run() -> int:
    """Become the dashboard. This is what the menu bar item starts, and starts again when it exits."""
    if installed():
        print("launchd already runs the dashboard; not starting a second one.")
        return HOSTED_ELSEWHERE
    LOG.parent.mkdir(parents=True, exist_ok=True)
    log = os.open(str(LOG), os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o644)
    os.dup2(log, 1)
    os.dup2(log, 2)
    os.chdir(str(ROOT))
    os.execv(PYTHON, [PYTHON, "-u", str(ROOT / "dashboard.py")])
    return 1                                     # not reached


def snapshot() -> dict:
    """Everything the menu bar item shows, in one answer."""
    now = running() or {}
    wanted = _git("rev-parse", "--short", "HEAD")
    rows = seen_streamers() if now else None
    return {
        "launchd": installed(),              # true: launchd is the host, and the menu must not start a second copy
        "serving": bool(now),
        "site": SITE,
        "commit": now.get("commit", ""),
        "wanted": wanted,
        "latest": ours(now) and now.get("commit") == wanted,
        "since": time.strftime("%H:%M on %d %b", time.localtime(now["started"])) if now.get("started") else "",
        "streamers": [{"name": row.get("name", "?"), "on": bool(row.get("ok"))} for row in rows or []],
        "blocked": blocked_from_streamers(rows) if rows else [],
        "permission": permission_name(),
    }


def status(as_json: bool = False) -> int:
    if as_json:
        print(json.dumps(snapshot()))
        return 0
    now = running()
    if now and not installed():
        print("Kept running by the menu bar item (Hammerspoon).")
    elif not now and not installed():
        print("Nothing is set up to run the dashboard: reload Hammerspoon for the menu bar item, "
              "or run python3 service.py install.")
    return report(now)


def update() -> int:
    """Bring the main folder up to GitHub's main, then make sure the dashboard is running that code.

    Only ever moves main forward. It refuses, and changes nothing, if the main folder is on another
    branch, has edits that are not committed, or has commits of its own that GitHub does not have.
    """
    if _git("symbolic-ref", "--short", "-q", "HEAD") != "main":
        print(f"Not updated: {ROOT} is not on the main branch.")
        return 1
    if _git("status", "--porcelain", "--untracked-files=no"):
        print(f"Not updated: {ROOT} has changes that are not committed.")
        return 1
    try:
        fetched = _git_run("fetch", "--quiet", "origin", "main", timeout=FETCH_WAIT)
    except subprocess.TimeoutExpired:
        print("Not updated: GitHub did not answer in time.")
        return 1
    if fetched.returncode != 0:
        lines = (fetched.stderr.strip() or "no reason given").splitlines()
        print(f"Not updated: could not reach GitHub ({lines[-1]}).")
        return 1
    here, there = _git("rev-parse", "HEAD"), _git("rev-parse", "FETCH_HEAD")
    if here == there:
        print(f"Already on the latest main ({here[:7]}).")
    elif _git_run("merge-base", "--is-ancestor", here, there).returncode == 0:
        count = _git("rev-list", "--count", f"{here}..{there}")
        # The post-merge hook would restart the dashboard; this command does that itself, once, below.
        moved = _git_run("-c", "core.hooksPath=/dev/null", "merge", "--ff-only", "--quiet", there)
        if moved.returncode != 0:
            print(f"Not updated: {(moved.stderr.strip() or moved.stdout.strip() or 'no reason given').splitlines()[-1]}")
            return 1
        print(f"Updated main from {here[:7]} to {there[:7]} ({count} new commit{'' if count == '1' else 's'}).")
    elif _git_run("merge-base", "--is-ancestor", there, here).returncode == 0:
        print(f"Nothing to pull: this Mac's main ({here[:7]}) is ahead of GitHub.")
    else:
        print("Not updated: this Mac's main and GitHub's main have gone separate ways. Sort that out in git first.")
        return 1
    now = running()
    if ours(now) and now.get("commit") == _git("rev-parse", "--short", "HEAD"):
        return report(now)                       # already running this code; no need to interrupt it
    return restart()


def uninstall() -> int:
    _unload()
    if PLIST.exists():
        PLIST.unlink()
    remove_hooks()
    print("Removed the launchd job and the git hooks.")
    print("If the Hammerspoon menu bar item is loaded it still runs the dashboard; see README to remove that.")
    return 0


def main(argv: List[str]) -> int:
    commands = {"install": install_for_menu if "--menu" in argv else install,
                "uninstall": uninstall, "update": update, "run": run, "stop": stop,
                "status": lambda: status("--json" in argv),
                "restart": lambda: restart("--if-installed" in argv)}
    if len(argv) < 2 or argv[1] not in commands:
        sys.exit(__doc__)
    if sys.platform != "darwin":
        sys.exit("service.py uses launchd, so it only works on a Mac.")
    return commands[argv[1]]()


if __name__ == "__main__":
    sys.exit(main(sys.argv))
