# "Bring from smbfoods": one Route A transfer for everything SMBF is short of (SMB, 26 Nov 2026). Run from the "To make"
# page by the owner only, with context smb_bring = [[product_id, quantity], ...]. Always smbfoods (company 1) -> SMBF
# (company 3), never the other way. The sequence is the one done by hand until now:
#   1 purchase order in SMBF from smbfoods (fiscal position 9, tax 69 = no VAT) at smbfoods' cost, receipt type 67
#   2 confirmed: Odoo raises the sales order in smbfoods; it is confirmed
#   3 delivery in smbfoods taken from where the stock is, validated     4 receipt in SMBF validated
#   5 invoice in smbfoods posted                                        6 bill in SMBF, referring to it, posted
# Everything or nothing: any step that cannot be completed raises an error and nothing is kept.
if env.uid != 6 and not env.user.has_group('account.group_account_manager'):
    raise UserError('Only the owner can bring stock from smbfoods.')
# 30 Nov 2026 (owner): context smb_move = [[product_id, quantity], ...] is done first: stock SMBF holds in another of its
# own locations is moved into its production stock (location 64, OF-OG/Stock) by internal transfers, one per source
# location, validated. Items may carry a third value, the company (3 SMBF, 1 smbfoods -> location 48, NO-OG/Stock). smbfoods is only asked for what SMBF's own locations cannot cover.
items = [(int(i[0]), float(i[1])) for i in (env.context.get('smb_bring') or []) if float(i[1]) > 0]
moves = [(int(i[0]), float(i[1]), int(i[2]) if len(i) > 2 else 3) for i in (env.context.get('smb_move') or []) if float(i[1]) > 0]
if not items and not moves:
    raise UserError('Nothing to bring.')
C1 = env['res.company'].sudo().browse(1)
C3 = env['res.company'].sudo().browse(3)
Product = env['product.product'].sudo()
now = datetime.datetime.now()
msgs = []
DEST = {3: 64, 1: 48}  # production stock: SMBF OF-OG/Stock, smbfoods NO-OG/Stock
CONAME = {3: 'SMBF', 1: 'smbfoods'}
Loc = env['stock.location'].sudo()
# 8 Dec 2026 (owner: "when there is no stock in one warehouse, can there be an option that asks to do an internal transfer
# at that step ... whichever holds the most"): a quantity smbfoods holds only across several of its locations is first
# gathered, by a validated internal transfer inside smbfoods, into the location that holds the most free stock of it;
# the normal transfer then takes it from there. The page asks first: it runs this action with context smb_plan (nothing
# is written, the answer says what would be gathered), then for real with smb_gather.
gather = []
gtxt = []
for pid, qty in items:
    p = Product.browse(pid)
    free = {}
    for q in env['stock.quant'].sudo().search([('product_id', '=', pid), ('company_id', '=', 1), ('location_id.usage', '=', 'internal'), ('quantity', '>', 0)]):
        if p.tracking != 'none' and not q.lot_id:
            continue
        free[q.location_id.id] = free.get(q.location_id.id, 0.0) + q.quantity - q.reserved_quantity
    free = {k: v for k, v in free.items() if v > 0.0001}
    if not free or max(free.values()) >= qty - 0.0001 or sum(free.values()) < qty - 0.0001:
        continue
    order = sorted(free.items(), key=lambda kv: kv[1], reverse=True)
    dest = order[0][0]
    left = qty - order[0][1]
    parts = []
    for src, f in order[1:]:
        take = round(min(left, f), 3)
        if take <= 0.0001:
            continue
        gather.append((pid, src, dest, take))
        parts.append('%g from %s' % (take, Loc.browse(src).warehouse_id.name or Loc.browse(src).complete_name))
        left -= take
    gtxt.append('%s: smbfoods holds %s. First moved inside smbfoods to %s (internal transfer, no invoice): %s.' % (
        p.display_name, ' and '.join('%g in %s' % (round(f, 3), Loc.browse(l).warehouse_id.name or Loc.browse(l).complete_name) for l, f in order),
        Loc.browse(dest).warehouse_id.name or Loc.browse(dest).complete_name, ', '.join(parts)))
