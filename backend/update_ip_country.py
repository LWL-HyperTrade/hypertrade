"""Refresh data/ip-country.mmdb. Runs on each Docker build; safe to run by hand.

Source: https://github.com/sapics/ip-location-db (user-country, public domain).
The old file is kept unless the new one downloads fully and looks sane, so a bad
upstream release cannot switch the block off or lock everyone out.
"""

from __future__ import annotations

import hashlib
import os
import random
import sys
import urllib.request

import maxminddb

from geo_block import BLOCKED_COUNTRIES, DB_PATH

BASE = "https://github.com/sapics/ip-location-db/releases/download"
NAME = "user-country.mmdb"
# Long-lived, well-known addresses.
KNOWN = {
    "8.8.8.8": "US",
    "2001:4860:4860::8888": "US",
    "212.58.244.1": "GB",  # BBC
    "193.0.6.139": "NL",  # RIPE NCC
    "193.99.144.80": "DE",  # heise.de
    "133.11.0.1": "JP",  # University of Tokyo
}


def _get(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=60) as res:  # noqa: S310 - fixed https URL
        return res.read()


def check(path: str) -> None:
    """Raise ValueError unless the file gives believable answers."""
    with maxminddb.open_database(path) as db:
        def code(ip: str):
            return (db.get(ip) or {}).get("country_code")

        wrong = {ip: code(ip) for ip, want in KNOWN.items() if code(ip) != want}
        if wrong:
            raise ValueError(f"unexpected answers: {wrong}")
        rng = random.Random(0)
        sample = [
            code(".".join(str(rng.randrange(1, 224) if i == 0 else rng.randrange(256)) for i in range(4)))
            for _ in range(5000)
        ]
        blocked = sum(c in BLOCKED_COUNTRIES for c in sample) / len(sample)
        # About 45% of IPv4 space belongs to the blocked countries, mostly the US.
        if not 0.25 < blocked < 0.65:
            raise ValueError(f"{blocked:.0%} of addresses would be blocked")


def main() -> int:
    tmp = DB_PATH + ".new"
    try:
        data = _get(f"{BASE}/latest/{NAME}")
        want = _get(f"{BASE}/checksum/{NAME}.sha256").decode().split()[0]
        if hashlib.sha256(data).hexdigest() != want:
            raise ValueError("checksum mismatch")
        os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
        with open(tmp, "wb") as fh:
            fh.write(data)
        check(tmp)
        os.replace(tmp, DB_PATH)
    except Exception as exc:  # noqa: BLE001 - keep the bundled copy
        if os.path.exists(tmp):
            os.remove(tmp)
        print(f"ip-country: kept the existing file ({exc})", file=sys.stderr)
        return 1
    print(f"ip-country: updated, {len(data):,} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
