# "Scrap all" on an entry of several products (owner, 29 Nov 2026; for the shop tablet and the back office).
# One stock.scrap per line, validated at once, each with the line's own reason or, when the line has none, the
# entry's reason; "Scrapped by" and the signature of the entry go on every scrap. On the shop tablet (uid 33) both are
# required, as on a single scrap. Lines already scrapped are skipped. Owner, 29 Nov 2026: nothing is scrapped when a
# line asks for more than is on hand (the entry's x_short lists them), and lot-tracked products need their lot.
SHOP_UID = 33
LOC = {3: 64, 1: 48}
SCRAPLOC = {3: 22}
for b in records:
    if b.x_state == 'done':
        continue
    if not b.x_line_ids:
        raise UserError('Add at least one product to scrap.')
    if env.uid == SHOP_UID and (not b.x_employee_id or not b.x_signature):
        raise UserError('"Scrapped by" and the signature are needed.')
    if b.x_short:
        raise UserError('Not enough stock - change or remove these lines:\n' + b.x_short)
    for l in b.x_line_ids:
        if l.x_product_id.tracking != 'none' and not l.x_lot_id:
            raise UserError('%s: choose the lot.' % l.x_product_id.display_name)
    co = b.x_company_id.id or 3
    name = 'Scrap entry %s' % b.id
    for l in b.x_line_ids:
        if l.x_scrap_id:
            continue
        if l.x_qty <= 0:
            raise UserError('%s: the quantity must be more than zero.' % l.x_product_id.display_name)
        reasons = l.x_reason_ids or b.x_reason_ids
        vals = {'company_id': co, 'product_id': l.x_product_id.id, 'scrap_qty': l.x_qty, 'product_uom_id': l.x_product_id.uom_id.id,
                'location_id': LOC[co], 'lot_id': l.x_lot_id.id or False, 'scrap_reason_tag_ids': [(6, 0, reasons.ids)],
                'x_employee_id': b.x_employee_id.id or False, 'x_signature': b.x_signature or False, 'origin': name}
        if co in SCRAPLOC:
            vals['scrap_location_id'] = SCRAPLOC[co]
        s = env['stock.scrap'].with_company(co).create(vals)
        s.do_scrap()
        l.write({'x_scrap_id': s.id})
    b.write({'x_state': 'done', 'x_date': datetime.datetime.now(), 'x_name': name})