if env.context.get('smb_plan'):
    action = {'type': 'ir.actions.client', 'tag': 'display_notification', 'params': {'title': 'Plan', 'type': 'info', 'message': '\n'.join(gtxt), 'gather': bool(gather)}}
else:
    if gather:
        if not env.context.get('smb_gather'):
            raise UserError('The quantity is split across smbfoods warehouses:\n%s\n\nPress the button again and confirm.' % '\n'.join(gtxt))
        routes = {}
        for pid, src, dest, q in gather:
            routes.setdefault((src, dest), {})
            routes[(src, dest)][pid] = routes[(src, dest)].get(pid, 0.0) + q
        gnames = []
        for route, prods in routes.items():
            src = route[0]
            dest = route[1]
            wh = Loc.browse(src).warehouse_id
            pt = env['stock.picking.type'].sudo().search([('code', '=', 'internal'), ('company_id', '=', 1), ('warehouse_id', '=', wh.id)], limit=1) or env['stock.picking.type'].sudo().search([('code', '=', 'internal'), ('company_id', '=', 1)], limit=1)
            if not pt:
                raise UserError('No internal transfer type found in smbfoods.')
            pick = env['stock.picking'].sudo().with_company(1).with_context(allowed_company_ids=[1, 3]).create({'picking_type_id': pt.id, 'location_id': src, 'location_dest_id': dest, 'company_id': 1, 'origin': 'Prepare: gathered to bring to SMBF', 'move_ids': [(0, 0, {'product_id': pid, 'product_uom_qty': q, 'product_uom': Product.browse(pid).uom_id.id, 'location_id': src, 'location_dest_id': dest, 'company_id': 1}) for pid, q in prods.items()]})
            pick.action_confirm()
            pick.action_assign()
            for mv in pick.move_ids:
                if mv.quantity < mv.product_uom_qty - 0.0001:
                    raise UserError('%s: could not reserve %g in %s.' % (mv.product_id.display_name, mv.product_uom_qty, Loc.browse(src).complete_name))
                mv.write({'picked': True})
            pick.with_context(skip_backorder=True, skip_sms=True).button_validate()
            if pick.state != 'done':
                raise UserError('The internal transfer %s could not be validated.' % pick.name)
            gnames.append(pick.name)
        msgs.append('Gathered inside smbfoods first: %s. Transfer %s.' % ('; '.join('%g x %s' % (q, Product.browse(i).display_name) for i, s0, d0, q in gather), ', '.join(gnames)))
    for co in (3, 1):
        todo = [(pid, qty) for pid, qty, c in moves if c == co]
        if not todo:
            continue
        # 30 Nov 2026 (owner): the same inside smbfoods - its own other warehouse first, by an internal transfer
        dest = DEST[co]
        Quant3 = env['stock.quant'].sudo().with_context(allowed_company_ids=[co, 4 - co])
        inside = Loc.search([('id', 'child_of', dest)]).ids
        plan = {}
        for pid, qty in todo:
            p = Product.browse(pid)
            left = qty
            for q in Quant3.search([('product_id', '=', pid), ('company_id', '=', co), ('location_id.usage', '=', 'internal'), ('location_id', 'not in', inside), ('quantity', '>', 0)], order='quantity desc'):
                take = min(left, q.quantity - q.reserved_quantity)
                if take <= 0.0001:
                    continue
                plan.setdefault(q.location_id.id, {})
                plan[q.location_id.id][pid] = plan[q.location_id.id].get(pid, 0.0) + take
                left -= take
                if left <= 0.0001:
                    break
            if left > 0.0001:
                raise UserError('%s: %s does not hold %g outside its production stock.' % (p.display_name, CONAME[co], qty))
        names = []
        for src, prods in plan.items():
            wh = Loc.browse(src).warehouse_id
            pt = env['stock.picking.type'].sudo().search([('code', '=', 'internal'), ('company_id', '=', co), ('warehouse_id', '=', wh.id)], limit=1) or env['stock.picking.type'].sudo().search([('code', '=', 'internal'), ('company_id', '=', co)], limit=1)
            if not pt:
                raise UserError('No internal transfer type found in %s.' % CONAME[co])
            pick = env['stock.picking'].sudo().with_company(co).with_context(allowed_company_ids=[co, 4 - co]).create({'picking_type_id': pt.id, 'location_id': src, 'location_dest_id': dest, 'company_id': co, 'origin': 'Prepare: to production stock', 'move_ids': [(0, 0, {'product_id': pid, 'product_uom_qty': q, 'product_uom': Product.browse(pid).uom_id.id, 'location_id': src, 'location_dest_id': dest, 'company_id': co}) for pid, q in prods.items()]})
            pick.action_confirm()
            pick.action_assign()
            for mv in pick.move_ids:
                if mv.quantity < mv.product_uom_qty - 0.0001:
                    raise UserError('%s: could not reserve %g in %s.' % (mv.product_id.display_name, mv.product_uom_qty, Loc.browse(src).complete_name))
                mv.write({'picked': True})
            pick.with_context(skip_backorder=True, skip_sms=True).button_validate()
            if pick.state != 'done':
                raise UserError('The internal transfer %s could not be validated.' % pick.name)
            names.append(pick.name)
        msgs.append('Moved inside %s to the production stock: %s. Transfer %s.' % (CONAME[co], '; '.join('%g x %s' % (q, Product.browse(i).display_name) for i, q in todo), ', '.join(names)))
    if items:
        lines = []
        for pid, qty in items:
            p = Product.browse(pid)
            spare = p.with_context(allowed_company_ids=[1]).free_qty
            if spare < qty - 0.0001:
                raise UserError('%s: smbfoods has only %g free, %g asked.' % (p.display_name, spare, qty))
            if p.tracking != 'none':
                # 8 Dec 2026: stock of a lot-tracked product that carries no lot number cannot be delivered; say so before anything is created
                lq = env['stock.quant'].sudo().search([('product_id', '=', pid), ('company_id', '=', 1), ('location_id.usage', '=', 'internal'), ('quantity', '>', 0)])
                lotted = sum([q.quantity - q.reserved_quantity for q in lq if q.lot_id])
                if lotted < qty - 0.0001:
                    raise UserError('%s is tracked by lot, but smbfoods holds only %g of it with a lot number (%g without one). Give that stock a lot number in smbfoods first, then bring it.' % (p.display_name, max(0, lotted), sum([q.quantity for q in lq if not q.lot_id])))
            lines.append((0, 0, {'product_id': p.id, 'name': p.display_name, 'product_qty': qty, 'price_unit': p.with_company(C1).standard_price, 'tax_ids': [(6, 0, [69])], 'date_planned': now}))
        ctx3 = dict(env.context, allowed_company_ids=[3, 1])
        ctx1 = dict(env.context, allowed_company_ids=[1, 3])
        po = env['purchase.order'].sudo().with_company(C3).with_context(ctx3).create({'partner_id': C1.partner_id.id, 'company_id': 3, 'picking_type_id': 67, 'fiscal_position_id': 9, 'order_line': lines})
        po.button_confirm()
        so = env['sale.order'].sudo().with_context(ctx1).search([('auto_purchase_order_id', '=', po.id)], limit=1)
        if not so:
            raise UserError('The sales order in smbfoods was not raised by %s.' % po.name)
        so = so.with_company(C1)
        if so.state in ('draft', 'sent'):
            so.action_confirm()
        Quant = env['stock.quant'].sudo()
        outs = so.picking_ids.filtered(lambda k: k.state not in ('done', 'cancel'))
        for pick in outs:
            pick.action_assign()
            for mv in pick.move_ids:
                if mv.quantity < mv.product_uom_qty - 0.0001:
                    # not where Odoo looked: take it from the smbfoods location that holds it
                    # 8 Dec 2026: the location with the most FREE stock (was: the most stock, which could be all reserved)
                    qs = Quant.search([('product_id', '=', mv.product_id.id), ('company_id', '=', 1), ('location_id.usage', '=', 'internal'), ('quantity', '>', 0)])
                    free = {}
                    for q in qs:
                        free[q.location_id.id] = free.get(q.location_id.id, 0.0) + q.quantity - q.reserved_quantity
                    best = sorted(free.items(), key=lambda kv: kv[1], reverse=True)[:1]
                    quant = qs.filtered(lambda q: q.location_id.id == best[0][0])[:1] if best else qs[:0]
                    if quant:
                        mv.move_line_ids.unlink()
                        mv.write({'location_id': quant.location_id.id})
            pick.action_assign()
            for mv in pick.move_ids:
                if mv.quantity < mv.product_uom_qty - 0.0001:
                    raise UserError('%s: could not reserve %g in one smbfoods location.' % (mv.product_id.display_name, mv.product_uom_qty))
                mv.write({'picked': True})
            pick.with_context(skip_backorder=True, skip_sms=True).button_validate()
            if pick.state != 'done':
                raise UserError('The delivery %s could not be validated.' % pick.name)
        ins = po.picking_ids.filtered(lambda k: k.state not in ('done', 'cancel'))
        # 8 Dec 2026 (owner: bring anything, e.g. labels): a lot-tracked product is received with the lots smbfoods delivered
        # (same lot name and expiry; the lot is made in SMBF when it does not exist there yet). Before, such a product stopped
        # the receipt with "You need to supply a Lot/Serial number".
        sent = {}
        for ml in outs.mapped('move_line_ids'):
            if ml.lot_id and ml.quantity > 0:
                sent.setdefault(ml.product_id.id, []).append((ml.lot_id, ml.quantity))
        Lot = env['stock.lot'].sudo()
        for pick in ins:
            pick.action_assign()
            for mv in pick.move_ids:
                if mv.product_id.tracking != 'none' and sent.get(mv.product_id.id):
                    mv.move_line_ids.unlink()
                    for lot, q in sent.pop(mv.product_id.id):
                        lot3 = Lot.search([('name', '=', lot.name), ('product_id', '=', mv.product_id.id), ('company_id', 'in', [3, False])], limit=1)
                        if not lot3:
                            vals = {'name': lot.name, 'product_id': mv.product_id.id, 'company_id': 3}
                            if 'expiration_date' in lot._fields and lot.expiration_date:
                                vals['expiration_date'] = lot.expiration_date
                            lot3 = Lot.with_company(C3).create(vals)
                        env['stock.move.line'].sudo().with_company(C3).create({'move_id': mv.id, 'picking_id': pick.id, 'product_id': mv.product_id.id, 'lot_id': lot3.id, 'quantity': q, 'product_uom_id': mv.product_uom.id, 'location_id': mv.location_id.id, 'location_dest_id': mv.location_dest_id.id, 'company_id': 3})
                    mv.write({'picked': True})
                else:
                    mv.write({'quantity': mv.product_uom_qty, 'picked': True})
            pick.with_context(skip_backorder=True, skip_sms=True).button_validate()
            if pick.state != 'done':
                raise UserError('The receipt %s could not be validated.' % pick.name)
        wizard = env['sale.advance.payment.inv'].sudo().with_company(C1).with_context(dict(ctx1, active_model='sale.order', active_ids=so.ids, active_id=so.id)).create({'advance_payment_method': 'delivered'})
        wizard.create_invoices()
        inv = so.invoice_ids.filtered(lambda m: m.state == 'draft')
        inv.action_post()
        po.with_company(C3).with_context(ctx3).action_create_invoice()
        bill = po.invoice_ids.filtered(lambda m: m.state == 'draft')
        bill.write({'invoice_date': now.date(), 'ref': ', '.join(inv.mapped('name'))})
        bill.action_post()
        done = 'Brought from smbfoods: %s. Purchase order %s, sales order %s, delivery %s, receipt %s, invoice %s, bill %s.' % (
            '; '.join('%g x %s' % (q, Product.browse(i).display_name) for i, q in items), po.name, so.name,
            ', '.join(outs.mapped('name')), ', '.join(ins.mapped('name')), ', '.join(inv.mapped('name')), ', '.join(bill.mapped('name')))
        po.message_post(body=done)
        msgs.append(done)
    done = ' '.join(msgs)
    action = {'type': 'ir.actions.client', 'tag': 'display_notification', 'params': {'title': 'Done', 'type': 'success', 'sticky': True, 'message': done}}
