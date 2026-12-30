#!/usr/bin/env python3
"""Developer and agent guardrails for wiim-radio.

    python3 dev.py check              run all fast checks (syntax, stdlib, tests, JS, docs, secrets, linters, web/); offline once web/ is installed
    python3 dev.py secrets            scan all tracked files for secrets or forbidden local files
    python3 dev.py secrets --staged   scan only staged changes (used by the pre-commit hook)
    python3 dev.py pre-commit         fast checks on staged files only
    python3 dev.py worktrees          list git worktrees: clean/dirty, merged, and whether someone works in them
    python3 dev.py worktrees --prune  remove clean, merged worktrees that nobody works in
    python3 dev.py hooks              install the pre-commit safety hook (leaves service.py hooks alone)
    python3 dev.py hooks --uninstall  remove the pre-commit safety hook

Standard library only, targeting the Python version pinned in .python-version.
"""
import argparse
import ast
import contextlib
import fcntl
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import sysconfig
import time
from pathlib import Path
from typing import IO, Dict, Iterable, Iterator, List, Optional, Sequence, Set, Tuple

from tools import release

HERE = Path(__file__).resolve().parent.parent
STDLIB_PYTHON_DIRS = ("onair", "house", "tools", "tests", ".github/scripts")
# The hosted site (hosted/) may use what the Lambda runtime brings (boto3), so it is not in that
# list. It stays in the secret scan, and its tests run in `check`.
HOSTED_TESTS = "hosted/tests"
# The new page (web/) has its own toolchain (Node, TypeScript, React): it is not held to the
# stdlib-only rule, but it stays in the secret scan, and what is in these folders is never scanned.
WEB_DIR = "web"
WEB_UNSCANNED = ("web/node_modules", "web/dist", "web/.shots")
# The build of the new page, which GitHub's release commits (house/static/next/): minified output, never scanned
# (its source in web/ is), and never committed by hand: the pre-commit scan refuses staged files there.
BUILT_DIR = "house/static/next"
BUILT_KEEP = (f"{BUILT_DIR}/.gitkeep",)
WEB_SCREEN_SUFFIXES = (".ts", ".tsx", ".css", ".html")
WEB_INSTALL_SECONDS = 240      # `npm ci` that hangs on a dead network must not hang dev.py check
WEB_CHECK_SECONDS = 300
# Outside linters, used when they are installed (the Mac needs neither). CI installs the version in each
# pin file and reads the same file, so it is the one place a version is changed. A pin file holds the
# version, and for a downloaded binary its SHA-256 after it.
LINT_SECONDS = 60
# Several sessions check at once on one Mac. The slow half of `check` (web/ and the tests) uses every processor, and
# with many of them together tests time out that are right. So only this many do that half at a time.
CHECKS_AT_ONCE = 2
TURN_SECONDS = 300             # then a check goes on without a turn. The wait and the check fit in the 10 minutes an agent's command may take
GIT_WRITES = ("gitdir", "HEAD", "index", "logs/HEAD")
IDLE_HOURS = 24                # a worktree with a commit or switch of branch since then is not pruned
HOOK_NAME = "pre-commit"
HOOK_MARK = "# On Air dev guard: installed by dev.py"


def pinned_python_version(root: Path = HERE) -> str:
    """Return the exact Python version pinned in .python-version (e.g. '3.14.3')."""
    path = root / ".python-version"
    if path.is_file():
        return path.read_text(encoding="utf-8").strip()
    return ""


def _pinned_major_minor(root: Path = HERE) -> Optional[Tuple[int, int]]:
    ver = pinned_python_version(root)
    match = re.match(r"^(\d+)\.(\d+)", ver)
    if not match:
        return None
    return int(match.group(1)), int(match.group(2))


def _find_pinned_python(root: Path = HERE) -> Optional[Path]:
    mm = _pinned_major_minor(root)
    if mm is None:
        return None
    major, minor = mm
    candidates = [
        Path(f"/opt/homebrew/bin/python{major}.{minor}"),
        Path(f"/usr/local/bin/python{major}.{minor}"),
    ]
    which = shutil.which(f"python{major}.{minor}")
    if which:
        candidates.append(Path(which))
    for candidate in candidates:
        if candidate.is_file() and os.access(candidate, os.X_OK):
            return candidate
    return None

# Files that hold local machine state, secrets, or personal data and must never be committed.
FORBIDDEN_FILES = {
    "config.json",
    "saved.jsonl",
    "youtube_cache.json",
    "refusals.json",
    "deploy.json",
    "deploy.lock",
    ".claude/settings.local.json",
}
FORBIDDEN_PREFIXES = (
    "backups/",
    "certs/",
    "history/",
    ".claude/worktrees/",
)
FORBIDDEN_BASENAME_PATTERNS = (
    re.compile(r"^\.env(\..+)?$"),
    re.compile(r"^client_secret.*\.json$"),
    re.compile(r".*\.(pem|key|p12|pfx)$"),
)

