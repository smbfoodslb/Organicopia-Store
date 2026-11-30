# x_mo_batch.x_short (computed): components missing for ALL the orders of the entry together (needs added up per
# component across the lines), in the company's production stock; also lines without a bill of materials.
LOC = {3: 64, 1: 48}
PT = {3: 77, 1: 55}
for b in self:
    txt = ''
    if b.x_state != 'done':
        co = b.x_company_id.id or 3
        need, miss = {}, []
        for l in b.x_line_ids:
            p = l.x_product_id
            if not p or not l.x_qty:
                continue
            bom = self.env['mrp.bom']._bom_find(p, company_id=co, picking_type=self.env['stock.picking.type'].browse(PT.get(co)), bom_type='normal').get(p)
            if not bom:
                miss.append('%s: no bill of materials' % p.display_name)
                continue
            qty = p.uom_id._compute_quantity(l.x_qty, bom.product_uom_id)
            boms, lines = bom.explode(p, qty / bom.product_qty)
            for bl, data in lines:
                c = bl.product_id
                if not c.is_storable:
                    continue
                need[c] = need.get(c, 0.0) + bl.product_uom_id._compute_quantity(data['qty'], c.uom_id)
        for c, q in need.items():
            free = c.sudo().with_context(location=LOC.get(co), allowed_company_ids=[co]).free_qty  # 30 Nov 2026: counted in the entry's company whatever companies are ticked on screen
            if free + 0.000001 < q:
                miss.append('%s: need %g %s, %g available' % (c.display_name, round(q, 3), c.uom_id.name, round(max(free, 0), 3)))
        txt = '\n'.join(miss)
    b['x_short'] = txt
