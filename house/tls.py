#!/usr/bin/env python3
"""TLS certificate management for On Air (local HTTPS and supplied certificates).

    python3 -m house.tls status    show certificate mode, expiry, SANs, and CA fingerprint
    python3 -m house.tls init      create the local CA and server certificate if missing
    python3 -m house.tls renew     reissue the server certificate signed by the existing CA

Two ways to serve HTTPS directly from dashboard.py:

  1. Local CA (default on the Mac): creates a local Root CA and a 365-day server
     certificate for onair.local (plus localhost and the Mac's LAN address) in
     certs/ beside config.json. Phones trust the CA once via /https, and leaf
     certificates renew automatically without re-installing the CA.
  2. Supplied certificate files (--tls-cert/--tls-key, or "tls" in config.json):
     uses an existing certificate and private key (for example from Let's Encrypt
     or a hosted environment).

Behind a hosted reverse proxy (Cloud Run, Caddy, Nginx, Fly.io), TLS is handled
by the proxy and dashboard.py runs with --port and --trust-proxy instead (only
enable --trust-proxy when every request passes through a trusted proxy that
overwrites X-Forwarded-* headers, never with direct LAN access).

Standard library only, using the system openssl tool for local CA generation.
The local Root CA carries X.509 nameConstraints restricting it to onair.local,
localhost, and private LAN IP ranges. Private keys are written atomically with
0600 permissions and are never printed or served over HTTP.
"""
import argparse
import base64
import calendar
import contextlib
import hashlib
import ipaddress
import os
import re
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

from onair import config as _config

HERE = Path(__file__).resolve().parent.parent
CA_DAYS = 3650               # 10 years for the local Root CA
LEAF_DAYS = 365              # under Chrome and Apple's 398-day leaf certificate limit
RENEW_BEFORE_DAYS = 30       # renew the leaf certificate automatically a month before expiry
CA_CN = "On Air Local CA"
CA_ORG = "On Air"
OPENSSL_CANDIDATES = ("/usr/bin/openssl", "/opt/homebrew/bin/openssl", "/usr/local/bin/openssl", "/bin/openssl")
PRIVATE_IP_CONSTRAINTS = (
    "127.0.0.0/255.0.0.0",
    "10.0.0.0/255.0.0.0",
    "172.16.0.0/255.240.0.0",
    "192.168.0.0/255.255.0.0",
)
_DNS_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$")


class TLSError(Exception):
    """Raised when TLS certificates cannot be created, verified, or loaded."""


def find_openssl() -> str:
    """Locate an openssl binary on PATH, falling back to standard macOS/Linux locations."""
    found = shutil.which("openssl")
    if found:
        return found
    for candidate in OPENSSL_CANDIDATES:
        if Path(candidate).is_file() and os.access(candidate, os.X_OK):
            return candidate
    raise TLSError("openssl was not found on this machine")


def _run_openssl(args: Sequence[str]) -> subprocess.CompletedProcess:
    binary = find_openssl()
    try:
        proc = subprocess.run([binary, *args], capture_output=True, text=True, timeout=30)
    except (OSError, subprocess.SubprocessError) as e:
        raise TLSError(f"openssl failed: {e}") from e
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()
        raise TLSError(f"openssl {' '.join(args[:2])} failed: {detail[:240]}")
    return proc


def _ensure_dir(folder: Path, mode: int = 0o700) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    with contextlib.suppress(OSError):
        os.chmod(folder, mode)


def _write_atomic(path: Path, data: bytes, mode: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=str(path.parent), prefix=f".{path.name}.", suffix=".tmp")
    try:
        os.fchmod(fd, mode)
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_name, str(path))
        with contextlib.suppress(OSError):
            os.chmod(path, mode)
    except Exception:
        with contextlib.suppress(OSError):
            os.unlink(tmp_name)
        raise


def _valid_dns(name: str) -> Optional[str]:
    cleaned = (name or "").strip().lower().rstrip(".")
    if not cleaned or len(cleaned) > 253 or not _DNS_RE.fullmatch(cleaned):
        return None
    return cleaned


def _valid_ip(addr: str) -> Optional[str]:
    cleaned = (addr or "").strip()
    if not cleaned:
        return None
    try:
        return str(ipaddress.ip_address(cleaned))
    except ValueError:
        return None


