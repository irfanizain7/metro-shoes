"""Pure pricing engine (Annexe A4-A8). No database access, so it is easy to test."""
from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

D = Decimal
def q2(x) -> Decimal:
    return D(x).quantize(D("0.01"), rounding=ROUND_HALF_UP)

DEFAULTS = {
    "margin": D("1.02"),
    "tax": {"PK": D("18"), "UK": D("20")},
    "min_order": {"PK": D("1500"), "UK": D("10")},
    "max_order": {"PK": D("500000"), "UK": D("2000")},
    "delivery": {  # (upper bound exclusive, charge)
        "PK": [(D("5000"), D("250")), (D("10000"), D("150"))],
        "UK": [(D("50"), D("4.99")), (D("100"), D("2.99"))],
    },
    "cod_fee": D("100"), "cod_max": D("50000"), "bundle_pct": D("10"),
    "discount_cap_pct": D("30"),
}

@dataclass
class Line:
    category: str            # Shoes / Handbags / Accessories
    pkr_price: Decimal       # normal PKR price
    qty: int
    pkr_sale_price: Optional[Decimal] = None

@dataclass
class Promo:
    kind: str                # "percent" or "fixed"
    value: Decimal           # percent, or fixed amount in PKR
    min_spend: Decimal = D("0")   # PKR

@dataclass
class Quote:
    currency: str; goods_full: Decimal; goods_sale: Decimal
    bundle: Decimal; loyalty: Decimal; promo: Decimal
    goods_after: Decimal; delivery: Decimal; cod_fee: Decimal
    total: Decimal; tax_included: Decimal; errors: list = field(default_factory=list)

def to_region(pkr, region, rate, cfg):
    pkr = D(pkr)
    return q2(pkr) if region == "PK" else q2(pkr / D(rate) * cfg["margin"])

def quote(lines, region, rate=None, loyalty_pct=D("0"), promo: Optional[Promo]=None,
          payment="card", cfg=DEFAULTS) -> Quote:
    errors = []
    unit = []  # one entry per unit so the bundle can pick the cheapest handbag
    for ln in lines:
        on_sale = ln.pkr_sale_price is not None
        price = to_region(ln.pkr_sale_price if on_sale else ln.pkr_price, region, rate, cfg)
        for _ in range(ln.qty):
            unit.append({"cat": ln.category, "price": price, "sale": on_sale})
    full = [u for u in unit if not u["sale"]]
    goods_full = sum((u["price"] for u in full), D("0"))
    goods_sale = sum((u["price"] for u in unit if u["sale"]), D("0"))

    # Step 2: bundle (10% off the cheapest full-price handbag, one per order)
    bundle = D("0")
    shoes = [u for u in full if u["cat"] == "Shoes"]
    bags = [u for u in full if u["cat"] == "Handbags"]
    if shoes and bags:
        bundle = q2(min(b["price"] for b in bags) * cfg["bundle_pct"] / 100)
    # Step 3: loyalty on remaining full-price goods
    loyalty = q2((goods_full - bundle) * D(loyalty_pct) / 100)
    # Step 4: promo (not valid on sale items)
    promo_amt = D("0")
    if promo:
        base = goods_full - bundle - loyalty
        spend_pkr = base if region == "PK" else base * D(rate) / cfg["margin"]
        if spend_pkr < promo.min_spend:
            errors.append("Promo code needs a higher minimum spend.")
        elif promo.kind == "percent":
            promo_amt = q2(base * promo.value / 100)
        else:
            promo_amt = min(base, to_region(promo.value, region, rate, cfg))
    # 30% cap across steps 2-4, trimmed from the last step backwards
    cap = q2(goods_full * cfg["discount_cap_pct"] / 100)
    excess = bundle + loyalty + promo_amt - cap
    if excess > 0:
        cut = min(promo_amt, excess); promo_amt -= cut; excess -= cut
        cut = min(loyalty, excess); loyalty -= cut; excess -= cut
        bundle -= min(bundle, excess)

    goods_after = goods_full - bundle - loyalty - promo_amt + goods_sale
    if goods_after < cfg["min_order"][region]:
        errors.append("Order is below the minimum order value.")
    if goods_after > cfg["max_order"][region]:
        errors.append("Order is above the maximum order value.")

    delivery = D("0")
    for upper, charge in cfg["delivery"][region]:
        if goods_after < upper:
            delivery = charge; break
    cod = D("0")
    if payment == "cod":
        if region != "PK": errors.append("Cash on delivery is Pakistan only.")
        cod = cfg["cod_fee"]
    total = goods_after + delivery + cod
    if payment == "cod" and total > cfg["cod_max"]:
        errors.append("Cash on delivery is limited to Rs 50,000.00.")
    rate_t = cfg["tax"][region]
    tax = q2(total * rate_t / (100 + rate_t))
    return Quote("PKR" if region == "PK" else "GBP", goods_full, goods_sale, bundle,
                 loyalty, promo_amt, goods_after, delivery, cod, total, tax, errors)
