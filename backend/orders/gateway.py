"""Sandbox payment gateway (Annexe A9).

Card details are checked here and then discarded: only a token and the last
four digits ever leave this function, so the full number and the security
code are never stored anywhere.
"""
import re
import secrets
from datetime import date


class PaymentError(Exception):
    pass


def _luhn_ok(number):
    total, alt = 0, False
    for ch in reversed(number):
        d = int(ch)
        if alt:
            d = d * 2 - 9 if d * 2 > 9 else d * 2
        total += d
        alt = not alt
    return total % 10 == 0


def tokenize_card(card):
    number = re.sub(r"\D", "", str(card.get("number", "")))
    if not 13 <= len(number) <= 19 or not _luhn_ok(number):
        raise PaymentError("Enter a valid card number.")
    m = re.match(r"^(\d{2})\s*/\s*(\d{2})$", str(card.get("expiry", "")).strip())
    if not m or not 1 <= int(m.group(1)) <= 12:
        raise PaymentError("Enter the expiry date as MM/YY.")
    today = date.today()
    if (2000 + int(m.group(2)), int(m.group(1))) < (today.year, today.month):
        raise PaymentError("This card has expired.")
    if not re.fullmatch(r"\d{3,4}", str(card.get("cvv", "")).strip()):
        raise PaymentError("Enter the 3 or 4 digit security code.")
    if number == "4000000000000002":
        raise PaymentError("Your card was declined (sandbox test card).")
    return {"token": "tok_sandbox_" + secrets.token_hex(8), "last4": number[-4:]}