def _normalize_sans(hosts: Iterable[str], ips: Iterable[str]) -> Tuple[List[str], List[str]]:
    dns_list: List[str] = []
    seen_dns = set()
    for host in hosts:
        clean = _valid_dns(host)
        if clean and clean not in seen_dns:
            seen_dns.add(clean)
            dns_list.append(clean)
    ip_list: List[str] = []
    seen_ip = set()
    for ip in ips:
        clean = _valid_ip(ip)
        if clean and clean not in seen_ip:
            seen_ip.add(clean)
            ip_list.append(clean)
    return dns_list, ip_list


def _pem_to_der(pem_bytes: bytes) -> bytes:
    lines = [
        line.strip()
        for line in pem_bytes.decode("ascii", errors="ignore").splitlines()
        if line.strip() and not line.strip().startswith("-----")
    ]
    if not lines:
        raise TLSError("certificate PEM is empty")
    try:
        return base64.b64decode("".join(lines), validate=True)
    except ValueError as e:
        raise TLSError(f"invalid certificate PEM: {e}") from e


def cert_fingerprint_sha256(cert_path: Path) -> str:
    """Colon-separated SHA-256 fingerprint of the first certificate in `cert_path`."""
    raw = cert_path.read_bytes()
    match = re.search(
        rb"-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----",
        raw,
    )
    if not match:
        raise TLSError(f"no certificate block found in {cert_path}")
    digest = hashlib.sha256(_pem_to_der(match.group(0))).hexdigest().upper()
    return ":".join(digest[i:i + 2] for i in range(0, len(digest), 2))


def _parse_openssl_date(text: str) -> Optional[float]:
    cleaned = " ".join((text or "").strip().split())
    if not cleaned:
        return None
    for fmt in ("%b %d %H:%M:%S %Y GMT", "%b %d %H:%M:%S %Y %Z"):
        try:
            return float(calendar.timegm(time.strptime(cleaned, fmt)))
        except ValueError:
            continue
    return None


def inspect_cert(cert_path: Path) -> dict:
    """Read public metadata (expiry, subject, SANs, SHA-256 fingerprint) from a PEM certificate."""
    if not cert_path.is_file():
        raise TLSError(f"certificate not found: {cert_path}")
    fingerprint = cert_fingerprint_sha256(cert_path)
    proc = _run_openssl(["x509", "-in", str(cert_path), "-noout", "-enddate", "-subject", "-issuer", "-text"])
    out = proc.stdout
    not_after: Optional[float] = None
    subject = ""
    issuer = ""
    for line in out.splitlines():
        if line.startswith("notAfter="):
            not_after = _parse_openssl_date(line.split("=", 1)[1])
        elif line.startswith("subject="):
            subject = line.split("=", 1)[1].strip()
        elif line.startswith("issuer="):
            issuer = line.split("=", 1)[1].strip()
    dns_names: List[str] = []
    ip_addresses: List[str] = []
    san_match = re.search(r"X509v3 Subject Alternative Name:\s*\n\s*([^\n]+)", out)
    if san_match:
        for entry in san_match.group(1).split(","):
            item = entry.strip()
            if item.startswith("DNS:"):
                val = _valid_dns(item[4:])
                if val and val not in dns_names:
                    dns_names.append(val)
            elif item.startswith("IP Address:"):
                val = _valid_ip(item[len("IP Address:"):])
                if val and val not in ip_addresses:
                    ip_addresses.append(val)
            elif item.startswith("IP:"):
                val = _valid_ip(item[3:])
                if val and val not in ip_addresses:
                    ip_addresses.append(val)
    days_left = ((not_after - time.time()) / 86400.0) if not_after is not None else None
    return {
        "subject": subject,
        "issuer": issuer,
        "not_after": not_after,
        "days_left": round(days_left, 1) if days_left is not None else None,
        "dns_names": dns_names,
        "ip_addresses": ip_addresses,
        "fingerprint": fingerprint,
    }


