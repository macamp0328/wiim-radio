#!/usr/bin/env python3
"""Keep the On Air dashboard running on this Mac, and restart it whenever the code changes.

    python3 service.py status           is it running, since when, and is it on the latest commit
    python3 service.py status --json    the same as data, for the menu bar item
    python3 service.py restart          load the code now in the main folder (this is "deploying")
    python3 service.py update           pull the latest main from GitHub, then restart onto it
    python3 service.py wait             after a merge: wait until the dashboard runs GitHub's main
    python3 service.py back             go back to the version that ran before the last update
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

The dashboard also updates itself: every few seconds it calls `auto_update` here, which asks
GitHub where its main is, and when that has moved runs the new code's offline tests in a copy and
only then moves the main folder forward. `wait` asks it to look at once and reports until the new
code is running. `back` undoes the last move and holds there until GitHub has something newer.
What these need to remember between runs is in `deploy.json` in the main folder (see
`deploy_state`). `update` is the override: it asks no tests and lifts a hold.
"""
import contextlib
import fcntl
import io
import json
import os
import plistlib
import re
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
import urllib.request
from pathlib import Path
from typing import Callable, Dict, Iterator, List, Optional, Tuple

from house import webbuild, wiim

HERE = Path(__file__).resolve().parent.parent
ROOT = wiim.data_dir(HERE)           # the main checkout, even when this is run from a git worktree
LABEL = "local.onair.dashboard"
PLIST = Path.home() / "Library" / "LaunchAgents" / f"{LABEL}.plist"
LOG = Path.home() / "Library" / "Logs" / "onair-dashboard.log"
PYTHON = "/opt/homebrew/bin/python3.14"  # Homebrew Python pinned in .python-version
VERSION_URL = "http://localhost:8377/api/version"
HOOKS = ("post-merge", "post-commit", "post-rewrite")   # the ways main moves in a checkout
HOOK_MARK = "# On Air dashboard: installed by service.py"
START_WAIT = 45                      # seconds to wait for a restarted dashboard to answer
NOW_URL = "http://localhost:8377/api/now"
STATUS_URL = "http://localhost:8377/api/status"
SITE = "http://onair.local"
FETCH_WAIT = 60                      # seconds to wait for GitHub before giving up on an update
FETCH_TRIES = 3                      # how often a fetch that met another one is made in all, a second apart (see `_fetch`)
LOOK_WAIT = 10                       # seconds one look at where GitHub's main is may take (`git ls-remote`)
FRAGMENTS = "changelog.d"            # a `.md` file here on GitHub's main means its `Release vN` commit is still to come
RELEASE_WAIT = 90                    # longest the dashboard waits for that commit before taking main as it is (it was 60
                                     # until the release job also built the new page, which adds about 20 seconds to it)
RELEASE_LOOK = 5                     # how soon it looks again while waiting for it
WAIT_LIMIT = 180                     # seconds `wait` gives the dashboard to be running GitHub's main
NUDGE = "SIGUSR1"                    # what `wait` sends a dashboard that says it understands it: look at GitHub now
HOSTED_ELSEWHERE = 3                 # exit code of `run` when launchd already has the job
HOSTED = "ONAIR_HOSTED"              # set for a dashboard that a host keeps running; only that one updates itself
PREFLIGHT_WAIT = 120                 # seconds the new code's offline tests may take before an update is refused
RUNNER = "runtests.py"               # what runs those tests when the new code has it: one process per test file
GIT_WAIT = 20                        # seconds any git command but the fetch may take; none should come near it
LOCK_WAIT = 30                       # seconds `update` and `back` wait for whatever else is moving main to finish
BUSY = "something else is updating or going back at this moment. Try again in a few seconds."
STOPPED = "stopped before its tests finished"   # the test gate's answer when the dashboard exits under it
BLOCKED = """The dashboard cannot reach any streamer, but this command can reach {names}.
macOS is blocking the background dashboard from the local network. To allow it:
System Settings > Privacy & Security > Local Network > turn on "{app}".
Nothing needs restarting afterwards; the dashboard keeps trying."""