# High-signal secret patterns. Patterns avoid false positives on short placeholders.
SECRET_PATTERNS: Tuple[Tuple[str, re.Pattern], ...] = (
    ("private key block", re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----")),
    ("Google OAuth client secret", re.compile(r"\bGOCSPX-[A-Za-z0-9_-]{12,}\b")),
    ("Google API key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("Google OAuth access token", re.compile(r"\bya29\.[0-9A-Za-z._-]{20,}\b")),
    ("Google OAuth refresh token", re.compile(r"\b1//[0-9A-Za-z_-]{20,}\b")),
    ("GitHub token", re.compile(r"\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,})\b")),
    ("AWS access key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("Anthropic API key", re.compile(r"\bsk-ant-[A-Za-z0-9_-]{20,}\b")),
    ("OpenAI API key", re.compile(r"\bsk-proj-[A-Za-z0-9_-]{20,}\b")),
    ("Slack token", re.compile(r"\bxox[baprs]-[0-9A-Za-z-]{10,}\b")),
)

SENSITIVE_JSON_FIELD = re.compile(
    r'"(client_secret|refresh_token|access_token)"\s*:\s*"([^"]{16,})"'
)
PLACEHOLDER_WORDS = ("example", "placeholder", "your_", "dummy", "fake", "sample", "xxxx", "0000")
IGNORE_MARKERS = ("secrets: ignore", "gitleaks:allow")

DOC_PATHS = (
    "README.md",
    "CHANGELOG.md",
    "CLAUDE.md",
    "AGENTS.md",
)
DOC_PREFIXES = ("docs/", ".agents/", ".claude/commands/", ".github/", "changelog.d/")


def _git(*args: str, cwd: Path = HERE, check: bool = False) -> subprocess.CompletedProcess:
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    proc = subprocess.run(["git", "-C", str(cwd), *args], capture_output=True, text=True, env=env)
    if check and proc.returncode != 0:
        raise RuntimeError((proc.stderr or proc.stdout).strip() or f"git {' '.join(args)} failed")
    return proc


def tracked_files(root: Path = HERE) -> List[str]:
    out = _git("ls-files", cwd=root, check=True).stdout
    return [line for line in out.splitlines() if line]


def repo_files(root: Path = HERE) -> List[str]:
    """Tracked files plus untracked non-ignored files (falls back to walking `root` when no `.git` exists,
    such as inside service.preflight's bare test copy)."""
    if not (root / ".git").exists():
        found: List[str] = []
        for folder, subfolders, names in os.walk(root):
            base = Path(folder).relative_to(root)
            # Pruned in place, so the walk never goes into them (web/node_modules holds thousands of files).
            subfolders[:] = [d for d in subfolders
                             if d != "__pycache__" and not is_web_unscanned((base / d).as_posix())]
            for name in names:
                path = Path(folder) / name
                rel = (base / name).as_posix()
                if name == "__pycache__" or path.suffix == ".pyc" or is_web_unscanned(rel) or not path.is_file():
                    continue
                found.append(rel)
        return sorted(found, key=lambda rel: rel.split("/"))       # folder by folder, as sorted paths compare
    out = _git("ls-files", "--cached", "--others", "--exclude-standard", cwd=root, check=True).stdout
    return [line for line in out.splitlines() if line and not is_web_unscanned(line)]


def is_web_unscanned(rel_path: str) -> bool:
    """True inside web/node_modules, web/dist and web/.shots (installed packages, the build and review
    screenshots, which are git-ignored) and inside house/static/next/ (the committed build): never
    scanned, wherever the scan walks."""
    norm = rel_path.replace("\\", "/")
    return any(norm == folder or norm.startswith(folder + "/") for folder in WEB_UNSCANNED + (BUILT_DIR,))


def staged_files(root: Path = HERE) -> List[str]:
    out = _git("diff", "--cached", "--name-only", "--diff-filter=ACMR", cwd=root, check=True).stdout
    return [line for line in out.splitlines() if line]


def is_forbidden_path(rel_path: str) -> Optional[str]:
    norm = rel_path.replace("\\", "/")
    while norm.startswith("./"):
        norm = norm[2:]
    if norm in FORBIDDEN_FILES:
        return f"forbidden local file: {norm}"
    for prefix in FORBIDDEN_PREFIXES:
        if norm.startswith(prefix):
            return f"forbidden local directory ({prefix}): {norm}"
    name = Path(norm).name
    for pattern in FORBIDDEN_BASENAME_PATTERNS:
        if pattern.match(name):
            return f"forbidden secret/env filename: {norm}"
    return None


def scan_text_for_secrets(text: str, rel_path: str) -> List[str]:
    """Return human-readable findings for secret-like strings in `text`."""
    findings: List[str] = []
    norm = rel_path.replace("\\", "/")
    in_tests = norm.startswith("tests/")
    for lineno, line in enumerate(text.splitlines(), 1):
        if any(marker in line for marker in IGNORE_MARKERS):
            continue
        for label, pattern in SECRET_PATTERNS:
            if pattern.search(line):
                findings.append(f"{norm}:{lineno}: possible {label}")
        if not in_tests:
            match = SENSITIVE_JSON_FIELD.search(line)
            if match:
                val = match.group(2).lower()
                if not any(w in val for w in PLACEHOLDER_WORDS):
                    findings.append(f"{norm}:{lineno}: possible hardcoded {match.group(1)}")
    return findings


def _staged_text(rel_path: str, root: Path = HERE) -> Optional[str]:
    """The staged copy of a file as text, or None when it is gone or is not text (a picture, say).
    Read as bytes: asking git for text raises on the first byte of a JPEG, and that stopped a
    commit of pictures at the pre-commit hook."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    blob = subprocess.run(["git", "-C", str(root), "show", f":{rel_path}"], capture_output=True, env=env)
    if blob.returncode != 0:
        return None
    try:
        return blob.stdout.decode("utf-8")
    except UnicodeDecodeError:
        return None


def _merged_in_unchanged(rel_path: str, root: Path = HERE) -> bool:
    """True when a merge is underway and the staged copy of this file is exactly the copy on the
    branch being merged in. Merging main into a pull request brings main's built page with it; that
    is main's own content, not a build committed by hand, and refusing it stopped every merge of
    main at the pre-commit hook (seen 21 Dec 2026, four pull requests at once)."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}

    def blob(spec: str) -> str:
        done = subprocess.run(["git", "-C", str(root), "rev-parse", "--verify", "-q", spec],
                              capture_output=True, text=True, env=env)
        return done.stdout.strip() if done.returncode == 0 else ""

    theirs = blob(f"MERGE_HEAD:{rel_path}")
    return bool(theirs) and theirs == blob(f":{rel_path}")


def scan_secrets(staged: bool = False, root: Path = HERE) -> List[str]:
    """Scan staged or repository (non-ignored) files for forbidden paths and secret values."""
    findings: List[str] = []
    files = staged_files(root) if staged else repo_files(root)
    for rel in files:
        bad_path = is_forbidden_path(rel)
        if bad_path:
            findings.append(bad_path)
            continue
        norm = rel.replace("\\", "/")
        if staged and norm.startswith(BUILT_DIR + "/") and norm not in BUILT_KEEP:
            if _merged_in_unchanged(rel, root):
                continue
            findings.append(f"{rel}: built files are written by the release job, never committed by hand or in a pull request")
            continue
        if is_web_unscanned(rel):
            continue
        if staged:
            # Read the staged blob so we inspect exactly what would be committed.
            text = _staged_text(rel, root)
            if text is None:
                continue
        else:
            full = root / rel
            if not full.is_file():
                continue
            try:
                text = full.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue
        findings.extend(scan_text_for_secrets(text, rel))
    return findings


def is_stdlib_python_path(rel_path: str) -> bool:
    """True for Python files under the stdlib-only core/house/tools/tests packages.

    Future hosted web/backend apps (for example under web/ or apps/) may use third-party
    packages and their own toolchain without violating the local Mac stdlib-only rule.
    """
    norm = rel_path.replace("\\", "/")
    while norm.startswith("./"):
        norm = norm[2:]
    if not norm.endswith(".py"):
        return False
    if "/" not in norm:
        return True
    return any(norm.startswith(prefix + "/") for prefix in STDLIB_PYTHON_DIRS)


def _local_module_names(root: Path) -> Set[str]:
    names = {p.stem for p in root.glob("*.py")}
    for entry in root.iterdir():
        if entry.is_dir() and (entry / "__init__.py").is_file():
            names.add(entry.name)
    tests_dir = root / "tests"
    if tests_dir.is_dir():
        names.add("tests")
        names.update(p.stem for p in tests_dir.glob("*.py"))
    return names


def _is_stdlib_module(name: str) -> bool:
    if name in sys.builtin_module_names:
        return True
    stdlib_names = getattr(sys, "stdlib_module_names", None)
    if stdlib_names is not None:
        return name in stdlib_names
    spec = importlib.util.find_spec(name)
    if spec is None:
        return False
    origin = spec.origin or ""
    if origin in ("built-in", "frozen"):
        return True
    if "site-packages" in origin or "dist-packages" in origin:
        return False
    paths = sysconfig.get_paths()
    stdlib_roots = {Path(paths[k]).resolve() for k in ("stdlib", "platstdlib") if paths.get(k)}
    try:
        resolved = Path(origin).resolve()
    except OSError:
        return False
    return any(str(resolved).startswith(str(r)) for r in stdlib_roots)


def check_python_files(paths: Sequence[Path], root: Path = HERE) -> List[str]:
    """Verify Python syntax compatibility and stdlib-only imports."""
    problems: List[str] = []
    local_names = _local_module_names(root)
    for path in paths:
        rel = str(path.relative_to(root)) if path.is_absolute() else str(path)
        try:
            src = path.read_text(encoding="utf-8")
        except OSError as e:
            problems.append(f"{rel}: cannot read ({e})")
            continue
        try:
            tree = ast.parse(src, filename=rel)
        except SyntaxError as e:
            problems.append(f"{rel}:{e.lineno}: syntax error: {e.msg}")
            continue
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    top = alias.name.split(".")[0]
                    if top not in local_names and not _is_stdlib_module(top):
                        problems.append(f"{rel}:{node.lineno}: non-stdlib import '{top}'")
            elif isinstance(node, ast.ImportFrom):
                if node.level == 0 and node.module:
                    top = node.module.split(".")[0]
                    if top not in local_names and not _is_stdlib_module(top):
                        problems.append(f"{rel}:{node.lineno}: non-stdlib import '{top}'")
    return problems


def check_pinned_python_grammar(paths: Sequence[Path], root: Path = HERE) -> List[str]:
    """When running on a different Python than .python-version, verify every file parses on it."""
    mm = _pinned_major_minor(root)
    if mm is None or sys.version_info[:2] == mm or not paths:
        return []
    target = _find_pinned_python(root)
    if target is None:
        return []
    checker = (
        "import ast, sys; "
        "[ast.parse(open(p, encoding='utf-8').read(), filename=p) for p in sys.argv[1:]]"
    )
    proc = subprocess.run([str(target), "-c", checker, *[str(p) for p in paths]],
                          capture_output=True, text=True)
    if proc.returncode != 0:
        ver = pinned_python_version(root)
        return [f"Python {ver} syntax check failed: {(proc.stderr or proc.stdout).strip()}"]
    return []


def is_web_screen_path(rel_path: str) -> bool:
    """Source of the new page whose words reach the screen (or sit beside them): src/ and index.html."""
    norm = rel_path.replace("\\", "/")
    if is_web_unscanned(norm):
        return False
    if norm == f"{WEB_DIR}/index.html":
        return True
    return norm.startswith(f"{WEB_DIR}/src/") and norm.endswith(WEB_SCREEN_SUFFIXES)


def is_doc_path(rel_path: str) -> bool:
    norm = rel_path.replace("\\", "/")
    if norm in DOC_PATHS:
        return True
    if norm.startswith(f"{WEB_DIR}/") and norm.endswith(".md") and not is_web_unscanned(norm):
        return True
    if is_web_screen_path(norm):
        return True
    if any(norm.startswith(prefix) for prefix in DOC_PREFIXES) and norm.endswith(".md"):
        return True
    return False


def check_em_dashes(rel_paths: Iterable[str], root: Path = HERE) -> List[str]:
    """Project rule: no em dashes in docs or user-facing HTML."""
    problems: List[str] = []
    for rel in rel_paths:
        if not is_doc_path(rel):
            continue
        full = root / rel
        if not full.is_file():
            continue
        try:
            text = full.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        for lineno, line in enumerate(text.splitlines(), 1):
            if "\u2014" in line:
                problems.append(f"{rel}:{lineno}: contains an em dash (use commas, colons, or parentheses)")
    return problems


def _web_install_stale(web: Path) -> bool:
    """True when web/node_modules is missing, or holds other packages than web/package-lock.json
    locks (a long-lived worktree after a lockfile change).

    npm records what it installed in node_modules/.package-lock.json, which is not a copy of the
    lockfile: it has no root "" entry, and leaves out optional packages built for other platforms.
    So packages are compared one by one, and an optional one that is not installed is fine."""
    modules = web / "node_modules"
    if not modules.is_dir():
        return True

    def packages(path: Path) -> Optional[dict]:
        try:
            found = json.loads(path.read_text(encoding="utf-8"))["packages"]
        except (OSError, ValueError, KeyError, TypeError):
            return None
        return found if isinstance(found, dict) else None

    locked = packages(web / "package-lock.json")
    if locked is None:                       # nothing to compare with, and `npm ci` needs a lockfile
        return False
    installed = packages(modules / ".package-lock.json")
    if installed is None:
        return True

    def identity(entry: dict) -> Tuple:
        return tuple(entry.get(field) for field in ("version", "resolved", "integrity", "link"))

    if set(installed) - set(locked):
        return True
    for name, entry in locked.items():
        if not name:
            continue
        if name not in installed:
            if not entry.get("optional"):
                return True
        elif identity(entry) != identity(installed[name]):
            return True
    return False


def web_checks(root: Path = HERE, enabled: bool = True) -> Tuple[str, List[str]]:
    """Run `npm run check` in web/ when it can run. Returns (label, problems); problems is empty
    for a pass and for a skip, and the label says which (it starts "skipped" for a skip).

    It installs first (`npm ci`) when web/node_modules is missing or does not match
    web/package-lock.json, because an unrun or out-of-date check protects nothing; an install that fails (no network, say) is a failure. It skips, rather than
    fails, only when there is no web/ folder or no Node, so it passes in a bare copy with no Node
    on the path.
    """
    label = "web/ checks (types, lint, unit tests, build)"
    if not enabled:
        return f"skipped {label}: CI runs them as steps of their own", []
    web = root / WEB_DIR
    if not (web / "package.json").is_file():
        return f"skipped {label}: no web/ folder", []
    npm = shutil.which("npm")
    node = shutil.which("node")
    if not node or not npm:
        return f"skipped {label}: Node not found", []
    old = _node_too_old(node, root)
    if old:
        return f"{label}: Node is too old", [old]
    if _web_install_stale(web):
        try:
            install = subprocess.run([npm, "ci"], cwd=web, capture_output=True, text=True,
                                     timeout=WEB_INSTALL_SECONDS)
        except subprocess.TimeoutExpired:
            return f"{label}: `npm ci` failed", [f"`npm ci` did not finish in {WEB_INSTALL_SECONDS} seconds (network?)"]
        if install.returncode != 0:
            tail = (install.stdout + install.stderr).strip().splitlines()[-20:]
            return f"{label}: `npm ci` failed", tail
    try:
        proc = subprocess.run([npm, "run", "check"], cwd=web, capture_output=True, text=True,
                              timeout=WEB_CHECK_SECONDS)
    except subprocess.TimeoutExpired:
        return label, [f"`npm run check` did not finish in {WEB_CHECK_SECONDS} seconds"]
    if proc.returncode == 0:
        return label, []
    tail = (proc.stdout + proc.stderr).strip().splitlines()[-40:]
    return label, tail


def _node_too_old(node: str, root: Path = HERE) -> str:
    """A sentence when `node` (the one found on the path) is older than `.node-version`, else "" (also "" when
    either version cannot be read: that is not a reason to stop)."""
    pin = root / ".node-version"
    if not pin.is_file():
        return ""
    wanted = re.match(r"^v?(\d+)\.(\d+)\.(\d+)", pin.read_text(encoding="utf-8").strip())
    try:
        have_text = subprocess.run([node, "--version"], capture_output=True, text=True, timeout=20).stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return ""
    have = re.match(r"^v?(\d+)\.(\d+)\.(\d+)", have_text)
    if not wanted or not have:
        return ""
    if tuple(map(int, have.groups())) < tuple(map(int, wanted.groups())):
        return (f"Node {have_text.lstrip('v')} is older than the pinned {'.'.join(wanted.groups())} "
                f"(.node-version): upgrade it (on a Mac with Homebrew: brew upgrade node)")
    return ""


def lint_checks(root: Path = HERE) -> List[Tuple[str, List[str]]]:
    """Run ruff and actionlint where they are installed. Returns (label, problems) for each, as
    `web_checks` does: a label that starts "skipped" says the tool is not there and how to get it.
    A version other than the pinned one is named in the label and is not a failure by itself."""
    results = [_lint("ruff", ["--version"], ["check", "--no-cache", "."], ".ruff-version",
                     "pipx install ruff=={}", root)]
    workflows = sorted(p.relative_to(root).as_posix() for p in (root / ".github" / "workflows").glob("*.y*ml"))
    if workflows:
        results.append(_lint("actionlint", ["-version"], workflows, ".actionlint-version",
                             "brew install actionlint, for CI's {} or newer", root))
    return results


def _lint(tool: str, version_args: List[str], run_args: List[str], pin_file: str, install: str,
          root: Path) -> Tuple[str, List[str]]:
    words = (root / pin_file).read_text(encoding="utf-8").split() if (root / pin_file).is_file() else []
    pinned = words[0] if words else ""
    path = shutil.which(tool)
    if not path:
        return f"skipped {tool}: not installed ({install.format(pinned)}); CI runs it", []
    try:
        said = subprocess.run([path, *version_args], capture_output=True, text=True, timeout=LINT_SECONDS).stdout
        found = re.search(r"\d+\.\d+\.\d+", said)
        proc = subprocess.run([path, *run_args], cwd=root, capture_output=True, text=True, timeout=LINT_SECONDS)
    except (OSError, subprocess.TimeoutExpired) as e:
        return tool, [f"could not run: {e}"]
    label = tool
    if found and pinned and found.group(0) != pinned:
        label = f"{tool} {found.group(0)} here, CI runs {pinned} ({pin_file})"
    if proc.returncode == 0:
        return label, []
    return label, (proc.stdout + proc.stderr).strip().splitlines()[-40:]


def _preferred_python(choice: str = "auto") -> str:
    if choice == "current":
        return sys.executable
    mm = _pinned_major_minor(HERE)
    if mm is not None and sys.version_info[:2] == mm:
        return sys.executable
    target = _find_pinned_python(HERE)
    if target is not None:
        return str(target)
    return sys.executable


@contextlib.contextmanager
def check_turn(folder: Optional[Path], at_once: int = CHECKS_AT_ONCE, wait: float = TURN_SECONDS, pause: float = 1.0) -> Iterator[bool]:
    """Hold one of the turns that all worktrees share. `folder` is git's common folder, or None in a bare copy (no
    waiting there). Yields whether it got one: after `wait` seconds it goes on without.

    A turn is a lock on a file, which the system lets go when the process ends, however it ends."""
    held: Optional[IO[str]] = None
    began = time.monotonic()
    said = False
    try:
        while folder is not None:
            for number in range(at_once):
                try:
                    handle = open(folder / f"onair-check-{number}.lock", "a", encoding="utf-8")
                except OSError:                # a folder that cannot be written to is no reason not to check
                    folder = None
                    break
                try:
                    fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
                except OSError:
                    handle.close()
                    continue
                held = handle
                break
            if held or folder is None:
                break
            if time.monotonic() - began >= wait:
                print(f"[WAIT] No turn after {wait:.0f} seconds: going on without one", flush=True)
                break
            if not said:
                said = True
                print(f"[WAIT] {at_once} other checks are running on this Mac: waiting for a turn", flush=True)
            time.sleep(pause)
        yield held is not None
    finally:
        if held:
            held.close()


def _common_git_dir(root: Path = HERE) -> Optional[Path]:
    """The .git folder that all worktrees share, or None in a bare copy."""
    if not (root / ".git").exists():
        return None
    said = _git("rev-parse", "--git-common-dir", cwd=root)
    return (root / said.stdout.strip()).resolve() if said.returncode == 0 and said.stdout.strip() else None


def run_check(python_choice: str = "auto", skip_tests: bool = False, skip_web: bool = False) -> int:
    """Run all fast verification checks (offline once web/ is installed)."""
    files = repo_files(HERE)
    py_files = [HERE / f for f in files if is_stdlib_python_path(f) and (HERE / f).is_file()]
    failures = 0

    def report(label: str, problems: List[str]) -> None:
        nonlocal failures
        if problems:
            failures += 1
            print(f"[FAIL] {label}")
            for line in problems:
                print(f"       {line}")
        else:
            print(f"[ OK ] {label}")

    pinned = pinned_python_version(HERE) or "3"
    py_problems = check_python_files(py_files, HERE) + check_pinned_python_grammar(py_files, HERE)
    report(f"Python {pinned} syntax & stdlib-only imports ({len(py_files)} files)", py_problems)

    changelog_problems = release.all_problems(
        (HERE / "CHANGELOG.md").read_text(encoding="utf-8"),
        HERE / "changelog.d",
    )
    report("CHANGELOG.md & changelog.d/ format", changelog_problems)

    dash_problems = check_em_dashes(files, HERE)
    report("Docs & UI em-dash check (including web/src)", dash_problems)

    secret_problems = scan_secrets(staged=False, root=HERE)
    report("Secret & forbidden-file scan", secret_problems)

    def report_or_skip(label: str, problems: List[str]) -> None:
        if label.startswith("skipped"):
            print(f"[SKIP] {label.removeprefix('skipped ')} (skipped)")
        else:
            report(label, problems)

    for label, problems in lint_checks(HERE):
        report_or_skip(label, problems)

    if skip_tests and skip_web:
        report_or_skip(*web_checks(HERE, enabled=False))
        return 1 if failures else 0

    with check_turn(_common_git_dir(HERE)):
        report_or_skip(*web_checks(HERE, enabled=not skip_web))

        if not skip_tests:
            py = _preferred_python(python_choice)
            ver = subprocess.run([py, "-c", "import sys; print('.'.join(map(str, sys.version_info[:3])))"],
                                 capture_output=True, text=True).stdout.strip()
            # runtests.py: the same tests as `unittest discover tests`, one process per test file.
            # The hosted site's tests run here too, and not in the Mac's preflight, which runs none of its code.
            proc = subprocess.run([py, str(HERE / "runtests.py"), "--also", HOSTED_TESTS],
                                  cwd=HERE, capture_output=True, text=True)
            if proc.returncode == 0:
                summary = [line for line in (proc.stdout or proc.stderr).splitlines() if line.startswith("Ran ")]
                detail = summary[-1] if summary else "passed"
                print(f"[ OK ] Offline tests on Python {ver} ({detail})")
            else:
                failures += 1
                print(f"[FAIL] Offline tests on Python {ver}")
                tail = (proc.stdout or proc.stderr).strip().splitlines()[-40:]
                for line in tail:
                    print(f"       {line}")

    return 1 if failures else 0


def run_pre_commit() -> int:
    """Fast staged-only check meant to run inside .git/hooks/pre-commit."""
    files = staged_files(HERE)
    if not files:
        return 0
    problems: List[str] = []
    problems.extend(scan_secrets(staged=True, root=HERE))

    py_files = [HERE / f for f in files if is_stdlib_python_path(f) and (HERE / f).is_file()]
    problems.extend(check_python_files(py_files, HERE))
    problems.extend(check_pinned_python_grammar(py_files, HERE))

    if "CHANGELOG.md" in files:
        blob = _git("show", ":CHANGELOG.md", cwd=HERE)
        if blob.returncode == 0:
            problems.extend(f"CHANGELOG.md: {p}" for p in release.problems(blob.stdout))
    for rel in files:
        norm = rel.replace("\\", "/")
        if not norm.startswith("changelog.d/"):
            continue
        name = norm.split("/", 1)[1]
        if "/" in name:
            problems.append(f"{norm}: unexpected subdirectory; place .md fragments directly in changelog.d/")
            continue
        if release._is_ignored_fragment_name(name):
            continue
        if not name.endswith(".md"):
            problems.append(f"{norm}: fragments must end in .md")
            continue
        blob = _git("show", f":{norm}", cwd=HERE)
        if blob.returncode == 0:
            problems.extend(f"changelog.d/{p}" for p in release.fragment_problems(blob.stdout, name))
    problems.extend(check_em_dashes(files, HERE))

    if problems:
        print("Pre-commit check blocked this commit:")
        for line in problems:
            print(f"  - {line}")
        return 1
    return 0


def parse_worktrees(porcelain: str) -> List[Dict[str, str]]:
    """Parse `git worktree list --porcelain` into dicts."""
    items: List[Dict[str, str]] = []
    current: Dict[str, str] = {}
    for raw in porcelain.splitlines() + [""]:
        line = raw.strip()
        if not line:
            if current:
                items.append(current)
                current = {}
            continue
        if " " in line:
            key, value = line.split(" ", 1)
            current[key] = value
        else:
            current[line] = "true"
    return items


def folders_in_use() -> Optional[Set[Path]]:
    """Every folder that a running program of this user stands in, or None when that cannot be found out."""
    try:
        said = subprocess.run(["lsof", "-w", "-a", "-d", "cwd", "-Fn"], capture_output=True, text=True, timeout=30).stdout
    except (OSError, subprocess.TimeoutExpired):
        return None
    # Its exit code says nothing: it is 1 when any one program could not be read. This one at least is always there.
    return {Path(line[1:]).resolve() for line in said.splitlines() if line.startswith("n/")} or None


def _worked_in(worktree: Path, in_use: Optional[Set[Path]], now: float) -> str:
    """Why this worktree may still be somebody's: "in use", "recent" or "unknown". "" when it looks left behind.

    A session that has just begun is clean and has nothing that main lacks, exactly like one that is finished."""
    if in_use is None:
        return "unknown"
    if any(folder == worktree or worktree in folder.parents for folder in in_use):
        return "in use"
    # What git writes when a worktree is made, and at a commit, a merge or a switch of branch. Those that the
    # Claude app makes have no log of HEAD until something is committed there.
    where = Path(_git("rev-parse", "--absolute-git-dir", cwd=worktree).stdout.strip())
    written = [path.stat().st_mtime for path in (where / name for name in GIT_WRITES) if path.is_file()]
    if not written:
        return "unknown"
    return "recent" if now - max(written) < IDLE_HOURS * 3600 else ""


def run_worktrees(prune: bool = False) -> int:
    """List git worktrees, and optionally remove the clean, merged ones that nobody works in."""
    raw = _git("worktree", "list", "--porcelain", check=True).stdout
    entries = parse_worktrees(raw)
    if not entries:
        print("No git worktrees found.")
        return 0

    main_path = Path(entries[0]["worktree"]).resolve()
    removed = 0
    in_use, now = folders_in_use(), time.time()
    for idx, entry in enumerate(entries):
        wt_path = Path(entry["worktree"]).resolve()
        branch = entry.get("branch", "").replace("refs/heads/", "") or "(detached)"
        head = entry.get("HEAD", "")[:7]
        role = "main" if idx == 0 else "worktree"

        if not wt_path.exists():
            print(f"{role:<8}  {head}  {branch:<36}  MISSING  {wt_path}")
            continue

        busy = _worked_in(wt_path, in_use, now) if idx > 0 else ""      # before `git status`, which may write the index
        dirty = bool(_git("status", "--porcelain", cwd=wt_path).stdout.strip())
        merged = False
        if idx > 0 and entry.get("HEAD"):
            merged = _git("merge-base", "--is-ancestor", entry["HEAD"], "main", cwd=main_path).returncode == 0

        state = "dirty" if dirty else "clean"
        merge_note = "primary" if idx == 0 else ("merged" if merged else "unmerged")
        print(f"{role:<8}  {head}  {branch:<36}  {state:<5}  {merge_note:<8}  {busy or '-':<7}  {wt_path}")

        if prune and idx > 0 and not dirty and merged and not busy:
            rm = _git("worktree", "remove", str(wt_path), cwd=main_path)
            if rm.returncode == 0:
                removed += 1
                print(f"          -> removed merged worktree {wt_path.name}")
                if branch not in ("(detached)", "main"):
                    br = _git("branch", "-d", branch, cwd=main_path)
                    if br.returncode == 0:
                        print(f"          -> deleted merged branch {branch}")
            else:
                print(f"          -> could not remove: {(rm.stderr or rm.stdout).strip()}")

    if prune:
        _git("worktree", "prune", cwd=main_path)
        if removed == 0:
            print("Nothing to prune (only clean worktrees merged into main are removed, and none that is in use, "
                  f"or had a commit or a new branch in the last {IDLE_HOURS} hours).")
    return 0


def pre_commit_hook_script() -> str:
    mm = _pinned_major_minor(HERE)
    suffix = f"{mm[0]}.{mm[1]}" if mm else "3"
    return f"""#!/bin/sh
{HOOK_MARK}
# Blocks committing secrets, forbidden local files, syntax errors, and em dashes in docs.
TOP="$(git rev-parse --show-toplevel 2>/dev/null)" || exit 0
[ -f "$TOP/dev.py" ] || exit 0
PY="/opt/homebrew/bin/python{suffix}"
[ -x "$PY" ] || PY="/usr/local/bin/python{suffix}"
[ -x "$PY" ] || PY="python3"
exec "$PY" "$TOP/dev.py" pre-commit
"""


def run_hooks(uninstall: bool = False) -> int:
    common = Path(_git("rev-parse", "--git-common-dir", check=True).stdout.strip())
    hooks_dir = (common if common.is_absolute() else HERE / common) / "hooks"
    hooks_dir.mkdir(parents=True, exist_ok=True)
    path = hooks_dir / HOOK_NAME

    if uninstall:
        if path.exists() and HOOK_MARK in path.read_text(encoding="utf-8"):
            path.unlink()
            print(f"Removed {path}")
        else:
            print("No dev.py pre-commit hook installed.")
        return 0

    if path.exists() and HOOK_MARK not in path.read_text(encoding="utf-8"):
        print(f"Left alone, not ours: {path}")
        return 1
    path.write_text(pre_commit_hook_script(), encoding="utf-8")
    path.chmod(0o755)
    print(f"Installed pre-commit safety hook: {path}")
    print("Runs in every worktree. Leaves service.py deploy hooks untouched.")
    return 0


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="wiim-radio developer and agent guardrails.")
    sub = parser.add_subparsers(dest="command")

    p_check = sub.add_parser("check", help="run all fast checks (offline once web/ is installed)")
    p_check.add_argument("--python", choices=["auto", "current"], default="auto",
                         help="which Python runs tests (default: pinned Python from .python-version if present)")
    p_check.add_argument("--no-tests", action="store_true", help="skip unittest discovery")
    p_check.add_argument("--no-web", action="store_true",
                         help="skip the web/ checks (CI runs them as steps of their own)")

    p_sec = sub.add_parser("secrets", help="scan for secrets and forbidden local files")
    p_sec.add_argument("--staged", action="store_true", help="scan staged changes only")

    sub.add_parser("pre-commit", help="fast staged-only check for git pre-commit hook")

    p_wt = sub.add_parser("worktrees", help="list or prune merged git worktrees")
    p_wt.add_argument("--prune", action="store_true", help="remove clean, merged worktrees that nobody works in")

    p_hooks = sub.add_parser("hooks", help="install or remove the pre-commit safety hook")
    p_hooks.add_argument("--uninstall", action="store_true", help="remove the pre-commit hook")

    args = parser.parse_args(argv)
    if not args.command:
        parser.print_help()
        return 0
    if args.command == "check":
        return run_check(python_choice=args.python, skip_tests=args.no_tests, skip_web=args.no_web)
    if args.command == "secrets":
        findings = scan_secrets(staged=args.staged, root=HERE)
        for line in findings:
            print(f"SECRET/FORBIDDEN: {line}")
        if not findings:
            scope = "staged changes" if args.staged else "tracked files"
            print(f"No secrets or forbidden files found in {scope}.")
        return 1 if findings else 0
    if args.command == "pre-commit":
        return run_pre_commit()
    if args.command == "worktrees":
        return run_worktrees(prune=args.prune)
    if args.command == "hooks":
        return run_hooks(uninstall=args.uninstall)
    return 0


if __name__ == "__main__":
    sys.exit(main())