def _verify_signed_by(cert_path: Path, ca_path: Path) -> bool:
    try:
        binary = find_openssl()
        proc = subprocess.run(
            [binary, "verify", "-CAfile", str(ca_path), str(cert_path)],
            capture_output=True,
            text=True,
            timeout=15,
        )
        return proc.returncode == 0
    except (TLSError, OSError, subprocess.SubprocessError):
        return False


def ensure_local_ca(
    cert_dir: Path,
    hosts: Sequence[str] = ("onair.local", "localhost"),
    force: bool = False,
) -> Tuple[Path, Path]:
    """Ensure the local Root CA (ca.crt and ca.key) exists and is valid.

    Newly created CAs include X.509 nameConstraints limiting them to the local
    hostnames and private/loopback IPv4 ranges so a leaked key cannot sign
    certificates for public websites."""
    _ensure_dir(cert_dir, 0o700)
    ca_crt = cert_dir / "ca.crt"
    ca_key = cert_dir / "ca.key"
    if not force and ca_crt.is_file() and ca_key.is_file():
        try:
            info = inspect_cert(ca_crt)
            if info["days_left"] is not None and info["days_left"] > RENEW_BEFORE_DAYS:
                with contextlib.suppress(OSError):
                    os.chmod(ca_key, 0o600)
                return ca_crt, ca_key
        except TLSError:
            pass

    dns_list, _ = _normalize_sans(hosts, ())
    if not dns_list:
        dns_list = ["onair.local", "localhost"]
    constraints = [f"permitted;DNS:{name}" for name in dns_list] + [
        f"permitted;IP:{cidr}" for cidr in PRIVATE_IP_CONSTRAINTS
    ]

    with tempfile.TemporaryDirectory(prefix="onair-ca-") as tmp:
        tmp_dir = Path(tmp)
        cfg = tmp_dir / "ca.cnf"
        cfg.write_text(
            "[req]\n"
            "distinguished_name = dn\n"
            "x509_extensions = v3_ca\n"
            "prompt = no\n"
            "[dn]\n"
            f"CN = {CA_CN}\n"
            f"O = {CA_ORG}\n"
            "[v3_ca]\n"
            "basicConstraints = critical, CA:TRUE, pathlen:0\n"
            "keyUsage = critical, keyCertSign, cRLSign\n"
            "subjectKeyIdentifier = hash\n"
            f"nameConstraints = critical,{','.join(constraints)}\n",
            encoding="utf-8",
        )
        tmp_key = tmp_dir / "ca.key"
        tmp_crt = tmp_dir / "ca.crt"
        _run_openssl([
            "req", "-x509", "-newkey", "rsa:2048", "-nodes",
            "-keyout", str(tmp_key),
            "-out", str(tmp_crt),
            "-days", str(CA_DAYS),
            "-sha256",
            "-config", str(cfg),
        ])
        _write_atomic(ca_key, tmp_key.read_bytes(), 0o600)
        _write_atomic(ca_crt, tmp_crt.read_bytes(), 0o644)
    return ca_crt, ca_key


