"""The scheduled Lambda functions: the one-minute station poller and the guide refresher.

Stubs until #91. They only say so in the log, so a stack deployed early does not raise every minute.
"""


def handler(event, context) -> dict:
    print("The station poller is not built yet (#91).")
    return {"built": False}


def refresh_guide(event, context) -> dict:
    print("The guide refresher is not built yet (#91).")
    return {"built": False}
