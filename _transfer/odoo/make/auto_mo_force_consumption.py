# "Force Consumption = Planned" (automation on mrp.production, on create or write; the owner's own rule since March 2026):
# every component line of an open order is consumed at its planned quantity.
# 8 Dec 2026 (owner: "this is happening again", "You need to supply a Lot/Serial Number for product: Butter"): a
# component tracked by lot whose planned quantity is below the rounding of its stock unit (4.8 g of a product kept in kg,
# rounded to 0.01 kg) is reserved by Odoo as zero, so no lot is picked and the line this rule fills has none - the order
# then cannot be produced. Such a line now takes the oldest lot that has stock in the order's source location.
for production in records:
    for move in production.move_raw_ids:
        if move.state in ('done', 'cancel'):
            continue
        if move.quantity != move.product_uom_qty:
            move.write({
                'quantity': move.product_uom_qty,
            })
        if move.has_tracking == 'lot':
            for line in move.move_line_ids:
                if line.lot_id:
                    continue
                quants = env['stock.quant'].sudo().search([('product_id', '=', move.product_id.id), ('location_id', 'child_of', line.location_id.id), ('lot_id', '!=', False), ('quantity', '>', 0)], order='in_date, id')
                free = quants.filtered(lambda q: q.quantity - q.reserved_quantity > 0)
                pick = (free or quants)[:1]
                if pick:
                    line.write({'lot_id': pick.lot_id.id})