def ensure_server_cert(
    cert_dir: Path,
    hosts: Sequence[str] = ("onair.local", "localhost"),
    ips: Sequence[str] = ("127.0.0.1",),
    force: bool = False,
) -> dict:
    """Ensure a valid leaf server certificate signed by the local CA covers `hosts` and `ips`."""
    dns_list, ip_list = _normalize_sans(hosts, ips)
    if not dns_list:
        dns_list = ["localhost"]
    if not ip_list:
        ip_list = ["127.0.0.1"]
    ca_crt, ca_key = ensure_local_ca(cert_dir, hosts=dns_list)

    srv_crt = cert_dir / "server.crt"
    srv_key = cert_dir / "server.key"
    if not force and srv_crt.is_file() and srv_key.is_file():
        try:
            info = inspect_cert(srv_crt)
            has_sans = set(dns_list).issubset(info["dns_names"]) and set(ip_list).issubset(info["ip_addresses"])
            fresh = info["days_left"] is not None and info["days_left"] > RENEW_BEFORE_DAYS
            if has_sans and fresh and _verify_signed_by(srv_crt, ca_crt):
                with contextlib.suppress(OSError):
                    os.chmod(srv_key, 0o600)
                return {
                    "mode": "local_ca",
                    "cert": srv_crt,
                    "key": srv_key,
                    "ca_cert": ca_crt,
                    "info": info,
                    "ca_info": inspect_cert(ca_crt),
                }
        except TLSError:
            pass

    san_items = [f"DNS:{name}" for name in dns_list] + [f"IP:{addr}" for addr in ip_list]
    common_name = dns_list[0]
    with tempfile.TemporaryDirectory(prefix="onair-srv-") as tmp:
        tmp_dir = Path(tmp)
        cfg = tmp_dir / "server.cnf"
        cfg.write_text(
            "[req]\n"
            "distinguished_name = dn\n"
            "prompt = no\n"
            "[dn]\n"
            f"CN = {common_name}\n"
            "[v3_srv]\n"
            "basicConstraints = critical, CA:FALSE\n"
            "keyUsage = critical, digitalSignature, keyEncipherment\n"
            "extendedKeyUsage = serverAuth\n"
            "subjectKeyIdentifier = hash\n"
            "authorityKeyIdentifier = keyid,issuer\n"
            f"subjectAltName = {', '.join(san_items)}\n",
            encoding="utf-8",
        )
        tmp_key = tmp_dir / "server.key"
        tmp_csr = tmp_dir / "server.csr"
        tmp_crt = tmp_dir / "server.crt"
        tmp_srl = tmp_dir / "ca.srl"
        _run_openssl([
            "req", "-new", "-newkey", "rsa:2048", "-nodes",
            "-keyout", str(tmp_key),
            "-out", str(tmp_csr),
            "-config", str(cfg),
        ])
        _run_openssl([
            "x509", "-req",
            "-in", str(tmp_csr),
            "-CA", str(ca_crt),
            "-CAkey", str(ca_key),
            "-CAcreateserial",
            "-CAserial", str(tmp_srl),
            "-out", str(tmp_crt),
            "-days", str(LEAF_DAYS),
            "-sha256",
            "-extfile", str(cfg),
            "-extensions", "v3_srv",
        ])
        _write_atomic(srv_key, tmp_key.read_bytes(), 0o600)
        _write_atomic(srv_crt, tmp_crt.read_bytes(), 0o644)

    return {
        "mode": "local_ca",
        "cert": srv_crt,
        "key": srv_key,
        "ca_cert": ca_crt,
        "info": inspect_cert(srv_crt),
        "ca_info": inspect_cert(ca_crt),
    }


def load_custom_cert(cert_path: Path, key_path: Path) -> dict:
    """Validate and describe a user-supplied TLS certificate and private key."""
    cert = cert_path.expanduser().resolve()
    key = key_path.expanduser().resolve()
    if not cert.is_file():
        raise TLSError(f"TLS certificate not found: {cert}")
    if not key.is_file():
        raise TLSError(f"TLS private key not found: {key}")
    try:
        info = inspect_cert(cert)
    except TLSError:
        info = {"subject": "", "issuer": "", "not_after": None, "days_left": None,
                "dns_names": [], "ip_addresses": [], "fingerprint": ""}
    return {
        "mode": "custom",
        "cert": cert,
        "key": key,
        "ca_cert": None,
        "info": info,
        "ca_info": None,
    }


def build_ssl_context(cert_path: Path, key_path: Path) -> ssl.SSLContext:
    """Create a TLS 1.2+ server SSLContext loaded with `cert_path` and `key_path`."""
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    try:
        ctx.load_cert_chain(certfile=str(cert_path), keyfile=str(key_path))
    except (OSError, ssl.SSLError) as e:
        raise TLSError(f"Could not load TLS certificate/key: {e}") from e
    return ctx


def _resolve_path(raw: str, base: Path) -> Path:
    path = Path(raw).expanduser()
    return path if path.is_absolute() else (base / path)


