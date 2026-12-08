# "Create and confirm" on an entry of several manufacturing orders (owner, 29 Nov 2026). One confirmed MO per line,
# with the product's bill of materials, in the entry's company (SMBF: operation type 77, smbfoods: 55). On the shop
# tablet (uid 33) Melissa's PIN must have been accepted on the entry (automation on x_pin); "Produced by" (Melissa when
# left empty) goes on every order. The signature is no longer asked (8 Dec 2026). Missing components are warned about on the form before this runs.
SHOP_UID = 33
MELISSA = 5
PT = {3: 77, 1: 55}
for b in records:
    if b.x_state == 'done':
        continue
    if not b.x_line_ids:
        raise UserError('Add at least one product to make.')
    # producing needs every component in stock: the entry's own check (x_short) decides, because the "Force Consumption =
    # Planned" automation makes Odoo's reservation read "available" even when stock is short
    if env.context.get('smb_produce') and b.x_short:
        raise UserError('These cannot be produced now, components are missing:\n%s\n\nUse "Create and confirm" instead, or bring the components first.' % b.x_short)
    pin = False
    if env.uid == SHOP_UID:
        if not b.x_pin_ok:
            raise UserError("Only Melissa can start manufacturing orders. Enter her PIN in \"Melissa's PIN\" and save.")
        # 8 Dec 2026 (owner, fewer steps): the signature is no longer asked; "Produced by" falls back to Melissa
        if not b.x_employee_id:
            b.sudo().write({'x_employee_id': MELISSA})
        pin = env['hr.employee'].sudo().browse(MELISSA).pin
    co = b.x_company_id.id or 3
    pt = env['stock.picking.type'].browse(PT[co])
    made = []
    for l in b.x_line_ids:
        if l.x_mo_id:
            continue
        p = l.x_product_id
        if l.x_qty <= 0:
            raise UserError('%s: the quantity must be more than zero.' % p.display_name)
        bom = env['mrp.bom']._bom_find(p, company_id=co, picking_type=pt, bom_type='normal').get(p)
        if not bom:
            raise UserError('%s has no bill of materials in %s.' % (p.display_name, b.x_company_id.name))
        vals = {'product_id': p.id, 'product_qty': l.x_qty, 'product_uom_id': p.uom_id.id, 'bom_id': bom.id, 'picking_type_id': pt.id,
                'company_id': co, 'x_employee_id': b.x_employee_id.id or False, 'x_signature': b.x_signature or False}
        if b.x_date_start:
            vals['date_start'] = b.x_date_start
        if pin:
            vals['x_pin'] = pin
        mo = env['mrp.production'].with_company(co).create(vals)
        mo.action_confirm()
        l.write({'x_mo_id': mo.id})
        made.append(mo)
    # 30 Nov 2026 (owner): "Create and produce all" (button context smb_produce) also finishes every order in the same
    # step, so nobody has to open the orders and produce them one by one - on the shop tablet too. Everything or nothing:
    # missing components (checked above), or an order that Odoo will not close without a question, stop the whole
    # entry with a message and nothing is kept.
    if env.context.get('smb_produce'):
        for mo in made:
            mo.action_assign()
            mo.write({'qty_producing': mo.product_qty})
            for mv in mo.move_raw_ids:
                mv.write({'picked': True})
            res = mo.with_context(skip_backorder=True, skip_consumption=True).button_mark_done()
            if mo.state != 'done':
                raise UserError('%s could not be produced automatically%s. Use "Create and confirm" and finish that order by hand.' % (mo.product_id.display_name, (' (Odoo asks: %s)' % res.get('name')) if isinstance(res, dict) and res.get('name') else ''))
    b.write({'x_state': 'done', 'x_pin_ok': False, 'x_name': 'MO entry %s' % b.id})
