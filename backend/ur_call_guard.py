"""ur_call_guard - decides which EIP-7702 batches the UR relayer will pay for.

The relayer funds gas AND the native `value` of the batch out of its own
balance. The batch arrives from the client, so nothing in it can be trusted:
not the targets, not the calldata, not the value. (2026-12-28: a caller sent
batches whose only effect was forwarding the relayer's native balance to a
wallet of theirs, once per freshly created account.)

Instead of trying to spot bad calls, we rebuild the ONLY two batches the app
ever sends and require the client's bytes to match exactly:

  Add Money : [USDC.approve(gateway, amount),
               gateway.depositTokenViaUsdc(usdc, outToken, amount, minOut)]
  Convert   : [fiat.approve(relay, amount),
               relay.moneyExchangeExactIn(inToken, outToken, amount, minOut)]

Pure functions, no network - see tests/test_security_fixes.py.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List, Sequence, Tuple

from web3 import Web3

import ur_chain

_UINT256_MAX = 2**256 - 1


class URCallRejected(ValueError):
    """The batch is not one the relayer is willing to sponsor."""


@dataclass(frozen=True)
class GuardedBatch:
    """A batch proven to match what the app builds."""

    calls: List[Dict[str, str]]
    input_token: str
    amount_raw: int
    min_out_raw: int
    native_value_wei: int


def parse_base_units(raw: Any, *, field: str) -> int:
    """Strict unsigned-integer parse. Rejects signs, decimals, exponents, hex."""
    text = str(raw if raw is not None else "").strip()
    if not text or not text.isascii() or not text.isdigit() or len(text) > 78:
        raise URCallRejected(f"{field} must be a whole number in base units")
    value = int(text)
    if value > _UINT256_MAX:
        raise URCallRejected(f"{field} is too large")
    return value


def _as_bytes(data: Any) -> bytes:
    text = str(data or "").strip()
    if not text.startswith("0x"):
        raise URCallRejected("call data must be 0x-prefixed hex")
    try:
        return bytes.fromhex(text[2:])
    except ValueError as exc:
        raise URCallRejected("call data is not valid hex") from exc


def _encoded(value: Any) -> bytes:
    """web3's encode_abi returns hex on some versions and bytes on others."""
    if isinstance(value, (bytes, bytearray)):
        return bytes(value)
    return bytes.fromhex(str(value).removeprefix("0x"))


def _normalise(calls: Sequence[Dict[str, Any]]) -> List[Tuple[str, int, bytes]]:
    if len(calls) != 2:
        raise URCallRejected("batch must contain exactly two calls")
    out: List[Tuple[str, int, bytes]] = []
    for call in calls:
        to = call.get("to")
        if not isinstance(to, str) or not Web3.is_address(to):
            raise URCallRejected("call target is not a valid address")
        out.append((
            Web3.to_checksum_address(to),
            parse_base_units(call.get("value", "0"), field="call value"),
            _as_bytes(call.get("data")),
        ))
    return out


def _require_approve(
    call: Tuple[str, int, bytes], *, token: str, spender: str, amount: int
) -> None:
    to, value, data = call
    expected = _encoded(ur_chain.encode_erc20_approve(spender=spender, amount=amount))
    if to != Web3.to_checksum_address(token) or value != 0 or data != expected:
        raise URCallRejected("first call must approve exactly the amount being moved")


def _trailing_uint(data: bytes) -> int:
    """Last ABI word - both entry points end in `_amountOutMinimum`."""
    if len(data) != 4 + 32 * 4:
        raise URCallRejected("second call has unexpected calldata")
    return int.from_bytes(data[-32:], "big")


def _repack(parts: List[Tuple[str, int, bytes]]) -> List[Dict[str, str]]:
    return [
        {"to": to, "value": str(value), "data": "0x" + data.hex()}
        for to, value, data in parts
    ]


def guard_deposit_batch(
    calls: Sequence[Dict[str, Any]],
    *,
    usdc: str,
    gateway: str,
    output_token: str,
    amount_raw: int,
    max_native_wei: int,
) -> GuardedBatch:
    """Accept only the Add Money batch for exactly `amount_raw` USDC."""
    parts = _normalise(calls)
    if amount_raw <= 0:
        raise URCallRejected("amount must be positive")
    _require_approve(parts[0], token=usdc, spender=gateway, amount=amount_raw)

    to, value, data = parts[1]
    min_out = _trailing_uint(data)
    expected = _encoded(ur_chain.encode_deposit_token_via_usdc(
        input_token=usdc,
        output_token=output_token,
        amount=amount_raw,
        amount_out_minimum=min_out,
    ))
    if to != Web3.to_checksum_address(gateway) or data != expected:
        raise URCallRejected("second call must be the matching deposit")
    if value > max_native_wei:
        raise URCallRejected("bridge fee is higher than the current quote")
    return GuardedBatch(
        _repack(parts), Web3.to_checksum_address(usdc), amount_raw, min_out, value
    )


def guard_fx_batch(
    calls: Sequence[Dict[str, Any]],
    *,
    relay: str,
    input_token: str,
    output_token: str,
    amount_raw: int,
) -> GuardedBatch:
    """Accept only the Convert batch for exactly `amount_raw`. Never any value."""
    parts = _normalise(calls)
    if amount_raw <= 0:
        raise URCallRejected("amount must be positive")
    _require_approve(parts[0], token=input_token, spender=relay, amount=amount_raw)

    to, value, data = parts[1]
    min_out = _trailing_uint(data)
    expected = _encoded(ur_chain.encode_money_exchange_exact_in(
        input_token=input_token,
        output_token=output_token,
        input_amount=amount_raw,
        amount_out_minimum=min_out,
    ))
    if to != Web3.to_checksum_address(relay) or data != expected:
        raise URCallRejected("second call must be the matching conversion")
    if value != 0:
        raise URCallRejected("conversions never carry native value")
    return GuardedBatch(
        _repack(parts), Web3.to_checksum_address(input_token), amount_raw, min_out, 0
    )