def resolve_tls(
    data_dir: Path,
    config: Optional[Dict] = None,
    cert_arg: Optional[str] = None,
    key_arg: Optional[str] = None,
    hostname: str = "onair.local",
    lan_ip: str = "",
    disabled: bool = False,
) -> Optional[dict]:
    """Decide which TLS certificate to serve, or None when direct TLS is disabled."""
    if disabled:
        return None
    cfg = config or {}
    if cert_arg or key_arg:
        if not (cert_arg and key_arg):
            raise TLSError("Both --tls-cert and --tls-key are required together")
        return load_custom_cert(_resolve_path(cert_arg, data_dir), _resolve_path(key_arg, data_dir))
    tls_cfg = cfg.get("tls")
    if isinstance(tls_cfg, dict) and (tls_cfg.get("cert") or tls_cfg.get("key")):
        if not (tls_cfg.get("cert") and tls_cfg.get("key")):
            raise TLSError('config.json "tls" needs both "cert" and "key"')
        return load_custom_cert(
            _resolve_path(str(tls_cfg["cert"]), data_dir),
            _resolve_path(str(tls_cfg["key"]), data_dir),
        )
    if cfg.get("https") is False:
        return None
    ips = ["127.0.0.1"] + ([lan_ip] if _valid_ip(lan_ip) else [])
    return ensure_server_cert(data_dir / "certs", hosts=(hostname, "localhost"), ips=ips)


def _lan_address() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("192.0.2.1", 9))
            return sock.getsockname()[0]
    except OSError:
        return ""


def _format_expiry(not_after: Optional[float]) -> str:
    if not_after is None:
        return "unknown"
    return time.strftime("%d %b %Y", time.gmtime(not_after)).lstrip("0")


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="On Air TLS certificate helper.")
    parser.add_argument("action", nargs="?", default="status", choices=("status", "init", "renew"),
                        help="show TLS status, create certs if missing, or reissue the leaf cert")
    parser.add_argument("--data-dir", help="folder holding config.json and certs/")
    parser.add_argument("--host", default="onair.local", help="primary hostname (default: onair.local)")
    args = parser.parse_args(argv)

    data_dir = Path(args.data_dir).expanduser().resolve() if args.data_dir else _config.data_dir(HERE)
    config = _config.read_config(data_dir / "config.json")
    cert_dir = data_dir / "certs"
    lan_ip = _lan_address()
    ips = ["127.0.0.1"] + ([lan_ip] if _valid_ip(lan_ip) else [])

    try:
        if args.action == "init":
            bundle = resolve_tls(data_dir, config, hostname=args.host, lan_ip=lan_ip)
        elif args.action == "renew":
            bundle = ensure_server_cert(cert_dir, hosts=(args.host, "localhost"), ips=ips, force=True)
        else:
            tls_cfg = config.get("tls")
            if isinstance(tls_cfg, dict) and tls_cfg.get("cert") and tls_cfg.get("key"):
                bundle = load_custom_cert(
                    _resolve_path(str(tls_cfg["cert"]), data_dir),
                    _resolve_path(str(tls_cfg["key"]), data_dir),
                )
            elif (cert_dir / "server.crt").is_file() and (cert_dir / "ca.crt").is_file():
                bundle = {
                    "mode": "local_ca",
                    "cert": cert_dir / "server.crt",
                    "key": cert_dir / "server.key",
                    "ca_cert": cert_dir / "ca.crt",
                    "info": inspect_cert(cert_dir / "server.crt"),
                    "ca_info": inspect_cert(cert_dir / "ca.crt"),
                }
            else:
                bundle = None
    except TLSError as e:
        print(f"TLS error: {e}", file=sys.stderr)
        return 1

    if not bundle:
        if config.get("https") is False:
            print('HTTPS: disabled ("https": false in config.json)')
        else:
            print(f"HTTPS: no local certificate yet in {cert_dir} (created automatically when dashboard.py starts)")
        return 0

    info = bundle.get("info") or {}
    ca_info = bundle.get("ca_info") or {}
    print(f"Mode:        {bundle['mode']}")
    print(f"Certificate: {bundle['cert']}")
    print(f"Expires:     {_format_expiry(info.get('not_after'))} ({info.get('days_left')} days left)")
    sans = [f"DNS:{d}" for d in info.get("dns_names", [])] + [f"IP:{i}" for i in info.get("ip_addresses", [])]
    if sans:
        print(f"SANs:        {', '.join(sans)}")
    if bundle.get("ca_cert"):
        print(f"Local CA:    {bundle['ca_cert']}")
    if ca_info.get("fingerprint"):
        print(f"CA SHA-256:  {ca_info['fingerprint']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
