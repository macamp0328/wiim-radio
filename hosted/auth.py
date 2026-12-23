"""Who may use the hosted site: one password that everyone shares (#93), later Google Sign-In (#95).

    python3 -m hosted.auth password      ask for a password, print what PASSWORD_HASH should be
    python3 -m hosted.auth key           print a new COOKIE_KEY

**What is kept.** Never the password: only a salted scrypt hash of it, and a key that signs cookies.
Both are settings of the API function (template.yaml). Without either, or with one that makes no
sense, `Gate.ready` is false and api.py refuses everyone.

**The door** (#280). With the setting DOOR on exactly `open`, everyone is let in without the password. Missing,
misspelt or anything else means that the password is wanted. The other two settings are needed in either case, so an
open door lets nobody into a site that is not set up, and shutting it brings the same password and sessions back.

**The cookie** is `<when it runs out>.<signature>`. The signing key is made from COOKIE_KEY and
PASSWORD_HASH together, so a new password (or the same one hashed again) ends every session there is.
Nothing about a session is stored, so logging out clears the cookie of that browser and no other.

**Guessing.** Wrong passwords are counted in the table, which every instance shares, in windows of
WINDOW seconds: TRIES from one address, and TRIES_BY_ALL from everyone together, against someone with
many addresses. A try is taken before the password is looked at and handed back if it was right, so
tries sent at the same moment cannot slip past the count. A listener who is already in is never
asked, whatever the counts say. The address (from the proxy) is stored only as a keyed hash that is
different in every window, and logged nowhere. The listener counts use the same kind of name, and never the
same one (listeners.py).
"""
import base64
import hashlib
import hmac
import ipaddress
import re
import secrets
import sys
import time
import unicodedata
from typing import Any, Callable, Dict, List, Mapping, Optional, Tuple

from hosted import store as storage

COOKIE = "__Host-onair"         # browsers keep that prefix to Secure cookies of this very host
SESSION_SECONDS = 30 * 24 * 3600
WINDOW = 15 * 60
TRIES = 10
TRIES_BY_ALL = 200
OPEN = "open"                   # the one word that opens the door
MIN_KEY = 32                    # characters of COOKIE_KEY
MIN_PASSWORD = 12               # characters, asked of a new one
MAX_PASSWORD = 200

# scrypt's cost: 2**15 * 8 * 128 bytes is 32 MB, of the function's 256. It takes 0.05 s on Miles's
# Mac; a 256 MB function has about a seventh of a processor, so expect most of a second there.
LOG_N, R, P = 15, 8, 1
# what a stored hash may ask for: no more than 64 MB, so that a mistyped setting cannot kill the function
_HASH = re.compile(r"scrypt:(1[4-6]):(8):([1-4]):([A-Za-z0-9_-]{22,}):([A-Za-z0-9_-]{43})")


class WrongPassword(Exception):
    pass


class TooManyTries(Exception):
    pass


