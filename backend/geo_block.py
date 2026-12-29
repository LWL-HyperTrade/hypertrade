"""Country block, decided from a database on this server.

It used to ask ipapi.co for every new visitor. That service refused about 99% of
the lookups, and a failed lookup lets the visitor in, so almost nobody was
blocked. A local file has no quota and answers in microseconds.

Data: `data/ip-country.mmdb`, refreshed by `update_ip_country.py` on each deploy.
Codes are ISO 3166-1 alpha-2: the United Kingdom is GB, not UK.
"""

from __future__ import annotations

import ipaddress
import logging
import os
import re
from typing import Optional

import maxminddb

logger = logging.getLogger(__name__)

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "ip-country.mmdb")

# Puerto Rico, US Virgin Islands, Guam, American Samoa, Northern Marianas, minor
# islands: part of the US, but each has its own code.
_US = frozenset({"US", "PR", "VI", "GU", "AS", "MP", "UM"})

BLOCKED_COUNTRIES = _US | frozenset({
    "GB",  # United Kingdom
    "KP",  # North Korea
    "IR",  # Iran
    "CU",  # Cuba
    "RU",  # Russia
})

# Blocked for licensing reasons, not sanctions: people here cannot trade or
# deposit, but can still take their own money out. The other blocked countries
# get nothing. Check with counsel before adding one of them.
WITHDRAW_ONLY_COUNTRIES = _US | frozenset({"GB"})

# Reachable from every country.
_ALWAYS_OPEN = frozenset({
    "/api/geo-check",
    "/api/health",
    "/api/app-version",  # so a blocked user can be told to update
    "/api/ur/webhook",  # signed by the bank partner's servers, wherever they run
})
_ALWAYS_OPEN_PREFIXES = ("/api/showcase", "/api/webhooks/")

# What the apps call to send USDC to an outside wallet, and nothing else.
_WITHDRAWAL_ROUTES = frozenset({
    ("GET", "/api/wallet/relayer-address"),
    ("GET", "/api/wallet/transfer-fee"),
    ("GET", "/api/wallet/transfer-limit"),
    ("POST", "/api/wallet/transfer-with-permit"),
})

# Search engines crawl from the US and need the public pages. A faked name only
# gets read access: everything that moves money is a POST.
_CRAWLERS = re.compile(r"googlebot|google-inspectiontool|bingbot|duckduckbot|applebot", re.I)


def _open_db() -> Optional[maxminddb.Reader]:
    try:
        return maxminddb.open_database(DB_PATH)
    except Exception as exc:  # noqa: BLE001 - never take the API down over this
        logger.error("COUNTRY BLOCK IS OFF: cannot read %s (%s)", DB_PATH, exc)
        return None


_db = _open_db()


def is_active() -> bool:
    return _db is not None


def country_of(ip: str) -> Optional[str]:
    """Country code for *ip*, or None when unknown (unknown is let in)."""
    if _db is None:
        return None
    try:
        addr = ipaddress.ip_address((ip or "").strip())
        addr = getattr(addr, "ipv4_mapped", None) or addr
        row = _db.get(addr)
    except Exception:  # noqa: BLE001 - malformed address or damaged file
        return None
    code = row.get("country_code") if isinstance(row, dict) else None
    return code if isinstance(code, str) and code else None


def is_blocked(country: Optional[str]) -> bool:
    return country in BLOCKED_COUNTRIES


def can_withdraw(country: Optional[str]) -> bool:
    return not is_blocked(country) or country in WITHDRAW_ONLY_COUNTRIES


def is_crawler(method: str, user_agent: Optional[str]) -> bool:
    return method in ("GET", "HEAD") and bool(_CRAWLERS.search(user_agent or ""))


def refuses(*, method: str, path: str, ip: str, user_agent: Optional[str]) -> bool:
    """True when this API request must be turned away."""
    if (
        not path.startswith("/api/")
        or path in _ALWAYS_OPEN
        or path.startswith(_ALWAYS_OPEN_PREFIXES)
    ):
        return False
    country = country_of(ip)
    if not is_blocked(country) or is_crawler(method, user_agent):
        return False
    return not (country in WITHDRAW_ONLY_COUNTRIES and (method, path) in _WITHDRAWAL_ROUTES)
