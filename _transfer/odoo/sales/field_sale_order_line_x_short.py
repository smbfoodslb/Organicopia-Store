# sale.order.line.x_short "Short" (SMB, 19 Dec 2026; computed, not stored): how many pieces of the line cannot be covered by
# stock that is really there now. Odoo's own forecast icon also counts goods still to be received (an open receipt or
# return, an unfinished manufacturing order), so it can look fine while the shelf is short.
#   still to deliver (ordered - delivered, in the product's own unit)
#   minus what the order's delivery has already reserved
#   minus the free stock in the stock location the line ships from (not reserved by anyone)
# 0 for services, notes, cancelled lines and lines fully delivered.
# 23 Dec 2026 (owner): the stock is counted where the line really ships from, not always in the order's warehouse.
# A confirmed line: the location of its open delivery move. A quotation line with a route (e.g. "New Rawda WH: Deliver
# in 1 step"): the location that route's rule to the customer takes from. Otherwise the order's warehouse, as before.
for l in self:
    short = 0.0
    p = l.product_id
    wh = l.order_id.warehouse_id
    if p and p.is_storable and not l.display_type and l.state != 'cancel' and wh and l.product_uom_id:
        need = l.product_uom_id._compute_quantity(l.product_uom_qty - l.qty_delivered, p.uom_id)
        if need > 0:
            moves = l.move_ids.filtered(lambda m: m.state not in ('done', 'cancel') and m.product_id == p and m.location_dest_id.usage == 'customer')
            reserved = sum(moves.mapped('quantity'))
            src = moves[:1].location_id
            if not src:
                rules = l.sudo().route_ids.mapped('rule_ids').filtered(lambda r: r.action in ('pull', 'pull_push') and r.location_dest_id.usage == 'customer' and r.location_src_id.usage == 'internal')
                src = rules[:1].location_src_id or wh.lot_stock_id
            free = p.sudo().with_company(l.company_id).with_context(location=src.id).free_qty
            short = max(0.0, need - reserved - max(free, 0.0))
    l['x_short'] = short
