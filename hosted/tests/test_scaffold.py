"""The bundle, the template and the rules of the folder."""
import ast
import importlib
import re
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

from hosted import package

ROOT = Path(__file__).resolve().parents[2]
TEMPLATE = (ROOT / "hosted" / "template.yaml").read_text(encoding="utf-8")


class Bundle(unittest.TestCase):
    def test_the_bundle_imports_by_itself_without_house_tests_or_boto3(self):
        with tempfile.TemporaryDirectory() as out:
            packed = package.build(Path(out))
            with zipfile.ZipFile(packed) as archive:
                names = archive.namelist()
                archive.extractall(Path(out) / "unzipped")
            self.assertEqual(names, [*package.sources(), package.VERSION])
            self.assertIn("onair/live.py", names)
            self.assertIn("hosted/store.py", names)
            self.assertEqual([n for n in names if n.startswith(("house/", "hosted/tests/"))], [])
            modules = [n[:-3].replace("/", ".").removesuffix(".__init__") for n in names if n.endswith(".py")]
            # -I and -S: neither the repository nor anything installed is on the path
            code = (f"import sys, importlib; sys.path.insert(0, '.'); "
                    f"[importlib.import_module(m) for m in {modules!r}]; "
                    f"assert not {{'house', 'boto3'}} & set(sys.modules)")
            for folder in ("unzipped", "bundle"):
                done = subprocess.run([sys.executable, "-I", "-S", "-c", code], cwd=Path(out) / folder,
                                      capture_output=True, text=True)
                self.assertEqual(done.returncode, 0, done.stderr)

    def test_the_poller_s_own_bundle_runs_both_its_handlers_and_has_no_version(self):
        with tempfile.TemporaryDirectory() as out:
            with zipfile.ZipFile(package.build(Path(out)).with_name(package.POLLER_ZIP)) as archive:
                names = archive.namelist()
                archive.extractall(Path(out) / "unzipped")
            self.assertEqual(names, package.poller_sources())
            self.assertEqual({*package.sources()} - {*names}, {"hosted/api.py", "hosted/auth.py"})
            code = "import sys; sys.path.insert(0, '.'); from hosted import poller; poller.handler, poller.refresh_guide"
            done = subprocess.run([sys.executable, "-I", "-S", "-c", code], cwd=Path(out) / "unzipped", capture_output=True, text=True)
            self.assertEqual(done.returncode, 0, done.stderr)

    def test_the_poller_s_name_changes_with_its_own_files_and_nothing_else(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for rel in ("onair/live.py", "hosted/poller.py", "hosted/api.py", "hosted/template.yaml", "CHANGELOG.md", "web/src/a.ts"):
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text("1")
            first = package.poller_key(root)
            self.assertRegex(first, r"^poller-[0-9a-f]{16}\.zip$")
            for rel, same in (("hosted/api.py", True), ("hosted/template.yaml", True), ("CHANGELOG.md", True), ("web/src/a.ts", True),
                              ("hosted/poller.py", False), ("onair/live.py", False)):
                before = package.poller_key(root)
                (root / rel).write_text("2")
                self.assertEqual(package.poller_key(root) == before, same, rel)

    def test_the_version_is_the_change_log_beside_the_code_and_the_commit_where_there_is_one(self):
        with tempfile.TemporaryDirectory() as bare:
            self.assertEqual(package.version(Path(bare)), {})
            (Path(bare) / "CHANGELOG.md").write_text((ROOT / "CHANGELOG.md").read_text(encoding="utf-8"), encoding="utf-8")
            found = package.version(Path(bare))
            self.assertEqual(sorted(found), ["date", "name", "title"])
            self.assertRegex(found["name"], r"^v\d+$")

    def test_hosted_never_imports_house_and_boto3_only_inside_a_function(self):
        for path in (ROOT / "hosted").glob("*.py"):
            tree = ast.parse(path.read_text(encoding="utf-8"))
            for node in ast.walk(tree):
                if isinstance(node, (ast.Import, ast.ImportFrom)):
                    names = [a.name for a in node.names] if isinstance(node, ast.Import) else [node.module or ""]
                    tops = {name.split(".")[0] for name in names}
                    self.assertNotIn("house", tops, path.name)
                    if "boto3" in tops:
                        self.assertNotIn(node, tree.body, path.name)


class Template(unittest.TestCase):
    """Read as text: the standard library has no YAML."""

    def test_capacity_is_provisioned_inside_the_free_tier(self):
        self.assertIn("BillingMode: PROVISIONED", TEMPLATE)
        for unit in ("ReadCapacityUnits", "WriteCapacityUnits"):
            found = [int(n) for n in re.findall(rf"{unit}: (\d+)", TEMPLATE)]
            self.assertTrue(found and sum(found) <= 25, (unit, found))
        self.assertRegex(TEMPLATE, r"AttributeName: expires\s+Enabled: true")

    def test_every_handler_exists_and_every_function_has_its_log_group(self):
        handlers = re.findall(r"Handler: (\S+)", TEMPLATE)
        self.assertEqual(len(handlers), 3)
        for handler in handlers:
            module, name = handler.rsplit(".", 1)
            self.assertTrue(callable(getattr(importlib.import_module(module), name)), handler)
        self.assertEqual(re.findall(r"Handler: (\S+)\n      CodeUri:.*\n        Bucket: !Ref BundleBucket\n        Key: !Ref PollerKey\n", TEMPLATE),
                         ["hosted.poller.handler", "hosted.poller.refresh_guide"])      # and the API has the other bundle
        self.assertEqual(TEMPLATE.count("Type: AWS::Logs::LogGroup"), len(handlers))

    def test_the_secrets_are_never_shown_and_have_no_default(self):
        for name, setting in (("ProxySecret", "PROXY_SECRET"), ("PasswordHash", "PASSWORD_HASH"), ("CookieKey", "COOKIE_KEY")):
            block = re.search(rf"\n  {name}:.*\n((?:    .*\n)+)", TEMPLATE).group(1)
            self.assertIn("NoEcho: true", block, name)
            self.assertNotIn("Default", block, name)
            self.assertIn(f"{setting}: !Ref {name}\n", TEMPLATE)

    def test_the_runtime_is_the_pinned_python(self):
        pinned = (ROOT / ".python-version").read_text(encoding="utf-8").strip()
        self.assertIn(f"Runtime: python{pinned.rsplit('.', 1)[0]} ", TEMPLATE)


if __name__ == "__main__":
    unittest.main()
