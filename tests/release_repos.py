"""Shared by the tests of Auto Release building the new page: real throwaway git repositories, with a bare
origin, and a fake build. Not a test file itself (its name does not start with test_)."""
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from house import webbuild                  # noqa: E402
from tools import release                   # noqa: E402

CHANGELOG = "# Change log\n\n## v1 (18 Dec 2026): First version\n\n- It exists.\n"


def sealed_env(protocols="file"):
    """The environment with nothing from outside that could send git somewhere else (#348): no system or global config, no
    config passed in by variables (a `url.<base>.insteadOf` turns an address for the stand-in `ssh` into HTTPS to GitHub,
    with the session's own sign-in), and only `protocols` allowed, so HTTPS is refused whatever else is set."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_") or k == "GIT_EXEC_PATH"}
    env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1", GIT_ALLOW_PROTOCOL=protocols)
    return env


def git(cwd, *args):
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    # The tests look into their bare origin from inside it, which a global `safe.bareRepository = explicit`
    # refuses (the review runner has that setting). These repositories are the tests' own, so allow it.
    done = subprocess.run(["git", "-C", str(cwd), "-c", "user.name=Test", "-c", "user.email=t@example.invalid",
                           "-c", "safe.bareRepository=all", *args], capture_output=True, text=True, env=env)
    if done.returncode:
        raise AssertionError(f"git {' '.join(args)}: {done.stderr or done.stdout}")
    return done.stdout.strip()


def make_repo(tmp: Path):
    origin, work = tmp / "origin.git", tmp / "work"
    origin.mkdir()
    git(origin, "init", "--bare", "-b", "main")
    git(tmp, "clone", str(origin), str(work))
    git(work, "checkout", "-B", "main")
    # release.py makes its own commits (`git commit` with no -c flags), so the repository needs an identity of its own:
    # a runner has no global one.
    git(work, "config", "user.name", "Test Bot")
    git(work, "config", "user.email", "test@example.invalid")
    (work / "CHANGELOG.md").write_text(CHANGELOG, encoding="utf-8")
    (work / "changelog.d").mkdir()
    (work / "changelog.d" / "README.md").write_text("# Fragments\n", encoding="utf-8")
    (work / webbuild.FOLDER).mkdir(parents=True)
    (work / webbuild.FOLDER / ".gitkeep").write_text("")
    (work / ".gitignore").write_text("web/dist/\nweb/node_modules/\n", encoding="utf-8")
    (work / "web").mkdir()
    (work / "web" / "app.tsx").write_text("one", encoding="utf-8")
    (work / ".node-version").write_text("24.5.0\n", encoding="utf-8")
    git(work, "add", "-A")
    git(work, "commit", "-m", "Start")
    git(work, "push", "-u", "origin", "main")
    return origin, work


def push_web_change(work, text):
    (work / "web" / "app.tsx").write_text(text, encoding="utf-8")
    git(work, "add", "web")
    git(work, "commit", "-m", f"Merge: {text}")
    git(work, "push", "origin", "main")


def push_fragment(work, name="faster.md"):
    (work / "changelog.d" / name).write_text("# Faster\n\n- Changed: faster.\n", encoding="utf-8")
    git(work, "add", "changelog.d")
    git(work, "commit", "-m", "Merge: a fragment")
    git(work, "push", "origin", "main")


class FakeBuild:
    """Stands in for build_web: installs a one-page build stamped with the source it was made from."""

    def __init__(self, fails=None):
        self.calls, self.fails = 0, fails

    def __call__(self, root):
        self.calls += 1
        if self.fails:
            return self.fails
        dist = root / "web" / "dist"
        dist.mkdir(exist_ok=True)
        (dist / "index.html").write_text(f"<!doctype html><!-- build {self.calls} -->", encoding="utf-8")
        webbuild.install(dist, root / webbuild.FOLDER, webbuild.source_id(release.web_listing(root)), "abc1234")
        return None
