# Delivery lines without a lot: take the lot from the stock on hand, newest batch first.
# One code for two automations:
#   - on stock.move.line (create / write of quantity, picked): a delivery line of a lot-tracked product that has no lot;
#   - on stock.move (write of state): stock of a lot-tracked product has just arrived in an internal location
#     (made, received, brought from another company); open delivery lines of that product still without a lot are filled.
# Only outgoing transfers that are not done. If the stock with a lot does not cover the whole line, nothing is changed
# and Odoo keeps asking for the lot as before. Context smb_lot_fill stops the rule from calling itself.
if not env.context.get('smb_lot_fill'):
    Line = env['stock.move.line'].sudo()
    if records._name == 'stock.move':
        mvs = records.sudo().filtered(lambda m: m.state == 'done' and m.location_dest_id.usage == 'internal' and m.product_id.tracking != 'none')
        lines = Line.search([('product_id', 'in', mvs.mapped('product_id').ids), ('lot_id', '=', False),
                             ('state', 'not in', ['done', 'cancel']), ('quantity', '>', 0),
                             ('picking_id.picking_type_code', '=', 'outgoing'),
                             ('company_id', 'in', mvs.mapped('company_id').ids)]) if mvs else Line
    else:
        lines = records.sudo().filtered(lambda l: not l.lot_id and l.product_id.tracking != 'none' and l.state not in ('done', 'cancel') and l.quantity > 0 and l.picking_id.picking_type_code == 'outgoing')
    for line in lines.with_context(smb_lot_fill=True):
        puom = line.product_id.uom_id
        need = line.product_uom_id._compute_quantity(line.quantity, puom)
        quants = env['stock.quant'].sudo().search([('product_id', '=', line.product_id.id), ('company_id', '=', line.company_id.id),
                                                   ('location_id', 'child_of', line.location_id.id), ('location_id.usage', '=', 'internal'),
                                                   ('lot_id', '!=', False), ('quantity', '>', 0)], order='in_date desc, id desc')
        picks = []
        for qt in quants:
            free = qt.quantity - qt.reserved_quantity
            if free <= 0.000001:
                continue
            take = min(free, need)
            picks.append((qt, take))
            need -= take
            if need <= 0.000001:
                break
        if need > 0.000001 or not picks:
            continue
        first = True
        names = []
        for qt, take in picks:
            vals = {'lot_id': qt.lot_id.id, 'location_id': qt.location_id.id, 'quantity': puom._compute_quantity(take, line.product_uom_id)}
            if first:
                line.write(vals)
                first = False
            else:
                line.copy(vals)
            names.append(qt.lot_id.name)
        if line.picking_id:
            line.picking_id.message_post(body='Lot filled in automatically for %s: %s (newest batch in stock).' % (line.product_id.display_name, ', '.join(names)))
