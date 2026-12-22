"""The radio's HTTP API, behind a Lambda Function URL.

A stub until #92: every request is answered 501.
"""
import json


def handler(event, context) -> dict:
    return {"statusCode": 501, "headers": {"content-type": "application/json", "cache-control": "no-store"},
            "body": json.dumps({"error": "Not built yet"})}
