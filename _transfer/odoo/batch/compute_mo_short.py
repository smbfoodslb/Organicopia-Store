# mrp.production.x_short (computed, not stored): for an order still in draft, the components not available in the
# order's source location, one per line ("<component>: need N, M available"). Empty when everything is there. Used by
# the Confirm button warning (view_mo_confirm_warning.xml). Owner, 29 Nov 2026.
for mo in self:
    txt = ''
    if mo.state == 'draft' and mo.location_src_id:
        need = {}
        own = {}
        for m in mo.move_raw_ids:
            p = m.product_id
            if not p.is_storable:
                continue
            need[p] = need.get(p, 0.0) + m.product_uom._compute_quantity(m.product_uom_qty, p.uom_id)
            if m.state in ('assigned', 'partially_available'):
                own[p] = own.get(p, 0.0) + m.product_uom._compute_quantity(m.quantity, p.uom_id)  # 1 Dec 2026: what this order has itself reserved counts as available (rounded like the need, so the two compare)
        miss = []
        for p, q in need.items():
            free = p.sudo().with_context(location=mo.location_src_id.id, allowed_company_ids=[mo.company_id.id]).free_qty + own.get(p, 0.0)  # 30 Nov 2026: counted in the order's company whatever companies are ticked on screen
            if free + 0.000001 < q:
                miss.append('%s: need %g %s, %g available' % (p.display_name, round(q, 3), p.uom_id.name, round(max(free, 0), 3)))
        txt = '\n'.join(miss)
    mo['x_short'] = txt
