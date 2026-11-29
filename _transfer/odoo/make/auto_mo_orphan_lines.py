# Leftover component lines on manufacturing orders (owner, 29 Nov 2026; earlier partners could not clear them).
# When a component line is removed from a confirmed MO, Odoo deletes the component's stock move but leaves a detailed
# line behind: no move, linked to the MO, still carrying a quantity, and often still holding that quantity as reserved
# on the stock (so less shows as available). Odoo's own delete of such a line does not give the reservation back.
# This action finds every such line in the database (stock.move.line with no move, linked to an MO), gives back the
# reservation it still holds - only the part of the stock's reserved quantity that no real open line accounts for - and
# deletes it, with a note on the MO. Used by an automation on manufacturing orders (after each save) and run once by
# hand for the old ones. Consumption stays "Blocked" on the bills of materials.
Quant = env['stock.quant'].sudo()
MLs = env['stock.move.line'].sudo()
orphans = MLs.search([('move_id', '=', False), ('production_id', '!=', False)])
notes = {}
for ml in orphans:
    qty = ml.quantity_product_uom
    freed = 0.0
    if ml.product_id.is_storable and ml.location_id.usage == 'internal' and qty > 0:
        dom = [('product_id', '=', ml.product_id.id), ('location_id', '=', ml.location_id.id), ('lot_id', '=', ml.lot_id.id),
               ('package_id', '=', ml.package_id.id), ('owner_id', '=', ml.owner_id.id)]
        reserved = sum(Quant.search(dom).mapped('reserved_quantity'))
        legit = sum(MLs.search(dom + [('move_id', '!=', False), ('state', 'not in', ['done', 'cancel'])]).mapped('quantity_product_uom'))
        freed = min(qty, reserved - legit)
        if freed > 0.000001:
            Quant._update_reserved_quantity(ml.product_id, ml.location_id, -freed, lot_id=ml.lot_id or None,
                                            package_id=ml.package_id or None, owner_id=ml.owner_id or None, strict=True)
        else:
            freed = 0.0
    notes.setdefault(ml.production_id, []).append('%s: %g %s%s' % (ml.product_id.display_name, ml.quantity, ml.product_uom_id.name,
                                                                    (' (%g %s reservation given back)' % (freed, ml.product_id.uom_id.name)) if freed else ''))
orphans.unlink()
for mo, lines in notes.items():
    mo.message_post(body='Leftover component lines removed (their component had been taken off this order): ' + '; '.join(lines),
                    message_type='comment', subtype_xmlid='mail.mt_note')
