# "Make and finish" (owner, 8 Dec 2026: "if we can reduce the number of steps"). Server action on mrp.production.
# One step instead of confirm / set the quantity / produce / mark as done:
#   - from the order form (button "Make and finish"): finishes that order;
#   - from the Prepare page (context smb_make = {product_id, qty, company_id, pin, note}): creates the order and
#     finishes it in the same step, everything or nothing - a refusal leaves no order behind.
# On the shop tablet the order is created by the tablet user, so Melissa's PIN is checked by the on-create automation
# (auto_mo_melissa_pin.py) exactly as before. Components must all be in stock (same count as "Components not
# available" on the form); an order Odoo will not close without a question is refused with a message.
PT = {3: 77, 1: 55}  # manufacturing operation type per company, as on the Prepare page and the several-orders entry
mk = env.context.get('smb_make')
mos = records
if mk:
    co = int(mk.get('company_id') or 3)
    qty = float(mk.get('qty') or 0)
    if qty <= 0:
        raise UserError('Enter a quantity.')
    vals = {'product_id': int(mk['product_id']), 'product_qty': qty, 'company_id': co, 'picking_type_id': PT[co]}
    if mk.get('pin'):
        vals['x_pin'] = mk['pin']
    if mk.get('note'):
        vals['x_order_note'] = mk['note']
    mos = env['mrp.production'].with_company(co).with_context(allowed_company_ids=[co, 4 - co], default_company_id=co).create(vals)
if not mos:
    raise UserError('No manufacturing order to finish.')
made = []
for mo in mos:
    if mo.state in ('done', 'cancel'):
        raise UserError('%s is already %s.' % (mo.name, 'done' if mo.state == 'done' else 'cancelled'))
    # nothing is made out of nothing: an order with no component (the product has no bill of materials in that company
    # and none was typed on the order) is refused
    if not mo.move_raw_ids:
        raise UserError('%s has no components: it has no bill of materials in %s, so it cannot be made here.' % (mo.product_id.display_name, mo.company_id.name))
    need = {}
    own = {}
    for m in mo.move_raw_ids:
        p = m.product_id
        if not p.is_storable:
            continue
        need[p] = need.get(p, 0.0) + m.product_uom._compute_quantity(m.product_uom_qty, p.uom_id)
        if m.state in ('assigned', 'partially_available'):
            own[p] = own.get(p, 0.0) + m.product_uom._compute_quantity(m.quantity, p.uom_id)
    miss = []
    for p, q in need.items():
        free = p.sudo().with_context(location=mo.location_src_id.id, allowed_company_ids=[mo.company_id.id]).free_qty + own.get(p, 0.0)
        if free + 0.000001 < q:
            miss.append('%s: need %g %s, %g available' % (p.display_name, round(q, 3), p.uom_id.name, round(max(free, 0), 3)))
    if miss:
        raise UserError('%s cannot be produced now, components are missing:\n%s\n\nBring the components first, or create the order and finish it later.' % (mo.product_id.display_name, '\n'.join(miss)))
    if mo.state == 'draft':
        mo.action_confirm()
    mo.action_assign()
    mo.write({'qty_producing': mo.product_qty})
    for mv in mo.move_raw_ids:
        mv.write({'picked': True})
    res = mo.with_context(skip_backorder=True, skip_consumption=True).button_mark_done()
    if mo.state != 'done':
        raise UserError('%s could not be produced automatically%s. Create the order and finish it by hand.' % (mo.product_id.display_name, (' (Odoo asks: %s)' % res.get('name')) if isinstance(res, dict) and res.get('name') else ''))
    made.append('%g %s x %s (%s)' % (mo.product_qty, mo.product_uom_id.name, mo.product_id.display_name, mo.name))
if mk:
    action = {'type': 'ir.actions.client', 'tag': 'display_notification', 'params': {'title': 'Done', 'type': 'success', 'sticky': False, 'message': 'Made and added to stock: %s.' % '; '.join(made)}}
