# SMB, 31 Dec 2026 (owner): a RETAIL LB price gets the third decimal that makes an order come to exactly the prices shown
# (3.15 -> 3.153 = 3.50 with VAT). The price customers see never changes. Also after "Target %", which fills two decimals.
VAT = 0.11
for r in records:
    if r.pricelist_id.id != 27 or r.compute_price != 'fixed' or r.fixed_price <= 0:
        continue
    typed = r.fixed_price
    old = int(typed * 1000 + 0.500001) / 1000.0
    shown = int(old * (1 + VAT) * 100 + 0.500001) / 100.0
    first = max(1, int(r.min_quantity or 1))
    cost, mini = r.x_cost_used or 0.0, r.pricelist_id.x_min_margin or 0.0
    enough = cost and mini and (old - cost) / old >= mini - 0.0005
    base = int(shown / (1 + VAT) * 1000 + 0.500001) / 1000.0
    best, old_good, old_one = None, 0, False
    for d in range(-7, 7):
        n = old if d == -7 else round(base + d / 1000.0, 3)
        if n <= 0 or int(n * (1 + VAT) * 100 + 0.500001) != int(shown * 100 + 0.500001):
            continue
        good, one = 0, False
        for k in range(first, first + 12):
            total = int(n * k * 100 + 0.500001) + int(n * k * VAT * 100 + 0.500001)
            if total == int(shown * k * 100 + 0.500001):
                good += 1
                one = one or k == first
        if d == -7:
            old_good, old_one = good, one
            continue
        if first == 1 and not one:
            continue
        if enough and (n - cost) / n < mini - 0.0005:
            continue  # never push a price that reaches the minimum margin just under it
        off = abs(n * (1 + VAT) - shown)
        if best is None or good > best[1] or (good == best[1] and off < best[2] - 0.000000001):
            best = (n, good, off)
    if best and best[0] != old and ((first == 1 and not old_one) or best[1] > old_good):
        vals = {'fixed_price': best[0]}
        # "Accepted" in Price review stays when it was given for this very price (not when the price itself was changed)
        if r.x_margin_accepted and (not r.x_accepted_price or abs(r.x_accepted_price - typed) < 0.00005):
            vals['x_accepted_price'] = best[0]
        r.write(vals)
        # the product's own Sales Price follows RETAIL LB; when it was already set to the price as typed, bring it along
        t = r.product_tmpl_id or r.product_id.product_tmpl_id
        if first == 1 and t and abs(t.list_price - typed) < 0.00005:
            t.write({'list_price': best[0]})