def _text(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _bytes(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _plain(password: str) -> bytes:
    """The password as typed on any keyboard: one way to write an accent, no space at the ends."""
    return unicodedata.normalize("NFKC", password).strip().encode("utf-8", "replace")


def _scrypt(password: str, salt: bytes, log_n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(_plain(password), salt=salt, n=2 ** log_n, r=r, p=p, dklen=32, maxmem=80 * 2 ** 20)


def hash_password(password: str, log_n: int = LOG_N) -> str:
    """`scrypt:<log2 of n>:<r>:<p>:<salt>:<hash>`: no character that a shell reads as its own."""
    salt = secrets.token_bytes(16)
    return f"scrypt:{log_n}:{R}:{P}:{_text(salt)}:{_text(_scrypt(password, salt, log_n, R, P))}"


class Gate:
    """The shared password. api.py asks `ready`, then `lets_in`, and hands it the /api/auth routes."""

    def __init__(self, store: storage.Store, password_hash: str = "", cookie_key: str = "",
                 clock: Callable[[], float] = time.time, door: str = ""):
        self.store, self.clock = store, clock
        self._hash = _HASH.fullmatch((password_hash or "").strip())
        key = (cookie_key or "").strip()
        self.ready = bool(self._hash) and len(key) >= MIN_KEY
        self.open = door == OPEN
        self.mode = "open" if self.open else "passphrase"
        self._key = hmac.digest(key.encode("utf-8"), (password_hash or "").strip().encode("utf-8"), "sha256")
        self._used_up: Dict[str, int] = {}      # who has no tries left, and in which window

    # ---- the cookie --------------------------------------------------------------
    def _sign(self, purpose: str, text: str) -> str:
        return _text(hmac.digest(self._key, f"{purpose}|{text}".encode("utf-8"), "sha256"))

    def _set_cookie(self, value: str, seconds: int) -> str:
        return f"{COOKIE}={value}; Path=/; Max-Age={seconds}; HttpOnly; Secure; SameSite=Lax"

    def lets_in(self, cookies: Mapping[str, List[str]]) -> bool:
        return self.ready and (self.open or any(self._good(value) for value in cookies.get(COOKIE, ())))

    def _good(self, value: str) -> bool:
        expires, _, signature = value.partition(".")
        if not re.fullmatch(r"[0-9]{1,12}", expires):
            return False
        right = self._sign("session", expires)
        return (hmac.compare_digest(signature.encode("utf-8", "replace"), right.encode("ascii"))
                and int(expires) > self.clock())

    def logout(self) -> str:
        """The Set-Cookie that ends this browser's session."""
        return self._set_cookie("", 0)

    # ---- the password ------------------------------------------------------------
    def login(self, password: Any, address: str) -> str:
        """The Set-Cookie of a new session. Raises WrongPassword or TooManyTries."""
        if not isinstance(password, str) or not 0 < len(password) <= MAX_PASSWORD:
            raise WrongPassword         # it cannot be right, so nothing was learned and none is counted
        window = int(self.clock() // WINDOW)
        mine, everyone = f"login#{self._who(address, window)}", "login"
        # everyone's first, if it is known to be used up: asking for `mine` would cost two writes
        if self._used_up.get(everyone) == window or not self._take(mine, window, TRIES):
            raise TooManyTries
        if not self._take(everyone, window, TRIES_BY_ALL):
            self.store.give_back(mine, str(window))
            raise TooManyTries
        if not self._right(password):
            raise WrongPassword
        for what in (mine, everyone):
            self.store.give_back(what, str(window))
        expires = str(int(self.clock()) + SESSION_SECONDS)
        return self._set_cookie(f"{expires}.{self._sign('session', expires)}", SESSION_SECONDS)

    def _right(self, password: str) -> bool:
        log_n, r, p, salt, kept = self._hash.groups()
        return hmac.compare_digest(_scrypt(password, _bytes(salt), int(log_n), int(r), int(p)), _bytes(kept))

    def _take(self, what: str, window: int, limit: int) -> bool:
        # Even a refusal costs the table a write, and the poller needs those: a warm instance that has
        # been told no once does not ask again in that window.
        if self._used_up.get(what) == window:
            return False
        if self.store.take(what, str(window), limit):
            return True
        self._used_up = {k: w for k, w in self._used_up.items() if w == window}
        self._used_up[what] = window
        return False

    def _who(self, address: str, window: int) -> str:
        return self.name("address", address, window)

    def name(self, purpose: str, address: str, window: int) -> str:
        """A name for whoever asks that says nothing about them, another one for each purpose and window.
        Everyone the proxy sends no address for has one name between them."""
        try:
            ip: Any = ipaddress.ip_address(address.strip())
        except ValueError:
            network = "unknown"
        else:
            ip = getattr(ip, "ipv4_mapped", None) or ip
            # a home is given 256 or more IPv6 networks of its own, so those count as one
            network = str(ipaddress.ip_network((int(ip), 56), strict=False) if ip.version == 6 else ip)
        return self._sign(purpose, f"{window}|{network}")[:22]


def read_cookies(event: Mapping[str, Any], headers: Mapping[str, str]) -> Dict[str, List[str]]:
    """The cookies of a Function URL event, which has them in a list of their own."""
    found: Dict[str, List[str]] = {}
    for line in [*(event.get("cookies") or ()), headers.get("cookie", "")]:
        for part in str(line).split(";"):
            name, given, value = part.strip().partition("=")
            if given:
                found.setdefault(name, []).append(value)
    return found


# ---- on Miles's own computer ---------------------------------------------------------
def _ask() -> Tuple[Optional[str], str]:
    """A new password, typed twice and never shown, or None and what was wrong with it."""
    import getpass
    if not sys.stdin.isatty():          # getpass would show it, and a pipe means it is written somewhere
        return None, "Run this in a terminal and type the password there."
    first = getpass.getpass("New password for the site (nothing shows as you type): ")
    if not MIN_PASSWORD <= len(first.strip()) <= MAX_PASSWORD:
        return None, f"Use {MIN_PASSWORD} to {MAX_PASSWORD} characters. Four unrelated words are good."
    if getpass.getpass("The same again: ") != first:
        return None, "Those were not the same. Nothing was made."
    return first, ""


def main(argv: Optional[List[str]] = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if args == ["key"]:
        print(secrets.token_urlsafe(48))
        return 0
    if args != ["password"]:
        print("Usage: python3 -m hosted.auth password, or python3 -m hosted.auth key", file=sys.stderr)
        return 2
    password, wrong = _ask()
    if password is None:
        print(wrong, file=sys.stderr)
        return 1
    print(hash_password(password))
    return 0


if __name__ == "__main__":
    sys.exit(main())
