"""The command that prints the listener totals (#270), with a stand-in for the `aws` command."""
import contextlib
import io
import json
import subprocess
import unittest
from datetime import datetime, timedelta, timezone

from hosted import deploy, store, totals

HERE = timezone(timedelta(hours=-6))
NOW = datetime(2026, 12, 24, 20, 0, tzinfo=HERE).timestamp()      # already the 25th in UTC


def ago(**time) -> float:
    return NOW - timedelta(**time).total_seconds()


class Aws:
    """Answers `aws` from a memory table, in DynamoDB's own words."""

    def __init__(self, table, stacks=(deploy.FIRST, deploy.SITE)):
        self.table, self.stacks, self.asked = table, stacks, []

    def __call__(self, command, **how):
        args = command[command.index("--no-cli-pager") + 1:]
        self.asked.append(args[:2])
        option = lambda name: args[args.index(name) + 1]  # noqa: E731
        if args[0] == "sts":
            answer = {"Account": "123456781234", "Arn": "arn:aws:iam::123456781234:user/someone"}
        elif args[0] == "cloudformation":
            name = option("--stack-name")
            if name not in self.stacks:
                return subprocess.CompletedProcess(command, 1, "", f"Stack with id {name} does not exist")
            outputs = {"Bucket": "b", "TableName": "the-table"}
            answer = {"Stacks": [{"StackStatus": "CREATE_COMPLETE",
                                  "Outputs": [{"OutputKey": k, "OutputValue": v} for k, v in outputs.items()]}]}
        else:
            assert args[:2] == ["dynamodb", "query"] and option("--table-name") == "the-table", args
            pk = json.loads(option("--expression-attribute-values"))[":pk"]["S"]
            answer = {"Items": [{"sk": {"S": item["sk"]}, "expires": {"N": str(item["expires"])},
                                 **({"data": {"S": item["data"]}} if item["data"].startswith("{") else
                                    {"used": {"N": item["data"]}})} for item in self.table.query(pk)]}
        return subprocess.CompletedProcess(command, 0, json.dumps(answer), "")


class Totals(unittest.TestCase):
    def setUp(self):
        self.table = store.MemoryTable()
        self.store = store.Store(self.table, lambda: NOW)

    def run_it(self, *args, **more):
        self.aws = Aws(self.table, **more)
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = totals.main(args, deploy.Deploy(run=self.aws, say=lambda *a: None), lambda: NOW, HERE)
        return code, out.getvalue(), err.getvalue()

    def fill(self):
        for _ in range(3):
            self.store.tally(ago(hours=1), "plays#KEXP")            # the 25th in UTC, and the 24th here
        self.store.tally(ago(hours=4), "plays#WFUV")
        self.store.tally(ago(hours=1), "long#180")
        self.store.tally(ago(minutes=20), "long#1800")
        self.store.put_crowd(ago(hours=1), {"looks": 15, "all": [30, 4], "stations": {"KEXP": [30, 4]}})
        self.store.put_crowd(ago(hours=4), {"looks": 15, "all": [15, 1], "stations": {"WFUV": [15, 1]}})
        self.store.tally(ago(days=1), "plays#KEXP")
        self.store.tally(ago(days=1), "long#180")
        self.store.put_crowd(ago(days=1), {"looks": 10, "all": [2, 2], "stations": {"KEXP": [2, 2]}})
        self.store.tally(ago(days=9), "plays#KEXP")

    def test_the_days_are_the_ones_here_and_the_sums_are_right(self):
        self.fill()
        code, out, err = self.run_it()
        self.assertEqual((code, err), (0, ""))
        rows = [line.split() for line in out.splitlines() if line]
        self.assertEqual(rows[1:4], [["Wed", "23", "Dec", "1", "1", "0", "0", "2", "0.2"],
                                     ["Thu", "24", "Dec", "4", "1", "1", "0", "4", "1.5"],
                                     ["Together", "5", "2", "1", "0", "4", "1.2"]])
        self.assertEqual(rows[5:7], [["KEXP", "4", "4", "0.8"], ["WFUV", "1", "1", "0.4"]])
        self.assertIn("Past 3 minutes: 2. Past 30 minutes: 1. Past 2 hours: 0. Goal: about 10.", out)

    def test_more_days_and_none(self):
        self.assertIn("Nothing has been counted", self.run_it()[1])
        self.fill()
        self.assertIn("Tue 15 Dec", self.run_it("--days", "10")[1])
        self.assertNotIn("Wed 23 Dec", self.run_it("--days", "1")[1])

    def test_it_only_reads(self):
        self.fill()
        self.run_it()
        self.assertEqual({tuple(asked) for asked in self.aws.asked},
                         {("sts", "get-caller-identity"), ("cloudformation", "describe-stacks"), ("dynamodb", "query")})

    def test_the_wrong_account_or_no_site_is_said_plainly(self):
        code, _, err = self.run_it(stacks=())
        self.assertEqual((code, "no onair-first stack" in err), (1, True))
        code, _, err = self.run_it(stacks=(deploy.FIRST,))
        self.assertEqual((code, "not on AWS yet" in err), (1, True))


if __name__ == "__main__":
    unittest.main()