def _python() -> str:
    """Return the pinned Python executable, falling back if Homebrew's path is absent."""
    for candidate in (PYTHON, "/usr/local/bin/python3.14", shutil.which("python3.14"), sys.executable):
        if candidate and os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    return sys.executable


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
        "EnvironmentVariables": {HOSTED: "1"},
    }


def hook_script(root: Path) -> str:
    """A git hook that restarts the dashboard, but only when main moved in the main folder.
    Hooks are shared by every worktree of the repository, so it has to check where it is."""
    return f"""#!/bin/sh
{HOOK_MARK}
# Restarts the dashboard when the main branch changes in the main folder.
[ "$(git rev-parse --show-toplevel 2>/dev/null)" = "{root}" ] || exit 0
[ "$(git symbolic-ref --short -q HEAD)" = "main" ] || exit 0
PY="{PYTHON}"
[ -x "$PY" ] || PY="/usr/local/bin/python3.14"
[ -x "$PY" ] || PY="python3"
exec "$PY" "{root / 'service.py'}" restart --if-installed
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
    try:
        return subprocess.run(["/usr/bin/git", "-C", str(ROOT), *args], capture_output=True, text=True,
                              env=env, timeout=timeout or GIT_WAIT)
    except subprocess.TimeoutExpired:
        if timeout:
            raise                                # the caller named a limit, and says what running out of it means
        return subprocess.CompletedProcess(args, 124, "", "git did not answer in time")


def _git(*args: str) -> str:
    return _git_run(*args).stdout.strip()


def _is_behind(older: str, newer: str) -> bool:
    """Is `older` in the history of `newer`? (False too when either is not a commit here.)"""
    return bool(older and newer) and _git_run("merge-base", "--is-ancestor", older, newer).returncode == 0


def deploy_file() -> Path:
    return ROOT / "deploy.json"


def deploy_state() -> dict:
    """What updating has to remember between runs. All three are full commit ids, and any may be absent:

      previous   what ran before main last moved here; where `back` returns to
      held       what `back` went back from; the dashboard will not update itself onto it again
      refused    the newest main on GitHub when its tests failed here (`refused_why` says how)
    """
    try:
        state = json.loads(deploy_file().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return state if isinstance(state, dict) else {}


def in_force(here: str = "") -> dict:
    """`deploy_state`, less a hold or a refusal that main here has already reached or passed.

    That happens when main is moved in the main folder by hand (a `git pull` there): nothing is
    being held back from or refused any more, whatever the file still says. Everything that shows
    or acts on a hold or a refusal reads this, not the file.
    """
    state, here = deploy_state(), here or _git("rev-parse", "HEAD")
    for key in ("held", "refused"):
        if state.get(key) and _is_behind(state[key], here):
            del state[key]
    if "refused" not in state:
        state.pop("refused_why", None)
    return state


def _settle(here: str) -> None:
    """Forget, in the file too, a hold or a refusal that main here has reached or passed.
    Call it with the deploy lock held."""
    state, standing = deploy_state(), in_force(here)
    _remember(**{key: None for key in state if key not in standing})


def _remember(**changes: Optional[str]) -> None:
    """Change what is remembered. None forgets a key. Written whole, so a reader never sees half a file.

    It reads, then writes: anything that could run beside another mover of main (the dashboard
    updating itself, `update`, `back`, a git hook's restart) calls it with the deploy lock held.
    """
    state = deploy_state()
    after = {k: v for k, v in {**state, **changes}.items() if v is not None}
    if after == state:
        return
    path = deploy_file()
    handle, temp = tempfile.mkstemp(dir=str(path.parent), prefix=".deploy-", suffix=".tmp")   # a name of its own
    try:
        with os.fdopen(handle, "w", encoding="utf-8") as out:
            out.write(json.dumps(after, indent=2) + "\n")
        os.replace(temp, str(path))
    except Exception:
        with contextlib.suppress(OSError):
            os.unlink(temp)
        raise


@contextlib.contextmanager
def _deploy_lock(wait: Optional[float] = None) -> Iterator[bool]:
    """One mover of main at a time, across programs. The dashboard updating itself, `update` and
    `back` are separate programs that each read where main is and then move it, and the test gate
    alone takes 20 seconds, so without this two of them can overlap.

    Yields whether the lock was had within `wait` seconds (LOCK_WAIT unless told otherwise);
    whoever did not get it changes nothing.
    Not to be taken twice by one program at once: the second would wait for the first.
    """
    with open(deploy_file().with_name("deploy.lock"), "a") as handle:
        deadline = time.time() + (LOCK_WAIT if wait is None else wait)
        while True:
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except OSError:
                if time.time() >= deadline:
                    yield False
                    return
                time.sleep(0.1)
        try:
            yield True
        finally:
            fcntl.flock(handle, fcntl.LOCK_UN)


_LABELS: Dict[Tuple[str, str], str] = {}


def label(commit: Optional[str]) -> str:
    """A commit as Miles would name it: "v11 (ab12cd3)" when its change log names a version."""
    if not commit:
        return ""
    key = (str(ROOT), commit)
    if key in _LABELS:
        return _LABELS[key]
    short = _git("rev-parse", "--verify", "--quiet", "--short", f"{commit}^{{commit}}")   # "" when it is no commit here
    newest = re.search(r"^## (v\d+) \(", _git_run("show", f"{commit}:CHANGELOG.md").stdout, re.M)
    text = f"{newest.group(1)} ({short or commit[:7]})" if newest else short or commit[:7]
    if short and re.fullmatch(r"[0-9a-f]{40}", commit):
        _LABELS[key] = text                      # a full commit id never comes to mean anything else, so ask git once
    return text


def back_target() -> str:
    """The commit `back` would return to, or "" when there is none it could."""
    previous, here = deploy_state().get("previous", ""), _git("rev-parse", "HEAD")
    return previous if previous != here and _is_behind(previous, here) else ""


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


def _note_previous(now: Optional[dict]) -> None:
    """Main moved in the main folder and the dashboard is about to be replaced: note what it was
    running, so `back` can return to it. Only a commit this one grew out of counts. A hold or a
    refusal that main has now reached or passed is forgotten on the way."""
    here = _git("rev-parse", "HEAD")
    with _deploy_lock() as mine:
        if not mine or not here:
            return
        _settle(here)                            # moved by hand onto a held or refused version: that is over
        if not ours(now) or not now.get("commit"):
            return
        was = _git("rev-parse", "--verify", "--quiet", f"{now['commit']}^{{commit}}")
        if was and was != here and _is_behind(was, here):
            _remember(previous=was)


def restart(only_if_installed: bool = False, note: bool = True) -> int:
    began = time.time()
    if note:
        _note_previous(running())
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
    os.environ[HOSTED] = "1"                     # this copy is kept running, so it may update itself
    py = _python()
    os.execv(py, [py, "-u", str(ROOT / "dashboard.py")])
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
        "back": label(back_target()),        # what "Go back one version" would return to; "" when it cannot
        "held": label(in_force().get("held")),   # set after going back: updates wait for something newer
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
    if not (os.path.isfile(PYTHON) and os.access(PYTHON, os.X_OK)):
        print(f"Note: pinned Python {PYTHON} was not found; falling back to {_python()}.")
    state = in_force()
    if state.get("held"):
        print(f"Gone back one version: it will not update itself onto {label(state['held'])} again. "
              "It moves on when GitHub has something newer, or with python3 service.py update.")
    if state.get("refused"):
        print(f"It did not take {label(state['refused'])}: its tests failed here ({state.get('refused_why') or 'no reason kept'}).")
    return report(now)


def _not_ready() -> str:
    """Why main cannot be moved in the main folder just now, or "" when it can."""
    if _git("symbolic-ref", "--short", "-q", "HEAD") != "main":
        return f"{ROOT} is not on the main branch."
    if _git_run("--no-optional-locks", "status", "--porcelain", "--untracked-files=no").stdout.strip():
        return f"{ROOT} has changes that are not committed."
    return ""


def _fetch() -> Tuple[str, str]:
    """Ask GitHub where its main is. Returns (commit, "") or ("", why not).

    Every worktree shares origin/main, so a fetch in another one can move it under this one, and git
    then says "cannot lock ref". That passes by itself, so it alone is tried again."""
    for left in reversed(range(FETCH_TRIES)):
        try:
            fetched = _git_run("fetch", "--quiet", "origin", "main", timeout=FETCH_WAIT)
        except subprocess.TimeoutExpired:
            return "", "GitHub did not answer in time."
        if fetched.returncode == 0 or "cannot lock ref" not in fetched.stderr or not left:
            break
        time.sleep(1)
    if fetched.returncode != 0:
        lines = (fetched.stderr.strip() or "no reason given").splitlines()
        return "", f"could not reach GitHub ({lines[-1]})."
    return _git("rev-parse", "FETCH_HEAD"), ""


def _peek() -> Tuple[str, str]:
    """Ask GitHub where its main is, fetching nothing. Returns (commit, "") or ("", why not).

    This is the look the dashboard takes every few seconds: one small request that changes
    nothing in the main folder. Only when the answer is news does anything get fetched.
    """
    try:
        asked = _git_run("ls-remote", "origin", "refs/heads/main", timeout=LOOK_WAIT)
    except subprocess.TimeoutExpired:
        return "", "GitHub did not answer in time."
    if asked.returncode != 0:
        lines = (asked.stderr.strip() or "no reason given").splitlines()
        return "", f"could not reach GitHub ({lines[-1]})."
    commit = (asked.stdout.split() or [""])[0]
    if not re.fullmatch(r"[0-9a-f]{40,64}", commit):
        return "", "could not reach GitHub (it named no main branch)."
    return commit, ""


def _web_listing(commit: str) -> str:
    """What `commit` holds of the new page's source (web/ and the Node pin), as git names it."""
    return _git_run("ls-tree", commit, "--", *webbuild.SOURCE_PATHS).stdout


def _build_pending(here: str, there: str) -> bool:
    """Did the step from `here` to `there` change the new page's source, with its build not yet committed?
    Then `there` is a merge whose release job is about to follow it with a build commit. A main that is
    out of date with its build for another reason (a build that failed earlier) is no reason to wait."""
    listing = _web_listing(there)
    if listing == _web_listing(here):
        return False
    stamp = _git_run("show", f"{there}:{webbuild.FOLDER}/{webbuild.STAMP}")
    return webbuild.is_stale(listing, stamp.stdout if stamp.returncode == 0 else "")


def _release_pending(commit: str, here: str = "") -> bool:
    """Does `commit` still wait for a commit from GitHub's Auto Release? Either it still carries a change
    log fragment, which that job stamps into CHANGELOG.md and removes (`Release vN`), or, when `here`
    (what this Mac runs) is given, the new page's source changed since `here` and its build is not
    committed yet (`Build web/ ...`). (False too when the folder is not there or git cannot say.)"""
    names = _git_run("ls-tree", "--name-only", commit, FRAGMENTS + "/").stdout.splitlines()
    if any(name.endswith(".md") and not name.rsplit("/", 1)[-1].startswith(".")
           and name.rsplit("/", 1)[-1].lower() != "readme.md" for name in names):
        return True
    return bool(here) and _build_pending(here, commit)


_pending_since: Optional[float] = None      # when a main still waiting for its release commit was first seen


def _wait_for_release(there: str, here: str = "") -> bool:
    """Should the dashboard leave `there` alone for now, because its release commit is on the way?

    A merge moves GitHub's main twice, seconds apart: the merge, then `Release vN` (and, when the merge
    changed the new page, the commit that builds it, pushed together with it). Taking both
    as they come means testing and restarting twice. So a main that still carries a fragment is
    left for up to RELEASE_WAIT seconds, counted from the first one seen; after that, or when
    no fragment is pending, main is taken as it is. Nothing is skipped: whatever is taken has
    been through the test gate.
    """
    global _pending_since
    if not _release_pending(there, here):
        _pending_since = None
        return False
    if _pending_since is None:
        _pending_since = time.time()
    return time.time() - _pending_since < RELEASE_WAIT


def _forward(here: str, there: str) -> str:
    """Move main forward from `here` to `there`, and note `here` as the version to go back to.
    Returns "" or why it could not. The post-merge hook would restart the dashboard; whoever
    calls this sees to that, once."""
    moved = _git_run("-c", "core.hooksPath=/dev/null", "merge", "--ff-only", "--quiet", there)
    if moved.returncode != 0:
        return (moved.stderr.strip() or moved.stdout.strip() or "no reason given").splitlines()[-1]
    _remember(previous=here)
    return ""


def update() -> int:
    """Bring the main folder up to GitHub's main, then make sure the dashboard is running that code.

    Only ever moves main forward. It refuses, and changes nothing, if the main folder is on another
    branch, has edits that are not committed, or has commits of its own that GitHub does not have.

    This is the override for the dashboard updating itself: it runs no tests first, and it lifts
    the hold that `back` sets and forgets a version whose tests had failed.
    """
    problem = _not_ready()
    if problem:
        print(f"Not updated: {problem}")
        return 1
    there, problem = _fetch()
    if problem:
        print(f"Not updated: {problem}")
        return 1
    with _deploy_lock() as mine:
        if not mine:
            print(f"Not updated: {BUSY}")
            return 1
        here = _git("rev-parse", "HEAD")
        if here == there:
            print(f"Already on the latest main ({here[:7]}).")
        elif _is_behind(here, there):
            count = _git("rev-list", "--count", f"{here}..{there}")
            problem = _forward(here, there)
            if problem:
                print(f"Not updated: {problem}")
                return 1
            print(f"Updated main from {here[:7]} to {there[:7]} ({count} new commit{'' if count == '1' else 's'}).")
        elif _is_behind(there, here):
            print(f"Nothing to pull: this Mac's main ({here[:7]}) is ahead of GitHub.")
        else:
            print("Not updated: this Mac's main and GitHub's main have gone separate ways. Sort that out in git first.")
            return 1
        _remember(held=None, refused=None, refused_why=None)
    now = running()
    if ours(now) and now.get("commit") == _git("rev-parse", "--short", "HEAD"):
        return report(now)                       # already running this code; no need to interrupt it
    return restart()


_GATE_LOCK = threading.Lock()
_GATE_IDLE = threading.Event()       # clear while a test run and its copy exist
_GATE_IDLE.set()
_gate: Optional[subprocess.Popen] = None     # the test run in flight
_stopping = False                    # set once by stop_preflight: this program is on its way out


def _end(ran: subprocess.Popen) -> None:
    """Stop a test run and everything it started. It has a process group of its own for this."""
    for how in (signal.SIGTERM, signal.SIGKILL):
        try:
            os.killpg(ran.pid, how)
        except OSError:
            return                               # already gone
        try:
            ran.wait(timeout=3)
            return
        except subprocess.TimeoutExpired:
            continue


def stop_preflight(wait: float = 5) -> None:
    """The dashboard is exiting: end a test run in flight and wait for its copy to be cleared away.

    The gate runs on a background thread that dies with the program. Without this, being asked to
    exit half way through would leave the tests running with nobody to hear the answer, and the
    copy they run in lying in the temporary folder.
    """
    global _stopping
    with _GATE_LOCK:
        _stopping, ran = True, _gate
    if ran:
        _end(ran)
    _GATE_IDLE.wait(wait)


def preflight(commit: str) -> Tuple[bool, str]:
    """Would `commit` pass its own offline tests on this Mac? Returns (yes, "") or (no, why).

    The tests run in a bare copy of that commit in a temporary folder, with the Python that runs
    the dashboard, so nothing in the main folder changes and the copy has no `.git` to find its
    way back to the real data files. The why is STOPPED when `stop_preflight` cut the run short,
    which says nothing about the commit.
    """
    global _gate
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_") and k != HOSTED}
    packed = subprocess.run(["/usr/bin/git", "-C", str(ROOT), "archive", "--format=tar", commit], capture_output=True, env=env)
    if packed.returncode != 0:
        return False, "could not make a copy of it to test"
    late = False
    _GATE_IDLE.clear()
    try:
        with tempfile.TemporaryDirectory(prefix="onair-preflight-") as held:
            # The copy and the tests' own temporary files sit side by side in one folder, so both
            # go together even when the run is cut short. Not one inside the other: the test files
            # run side by side, and one of them scans the whole copy for secrets while another is
            # writing throwaway certificate keys to the temporary folder.
            folder, scratch = os.path.join(held, "copy"), os.path.join(held, "tmp")
            os.mkdir(folder)
            os.mkdir(scratch)
            with tarfile.open(fileobj=io.BytesIO(packed.stdout)) as tar:
                try:
                    tar.extractall(folder, filter="data")
                except TypeError:                # a Python from before the filter existed
                    tar.extractall(folder)
            env["TMPDIR"] = scratch
            with _GATE_LOCK:
                if _stopping:
                    return False, STOPPED
                # The copy's own runner runs its test files side by side (about 10 seconds, not 40).
                # A version from before it existed is tested the plain way: the same tests, one by one.
                how = [RUNNER] if os.path.isfile(os.path.join(folder, RUNNER)) else ["-m", "unittest", "discover", "tests"]
                _gate = ran = subprocess.Popen([_python(), *how], cwd=folder, env=env,
                                               stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                                               start_new_session=True)
            try:
                out, err = ran.communicate(timeout=PREFLIGHT_WAIT)
            except subprocess.TimeoutExpired:
                late = True
                _end(ran)
                try:
                    out, err = ran.communicate(timeout=5)
                except subprocess.TimeoutExpired:
                    out, err = "", ""
            finally:
                with _GATE_LOCK:
                    _gate = None
    finally:
        _GATE_IDLE.set()
    if _stopping:
        return False, STOPPED
    if late:
        return False, f"its tests did not finish in {PREFLIGHT_WAIT} seconds"
    if ran.returncode == 0:
        return True, ""
    lines = (err.strip() or out.strip() or "no reason given").splitlines()
    return False, lines[-1][:160]


def auto_update(doing: Optional[Callable[[str], None]] = None) -> dict:
    """One look at GitHub on the dashboard's behalf. Moves main forward only when the new code passes
    its offline tests here; it restarts nothing, which is the caller's job when "moved" is true.

    The look itself is one small question (`_peek`), cheap enough to ask every few seconds.
    Nothing is fetched or tested unless GitHub's main is somewhere this Mac has not dealt with.

    Returns {"moved": bool, "problem": bool, "result": words for the status page}. A problem is
    something that stops it updating until someone acts; "up to date" and a hold are not. While
    it waits for a release commit the answer also has "again": seconds until it wants another
    look. `doing`, when given, is told in words what is under way before anything slow starts.
    """
    global _pending_since

    def answer(result: str, moved: bool = False, problem: bool = False) -> dict:
        return {"moved": moved, "problem": problem, "result": result}

    def settled(here: str, there: str) -> Optional[dict]:
        """The answer when `there` is nothing new to this Mac, else None."""
        state = in_force(here)
        if here == there:
            return answer("up to date")
        if there == state.get("held"):
            return answer("holding one version back")
        if there == state.get("refused"):
            return answer("the newest version failed its tests here", problem=True)
        return None

    problem = _not_ready()
    if problem:
        return answer("cannot update while " + problem.rstrip("."), problem=True)
    there, problem = _peek()
    if problem:
        return answer(problem.rstrip("."), problem=True)
    here = _git("rev-parse", "HEAD")
    if not here:
        return answer("could not read where this Mac's main is", problem=True)
    with _deploy_lock(0) as mine:                # main moved by hand onto a held or refused version: forget it
        if mine:
            _settle(here)
    found = settled(here, there)
    if found:
        _pending_since = None
        return found
    there, problem = _fetch()                    # news: now get it. GitHub may have moved again since the look
    if problem:
        return answer(problem.rstrip("."), problem=True)
    found = settled(here, there)
    if found:
        return found
    if _is_behind(there, here):
        return answer("this Mac's main is ahead of GitHub")
    if not _is_behind(here, there):
        return answer("this Mac's main and GitHub's main have gone separate ways", problem=True)
    if _wait_for_release(there, here):
        return dict(answer(f"waiting for the release commit that follows {label(there)}"), again=RELEASE_LOOK)
    if doing:
        # Still carrying a fragment here means the wait for its release commit ran out. Say so, in
        # the log and on the status page, or a version name that is one behind looks like a fault.
        late = f" as it is: no release commit came in {RELEASE_WAIT} seconds" if _pending_since is not None else ""
        doing(f"testing {label(there)}{late}")
    passed, why = preflight(there)                   # about 10 seconds, and not under the lock
    if why == STOPPED:
        return answer("stopped while testing the newest version")
    with _deploy_lock() as mine:
        # `update` or `back` may have run while the tests did. Then what was tested is no longer the
        # step from here, and this must neither move main nor write over what they remembered.
        if not mine or _git("rev-parse", "HEAD") != here:
            return answer("main moved here while the newest version was being tested; it will look again")
        if not passed:
            _remember(refused=there, refused_why=why)
            return answer("the newest version failed its tests here", problem=True)
        problem = _forward(here, there)
        if problem:
            return answer(problem, problem=True)
        _remember(held=None, refused=None, refused_why=None)
    _pending_since = None
    return answer(f"updated from {label(here)} to {label(there)}", moved=True)


def _updates() -> Optional[dict]:
    """What the running dashboard says about updating itself (the status page's data), or None."""
    try:
        with urllib.request.urlopen(STATUS_URL, timeout=5) as r:
            found = json.load(r).get("updates")
    except (OSError, ValueError):
        return None
    return found if isinstance(found, dict) else None


def _nudge(now: Optional[dict]) -> bool:
    """Ask the running dashboard to look at GitHub now, not at its next turn. The look is the
    usual one, test gate and all. Only a dashboard that says it understands is asked: to an older
    one the same signal would be a request to stop."""
    if not ours(now) or not now.get("nudge") or not hasattr(signal, NUDGE):
        return False
    try:
        os.kill(int(now["pid"]), getattr(signal, NUDGE))
    except (OSError, ValueError):
        return False
    return True


def wait(limit: Optional[float] = None) -> int:
    """After a merge: wait until the dashboard on this Mac is running GitHub's main, saying what
    happens on the way and how many seconds in. 0 when it is.

    It changes nothing itself. It asks the dashboard to look at once, and the dashboard does what
    it always does: waits for the release commit, tests the new code, moves main forward and
    restarts. It gives up, with 1, when the new version is refused or held, when the dashboard
    does not update itself, or after WAIT_LIMIT seconds.
    """
    began = time.time()
    limit = WAIT_LIMIT if limit is None else limit

    def say(text: str) -> None:
        print(f"{time.time() - began:4.0f} s  {text}", flush=True)

    now = running()
    if not ours(now):
        return report(now)
    updates = _updates() or {}
    if updates.get("on") is False:
        print(f"The dashboard is not updating itself: {updates.get('why') or 'no reason given'} "
              "python3 service.py update moves it by hand.")
        return 1
    there = asked = said = ""
    looked = 0.0
    while True:
        if time.time() - looked >= 3:            # GitHub's main moves again when the release commit lands
            looked = time.time()
            found, problem = _peek()
            if found and found != there:
                there = found
                say(f"GitHub's main is at {there[:7]}.")
            elif problem and not there:
                say(problem)
        now = running() or now
        if there and now.get("commit") and there.startswith(now["commit"]):
            say("The dashboard is running it.")
            return report(now)
        if there and there != asked and _nudge(now):
            asked = there
            say("Asked the dashboard to look now.")
        updates = _updates()
        if updates:
            text = updates.get("doing") or updates.get("result") or ""
            if text and text != said:
                said = text
                say(f"Dashboard: {text}.")
            if there and there[:7] in (updates.get("refused") or ""):
                print(f"It did not take {updates['refused']}: its tests failed on this Mac "
                      f"({updates.get('refused_why') or 'no reason kept'}). That needs a fix in a new pull request.")
                return 1
            if there and there[:7] in (updates.get("held") or ""):
                print(f"It is holding one version back from {updates['held']}, as python3 service.py back left it. "
                      "It moves on when GitHub has something newer, or with python3 service.py update.")
                return 1
        if time.time() - began >= limit:
            print(f"Gave up after {limit:.0f} seconds: the dashboard is still on {now.get('commit') or 'an unknown commit'} "
                  f"and GitHub's main is at {there[:7] or 'an unknown commit'}. Log: {LOG}")
            return 1
        time.sleep(1)


def back() -> int:
    """Go back to the version that ran before main last moved here, and hold there.

    Moves this Mac's main only; GitHub is not touched. It refuses, and changes nothing, when the
    main folder is on another branch or has edits that are not committed, when no earlier version
    was noted, or when this Mac's main has commits GitHub does not have (going back would drop
    them). The dashboard then leaves the version it went back from alone until GitHub's main
    moves past it. `update` lifts that.
    """
    problem = _not_ready()
    if problem:
        print(f"Not gone back: {problem}")
        return 1
    with _deploy_lock() as mine:
        if not mine:
            print(f"Not gone back: {BUSY}")
            return 1
        here, previous = _git("rev-parse", "HEAD"), back_target()
        if not previous:
            print("Not gone back: no earlier version is noted to go back to. One is noted each time main moves here.")
            return 1
        on_github = _git_run("merge-base", "--is-ancestor", here, "origin/main")
        if on_github.returncode == 1:
            print("Not gone back: this Mac's main has commits GitHub does not have, and going back would drop them.")
            return 1
        if on_github.returncode != 0:            # no origin/main to compare with, say: then nothing is known to be safe
            why = (on_github.stderr.strip() or "no reason given").splitlines()[-1]
            print(f"Not gone back: could not tell whether GitHub has everything on this Mac's main ({why}).")
            return 1
        was, now = label(here), label(previous)
        # --keep, not --hard: it stops rather than overwrite a file somebody edited in the meantime.
        moved = _git_run("reset", "--keep", "--quiet", previous)
        if moved.returncode != 0:
            print(f"Not gone back: {(moved.stderr.strip() or moved.stdout.strip() or 'no reason given').splitlines()[-1]}")
            return 1
        _remember(previous=None, held=here, refused=None, refused_why=None)
    print(f"Gone back from {was} to {now}. It will not update itself onto {was} again; "
          "it moves on when GitHub has something newer, or with python3 service.py update.")
    return restart(note=False)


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
                "uninstall": uninstall, "update": update, "back": back, "run": run, "stop": stop, "wait": wait,
                "status": lambda: status("--json" in argv),
                "restart": lambda: restart("--if-installed" in argv)}
    if len(argv) < 2 or argv[1] not in commands:
        sys.exit(__doc__)
    if sys.platform != "darwin":
        sys.exit("service.py uses launchd, so it only works on a Mac.")
    return commands[argv[1]]()


if __name__ == "__main__":
    sys.exit(main(sys.argv))
