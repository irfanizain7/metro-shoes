from decimal import Decimal as D
from core.pricing import Line, Promo, quote

def test_example_1_pakistan_silver():
    q = quote([Line("Shoes", D("8500"), 1), Line("Handbags", D("12000"), 1),
               Line("Accessories", D("2000"), 1, D("1200"))], "PK", loyalty_pct=D("5"))
    assert q.bundle == D("1200.00") and q.loyalty == D("965.00")
    assert q.goods_after == D("19535.00") and q.delivery == 0
    assert q.total == D("19535.00") and q.tax_included == D("2979.92")

def test_example_2_uk_bronze():
    q = quote([Line("Shoes", D("15000"), 1), Line("Handbags", D("9000"), 1)],
              "UK", rate=D("375"))
    assert q.bundle == D("2.45") and q.goods_after == D("62.83")
    assert q.delivery == D("2.99") and q.total == D("65.82") and q.tax_included == D("10.97")
