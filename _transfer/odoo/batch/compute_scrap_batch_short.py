# x_scrap_batch.x_short (computed): lines asking to scrap more than is on hand in the company's shop stock.
LOC = {3: 64, 1: 48}
for b in self:
    txt = ''
    if b.x_state != 'done':
        loc = LOC.get(b.x_company_id.id or 3)
        need, miss = {}, []
        for l in b.x_line_ids:
            p = l.x_product_id
            if not p or not l.x_qty or not p.is_storable:
                continue
            k = (p, l.x_lot_id)
            need[k] = need.get(k, 0.0) + l.x_qty
        for (p, lot), q in need.items():
            ctx = {'location': loc}
            if lot:
                ctx['lot_id'] = lot.id
            have = p.sudo().with_context(allowed_company_ids=[b.x_company_id.id or 3], **ctx).qty_available  # 30 Nov 2026: in the entry's company whatever companies are ticked
            if have + 0.000001 < q:
                miss.append('%s%s: scrap %g %s, %g on hand' % (p.display_name, (' (' + lot.name + ')') if lot else '', round(q, 3), p.uom_id.name, round(max(have, 0), 3)))
        txt = '\n'.join(miss)
    b['x_short'] = txt
