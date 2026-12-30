# base.automation on x_delivery_report (on create) - SMB, 25 Nov 2026.
# The driver taps "Delivered" or "Not delivered" on a stop of the run's stop-list page (his phone, or the shop tablet).
# The page posts one x_delivery_report through Odoo's public website form: token of the run, stop number, status,
# reason. This action checks it and writes the report on the run's delivery lines of that stop. Nothing is validated
# in stock here: the owner approves with "Confirm deliveries" on the run. A report is refused silently when the token
# is not a run's, the run is cancelled, older than 7 days, or its deliveries were already confirmed by the owner.
today = datetime.date.today()
for rep in records.sudo():
    tok = (rep.x_token or '').strip()
    run = env['x_delivery_run'].sudo().search([('x_token', '=', tok), ('x_state', '!=', 'cancel')], limit=1) if len(tok) == 32 else env['x_delivery_run']
    # "Return?" on a stop (27 Nov 2026): the driver sent one to three photos of the customer's return invoice, or of the
    # returned goods, with an optional note. One x_delivery_return is created for the customer of that stop, the owner
    # gets a to-do on the customer and an email with the photos, and the photos are removed from this report. Accepted
    # for 7 days after the run's date, also after the deliveries were confirmed. No stock or accounting here.
    if (rep.x_name or '') == 'return':
        photos = [ph for ph in (rep.x_photo1, rep.x_photo2, rep.x_photo3) if ph]
        lines = run.x_line_ids.filtered(lambda l: l.x_stop == rep.x_stop) if run else run
        if run and run.x_date and (today - run.x_date).days <= 7 and lines and photos:
            partners = env['stock.picking'].sudo().browse([x for x in lines.mapped('x_picking') if x > 0]).exists().mapped('partner_id')
            # a pick-up stop's line is numbered minus the contact's id (1 Dec 2026)
            partners |= env['res.partner'].sudo().browse([-x for x in lines.mapped('x_picking') if x < 0]).exists()
            partner = partners.filtered(lambda q: q.id == rep.x_partner)[:1] or partners[:1]
            who = dict(run._fields['x_who'].selection).get(run.x_who, '') if run.x_who else ''
            ret = env['x_delivery_return'].sudo().create({
                'x_name': 'Return - %s' % (partner.display_name or 'stop %s' % rep.x_stop),
                'x_run_id': run.id, 'x_stop': rep.x_stop, 'x_partner_id': partner.id, 'x_customer_id': partner.commercial_partner_id.id,
                'x_date': datetime.datetime.now(), 'x_driver': who, 'x_note': (rep.x_note or '').strip()[:200] or False,
                'x_photo1': photos[0], 'x_photo2': photos[1] if len(photos) > 1 else False, 'x_photo3': photos[2] if len(photos) > 2 else False,
                'x_state': 'new',
            })
            owner = env['res.users'].sudo().browse(6)
            text = 'Return or pick-up reported by %s at %s (%s, stop %s)%s. Open "Driver return or pickup" to see the photo%s and enter the invoice.' % (who or 'the driver', partner.display_name or '?', run.x_name, rep.x_stop, (': ' + ret.x_note) if ret.x_note else '', 's' if len(photos) > 1 else '')
            if partner:
                partner.commercial_partner_id.with_context(mail_activity_quick_update=True).activity_schedule('mail.mail_activity_data_todo', user_id=6, summary='Return to enter: %s' % partner.display_name, note=text)
            atts = env['ir.attachment'].sudo().create([{'name': 'return-%s-%s.jpg' % (ret.id, n + 1), 'raw': b64decode(ph), 'res_model': 'x_delivery_return', 'res_id': ret.id, 'mimetype': 'image/jpeg'} for n, ph in enumerate(photos)])
            if owner.email:
                env['mail.mail'].sudo().create({'subject': 'Return to enter: %s' % (partner.display_name or run.x_name), 'email_to': owner.email, 'body_html': '<p>%s</p>' % text, 'attachment_ids': [(6, 0, atts.ids)], 'auto_delete': True})
            rep.write({'x_name': 'applied: return %s' % ret.id, 'x_photo1': False, 'x_photo2': False, 'x_photo3': False, 'x_token': False})
        else:
            rep.write({'x_name': 'refused return', 'x_photo1': False, 'x_photo2': False, 'x_photo3': False})
        continue
    # "Begin run" / "I am back at the shop" on the stop list (owner, 3 Dec 2026): the time of the tap is kept
    # on the run, once each (a second tap changes nothing), with the time out when both are known. The owner can correct
    # the two times on the run form. Accepted for 7 days after the run's date.
    # "Back at the shop" also marks the run COMPLETED, as the "Run completed" button of the tablet does (owner, 3 Dec 2026),
    # so nobody has to do it there: state done, km driven = the planned km (or the km already corrected on the form),
    # completed by the driver of the run, and the vehicle-use entry of the staff ledger, in "review" for the owner as
    # always (same rules as action_run_complete.py: to the owner of the car, none for the Kangoo). There is no PIN here:
    # the link is the driver's own. A run already completed or cancelled only gets its time. A km correction after
    # that is made by the owner on the vehicle entry.
    if (rep.x_name or '') in ('left', 'back'):
        kind = rep.x_name
        if run and run.x_date and (today - run.x_date).days <= 7:
            now = datetime.datetime.now()
            if kind == 'left' and not run.x_left_at:
                run.write({'x_left_at': now})
            elif kind == 'back' and not run.x_back_at:
                vals = {'x_back_at': now}
                # stops not reported yet: the page warned him and asked for a reason before letting him finish
                open_stops = sorted(set(run.x_line_ids.filtered(lambda l: not l.x_report).mapped('x_stop')))
                why = (rep.x_note or '').strip()[:200]
                if open_stops:
                    vals['x_back_note'] = 'Stop(s) %s not reported: %s' % (', '.join([str(n) for n in open_stops]), why or 'no reason written')
                if run.x_left_at and now > run.x_left_at:
                    mins = int((now - run.x_left_at).total_seconds() // 60)
                    vals['x_out_label'] = ('%d h %02d min' % (mins // 60, mins % 60)) if mins >= 60 else ('%d min' % mins)
                km = round(run.x_km_final or run.x_km or 0.0, 1)
                done = False
                if run.x_state not in ('done', 'cancel') and km > 0:
                    who = run.x_who or '7'
                    names = {'5': 'Melissa', '7': 'Serge', 'owner': 'Mustafa'}
                    entry_who = who if who != 'owner' else {'melissa': '5', 'serge': '7'}.get(run.x_vehicle)
                    vals.update({'x_state': 'done', 'x_km_final': km, 'x_done_date': today, 'x_done_by': who})
                    has_entry = run.x_entry_id and run.x_entry_id.x_state != 'rejected'
                    if entry_who and run.x_vehicle and not has_entry:
                        extra = ['driven by Mustafa'] if who == 'owner' else []
                        extra.append('completed by %s on the stop list, back at the shop' % names.get(who, ''))
                        if abs(km - round(run.x_km or 0.0, 1)) >= 0.05 and run.x_km_reason:
                            extra.append(run.x_km_reason)
                        entry = env['x_staff_entry'].sudo().create({
                            'x_type': 'vehicle', 'x_who': entry_who, 'x_vehicle': run.x_vehicle, 'x_km': km,
                            'x_date': run.x_date or today,
                            'x_desc': '%s, %s stops (%s)' % (run.x_name or 'Delivery run', run.x_stops or 0, ', '.join(extra)),
                        })
                        vals['x_entry_id'] = entry.id
                    done = True
                run.write(vals)
                if done:
                    run.message_post(body='Run completed by %s from the stop list ("back at the shop"), no PIN. Driven %.1f km.%s' % (names.get(who, ''), km, (' ' + vals['x_back_note'] + '.') if vals.get('x_back_note') else ''))
            rep.write({'x_name': 'applied: %s %s' % (run.x_name, kind), 'x_token': False})
        else:
            rep.write({'x_name': 'refused %s' % kind})
        continue
    # Where the collected cash is now (driver, bottom of the stop list): "keep" = he kept it, "5" = handed to Melissa,
    # "owner" = handed to Mustafa. Only recorded here: the payments stay on the driver's statement until Melissa accepts
    # with her PIN on the run form (action_run_cash_accept.py) or the owner confirms the entries. Can be changed until
    # Melissa has accepted (owner, 25 Nov 2026).
    ho = (rep.x_handover or '').strip()
    if ho:
        if run and run.x_date and (today - run.x_date).days <= 7 and run.x_who in ('5', '7') and ho in ('keep', '5', 'owner') and not (ho == '5' and run.x_who == '5') and run.x_handover != 'ok5':
            entries = env['x_staff_entry'].sudo().search([('x_run_id', '=', run.id), ('x_type', '=', 'cash'), ('x_state', '=', 'review')])
            if entries:
                # 4 Dec 2026 (owner): what the driver paid at pick-up stops comes off the cash he hands over
                paid = env['x_staff_entry'].sudo().search([('x_run_id', '=', run.id), ('x_type', '=', 'expense'), ('x_state', 'in', ('review', 'confirmed')), ('x_settled', '=', False), ('x_name', 'like', 'Paid at pick-up')])
                total = round(sum(entries.mapped('x_input')) - sum(paid.mapped('x_input')), 2)
                text = {'keep': 'kept by the driver', '5': 'handed to Melissa, waiting for her to accept', 'owner': 'handed to Mustafa'}[ho]
                run.write({'x_handover': {'keep': 'keep', '5': 'wait5', 'owner': 'owner'}[ho], 'x_handover_amount': total, 'x_handover_at': datetime.datetime.now()})
                for e in entries | paid:
                    e.write({'x_note': ('%s\n' % e.x_note if e.x_note else '') + 'Driver on the stop list: cash %s.' % text})
                run.message_post(body='Driver reported on the stop list: cash %s ($%.2f, %s payment(s)%s).' % (text, total, len(entries), (', after $%.2f paid at pick-up' % sum(paid.mapped('x_input'))) if paid else ''))
                rep.write({'x_name': 'applied: %s cash %s' % (run.x_name, ho)})
        continue
    if run and not run.x_deliveries_done and run.x_date and (today - run.x_date).days <= 7 and rep.x_status in ('delivered', 'failed'):
        lines = run.x_line_ids.filtered(lambda l: l.x_stop == rep.x_stop)
        if lines:
            lines.write({
                'x_report': rep.x_status,
                'x_report_note': ((((rep.x_note or '').strip()[:170] + (' (did not drive there)' if (rep.x_went or '') == '0' else '')).strip()) or False) if rep.x_status == 'failed' else False,
                'x_not_driven': rep.x_status == 'failed' and (rep.x_went or '') == '0',
                'x_report_at': datetime.datetime.now(),
                'x_delivered': rep.x_status == 'delivered',
            })
            run.write({'x_reported': 'all' if all(l.x_report for l in run.x_line_ids) else 'part'})
            # 9 Dec 2026 (owner): a stop reported "not delivered" counts in the km when the driver drove there (closed,
            # nobody there...). The page asks "Did you drive there?"; a stop he did NOT drive to comes off "Km driven".
            # No map service is called here: the planned km are scaled by the straight-line length of the route without
            # the stop over the straight-line length of the whole route, so the figure is an estimate. The owner can
            # still correct "Km driven" on the run form. Reporting the stop again puts the planned km back.
            if run.x_state not in ('done', 'cancel') and (run.x_km or 0.0) > 0:
                AUTO = 'Not driven to (driver said so): '
                skipped = sorted(set(run.x_line_ids.filtered(lambda l: l.x_not_driven and l.x_report == 'failed').mapped('x_stop')))
                planned = round(run.x_km or 0.0, 1)
                if skipped:
                    SHOP = (0, 33.8751011, 35.5589961)
                    pts = []
                    n_stop = 0
                    for fs in json.loads(run.x_stop_order or '[]'):
                        n_stop += 1
                        if fs.get('lat') and fs.get('lng'):
                            pts.append((n_stop, float(fs.get('lat')), float(fs.get('lng'))))
                    if run.x_start == 'first':
                        pts = pts[:1] + [SHOP] + pts[1:]
                    else:
                        pts = [SHOP] + pts
                    if run.x_end == 'other' and run.x_end_lat and run.x_end_lng:
                        pts.append((0, run.x_end_lat, run.x_end_lng))
                    elif run.x_end != 'last':
                        pts.append(SHOP)
                    def length(points):
                        total_km = 0.0
                        for i in range(len(points) - 1):
                            a, b = points[i], points[i + 1]
                            total_km += 111.32 * (((b[1] - a[1]) ** 2 + (0.83 * (b[2] - a[2])) ** 2) ** 0.5)
                        return total_km
                    full = length(pts)
                    part = length([q for q in pts if q[0] not in skipped])
                    if full > 0.05:
                        new_km = round(planned * part / full, 1)
                        run.write({'x_km_final': new_km, 'x_km_reason': ('%sstop %s. Planned %.1f km, estimated %.1f km.' % (AUTO, ', '.join([str(n) for n in skipped]), planned, new_km))[:200]})
                elif (run.x_km_reason or '').startswith(AUTO):
                    run.write({'x_km_final': planned, 'x_km_reason': False})
            # 8 Dec 2026 (owner): a courier drop-off stop (its line is numbered 0; 10 Dec 2026: any courier, one stop per courier). "Dropped off" marks the stop's orders
            # "Handed to courier" today (Beirut date), so they leave the planner and show in the Courier orders list as with
            # the courier; "Not dropped off" takes today's mark off again. Nothing is validated in stock.
            if lines.filtered(lambda l: l.x_picking == 0):
                fnow = datetime.datetime.now()
                fday = (fnow + datetime.timedelta(hours=3 if 4 <= fnow.month <= 10 else 2)).date()
                fpids = []
                try:
                    fstops = json.loads(run.x_stop_order or '[]')
                    # only the orders of the reported stop (a run can have more than one courier drop-off)
                    for fs in (fstops[rep.x_stop - 1:rep.x_stop] if rep.x_stop and rep.x_stop > 0 else []):
                        for fo in (fs.get('orders') or []):
                            fpids.append(int(fo.get('picking') or 0))
                except Exception:
                    fpids = []
                forders = env['stock.picking'].sudo().browse([x for x in fpids if x > 0]).exists().mapped('sale_id')
                if rep.x_status == 'delivered':
                    todo = forders.filtered(lambda o: not o.x_courier_handed)
                    if todo:
                        todo.with_context(smb_driver_report=True).write({'x_courier_handed': fday})  # 17 Dec 2026: the delivery is validated when the owner confirms the run (action 1487)
                    run.message_post(body='Driver reported on the stop list: dropped off with the courier (%s).' % (', '.join(forders.mapped('name')) or 'no order found'))
                else:
                    back = forders.filtered(lambda o: o.x_courier_handed == fday)
                    if back:
                        back.write({'x_courier_handed': False})
                    run.message_post(body='Driver reported on the stop list: NOT dropped off with the courier%s.' % ((' (%s)' % rep.x_note.strip()[:200]) if (rep.x_note or '').strip() else ''))
            # 4 Dec 2026 (owner): a pick-up stop where the driver pays. x_cash "pay=122.00" with "Picked up": one expense
            # entry "Paid at pick-up" on the driver's statement (company owes him that amount, so it comes off the cash he
            # holds), in review for the owner like any expense; a second report updates it, "Not picked up" rejects it.
            # Not for a run the owner drives himself (his own money). The supplier's bill is paid in Odoo by the owner.
            pl = lines.filtered(lambda l: l.x_picking < 0)[:1]
            if pl and run.x_who in ('5', '7'):
                pp = env['res.partner'].sudo().browse(-pl.x_picking).exists()
                paid_e = env['x_staff_entry'].sudo().search([('x_run_id', '=', run.id), ('x_type', '=', 'expense'), ('x_partner_id', '=', pp.id), ('x_name', 'like', 'Paid at pick-up'), ('x_settled', '=', False)], limit=1) if pp else env['x_staff_entry']
                amt = 0.0
                for part in (rep.x_cash or '').split(','):
                    if part.startswith('pay='):
                        try:
                            amt = round(float(part[4:]), 2)
                        except Exception:
                            amt = 0.0
                amt = amt if 0 <= amt < 100000 else 0.0
                if rep.x_status == 'delivered' and amt > 0.005 and pp:
                    what = (pl.x_name or '').split(' · ')[-1] if ' · ' in (pl.x_name or '') else ''  # line name: "PICK-UP · contact · note"
                    desc = 'Paid at pick-up: %s - %s (%s, stop %s)' % (pp.display_name, what or 'pick-up', run.x_name or '', rep.x_stop)
                    if paid_e and paid_e.x_state != 'confirmed':
                        paid_e.write({'x_input': amt, 'x_amount': amt, 'x_state': 'review', 'x_desc': desc, 'x_name': 'Expense: %s' % desc})
                    elif not paid_e:
                        env['x_staff_entry'].sudo().create({'x_type': 'expense', 'x_who': run.x_who, 'x_run_id': run.id, 'x_partner_id': pp.id, 'x_input': amt, 'x_desc': desc, 'x_date': today,
                                                            'x_note': 'Paid by the driver at a pick-up stop of %s, out of the cash collected on the run. Reported on the stop-list page.' % (run.x_name or 'the run')})
                elif paid_e and paid_e.x_state == 'review':
                    paid_e.write({'x_state': 'rejected', 'x_amount': 0.0, 'x_note': ('%s\n' % paid_e.x_note if paid_e.x_note else '') + ('Stop reported not picked up.' if rep.x_status == 'failed' else 'Reported again with nothing paid.')})
            # 14 Dec 2026 (owner): a payment collected at a pick-up stop. x_cash "get=250.00" with "Picked up": the stop's
            # "To collect" entry (no order, the contact of the stop) becomes "Cash received" waiting for the owner, like
            # cash on a delivery; 0 marks it not collected. An entry already handled is left alone. No accounting here.
            if pl and rep.x_status == 'delivered':
                gp = env['res.partner'].sudo().browse(-pl.x_picking).exists()
                gamt = None
                for part in (rep.x_cash or '').split(','):
                    if part.startswith('get='):
                        try:
                            gamt = round(float(part[4:]), 2)
                        except Exception:
                            gamt = None
                gentry = env['x_staff_entry'].sudo().search([('x_run_id', '=', run.id), ('x_type', '=', 'cash'), ('x_sale_id', '=', False), ('x_partner_id', '=', gp.id), ('x_state', '=', 'expected')], limit=1) if gp else False
                # 14 Dec 2026 (owner): the amount may not be known when the run is planned - the box is on every pick-up
                # stop; an amount typed there with nothing planned makes the entry now (not for a second report of the stop)
                if gp and not gentry and gamt is not None and 0.005 < gamt < 1000000 and not env['x_staff_entry'].sudo().search([('x_run_id', '=', run.id), ('x_type', '=', 'cash'), ('x_sale_id', '=', False), ('x_partner_id', '=', gp.id)], limit=1):
                    gentry = env['x_staff_entry'].sudo().create({'x_type': 'cash', 'x_state': 'expected', 'x_who': run.x_who if run.x_who in ('5', '7') else False, 'x_run_id': run.id,
                                                               'x_partner_id': gp.id, 'x_input': gamt, 'x_note': 'Payment collected at a pick-up stop (no order); no amount was planned.'})
                if gentry and gamt is not None and 0 <= gamt < 1000000:
                    if gamt < 0.005:
                        gentry.write({'x_state': 'rejected', 'x_amount': 0.0, 'x_name': (gentry.x_name or '').replace('To collect:', 'Not collected:', 1)})
                    else:
                        gentry.write({'x_input': gamt, 'x_employee_id': int(gentry.x_who) if gentry.x_who else False, 'x_amount': -gamt, 'x_date': gentry.x_date or today,
                                      'x_state': 'review', 'x_name': 'Cash received: %s - payment collected at a pick-up stop' % (gp.commercial_partner_id.name or gp.name or ''),
                                      'x_note': ('%s\n' % gentry.x_note if gentry.x_note else '') + 'Reported by the driver on the stop-list page.'})
            # Cash collected at this stop (only with "Delivered"): x_cash is "saleId=amount,saleId=amount". Each amount goes
            # on the run's "To collect" entry of that order, which then becomes an ordinary "Cash received" entry waiting
            # for the owner, exactly as the tablet's Confirm received does; 0 marks it not collected. An entry the
            # driver or the owner already handled is left alone. No accounting here.
            if rep.x_status == 'delivered' and rep.x_cash:
                sales = lines.mapped('x_picking')
                allowed = env['stock.picking'].sudo().browse(sales).exists().mapped('sale_id').ids
                for part in rep.x_cash.split(','):
                    bits = part.split('=')
                    if len(bits) != 2 or not bits[0].strip().isdigit():
                        continue
                    sid = int(bits[0])
                    if sid not in allowed:
                        continue
                    # Cash <-> Whish, switched by the driver at the door (27 Nov 2026). "saleId=whish": the customer will
                    # send the money by Whish instead of paying cash - the "To collect" entry is closed and the order
                    # is marked Whish. An amount for an order marked Whish: the customer paid cash after all - the order
                    # goes back to collect and the cash is entered like any other.
                    # 30 Dec 2026 (owner): the order was paid while he was out (entry "Already paid: ..."), but his page was
                    # opened before that. Whish or 0: nothing to do. Cash: it goes to review with a warning, never lost.
                    closed = env['x_staff_entry'].sudo().search([('x_run_id', '=', run.id), ('x_sale_id', '=', sid), ('x_type', '=', 'cash'), ('x_state', '=', 'rejected'), ('x_name', '=like', 'Already paid:%')], limit=1)
                    if closed and bits[1].strip() == 'whish':
                        continue
                    if bits[1].strip() == 'whish':
                        entry = env['x_staff_entry'].sudo().search([('x_run_id', '=', run.id), ('x_sale_id', '=', sid), ('x_type', '=', 'cash'), ('x_state', '=', 'expected')], limit=1)
                        if entry:
                            entry.write({'x_state': 'rejected', 'x_amount': 0.0, 'x_name': (entry.x_name or '').replace('To collect:', 'By Whish, not collected:', 1).replace('Cash received:', 'By Whish, not collected:', 1)})
                        wsale = env['sale.order'].sudo().browse(sid)
                        if wsale.x_collect != 'whish':
                            wsale.write({'x_collect': 'whish'})
                        continue
                    try:
                        amount = round(float(bits[1]), 2)
                    except Exception:
                        continue
                    if amount < 0 or amount > 1000000:
                        continue
                    entry = env['x_staff_entry'].sudo().search([('x_run_id', '=', run.id), ('x_sale_id', '=', sid), ('x_type', '=', 'cash'), ('x_state', '=', 'expected')], limit=1)
                    if closed and not entry:
                        if amount < 0.005:
                            continue
                        closed.write({'x_payment_id': False, 'x_method': 'cash'})
                        entry = closed
                    if not entry:
                        wsale = env['sale.order'].sudo().browse(sid)
                        other = env['x_staff_entry'].sudo().search([('x_run_id', '=', run.id), ('x_sale_id', '=', sid), ('x_type', '=', 'cash')], limit=1)
                        if wsale.x_collect != 'whish' or amount < 0.005 or other:
                            continue
                        wsale.write({'x_collect': 'collect'})
                        entry = env['x_staff_entry'].sudo().create({'x_type': 'cash', 'x_state': 'expected', 'x_who': run.x_who if run.x_who in ('5', '7') else False, 'x_run_id': run.id, 'x_sale_id': sid,
                                                                  'x_partner_id': wsale.partner_id.commercial_partner_id.id, 'x_input': amount})
                    if amount < 0.005:
                        entry.write({'x_state': 'rejected', 'x_amount': 0.0, 'x_name': (entry.x_name or '').replace('To collect:', 'Not collected:', 1)})
                        continue
                    inv = entry.x_invoice_id
                    sale = entry.x_sale_id
                    if not inv and sale:
                        inv = sale.order_line.invoice_lines.move_id.filtered(lambda m: m.state == 'posted' and m.move_type == 'out_invoice' and m.amount_residual > 0.005).sorted('id')[:1]
                    partner = inv.commercial_partner_id if inv else (entry.x_partner_id or sale.partner_id.commercial_partner_id)
                    ref = inv.name if inv else (sale.name if sale else '')
                    entry.write({
                        'x_input': amount,
                        'x_employee_id': int(entry.x_who) if entry.x_who else False,
                        'x_invoice_id': inv.id if inv else False,
                        'x_company_id': inv.company_id.id if inv else (sale.company_id.id if sale else False),
                        'x_partner_id': partner.id,
                        'x_amount': -amount,
                        'x_date': entry.x_date or today,
                        'x_state': 'review',
                        'x_name': 'Cash received: %s%s' % (partner.name or '', ' - %s' % ref if ref else ''),
                        'x_note': ('%s\n' % entry.x_note if entry.x_note else '') + 'Reported by the driver on the stop-list page.',
                    })
                    if entry.x_paid_info:
                        entry.write({'x_note': '%s\n%s' % (entry.x_note, entry.x_paid_info)})
            rep.write({'x_name': 'applied: %s stop %s %s' % (run.x_name, rep.x_stop, rep.x_status)})
# housekeeping: reports are only a mailbox; drop those older than a day
env['x_delivery_report'].sudo().search([('create_date', '<', datetime.datetime.now() - datetime.timedelta(days=1))]).unlink()
