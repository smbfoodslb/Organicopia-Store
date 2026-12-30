# Driver page: a payment registered while the run is out (owner, 30 Dec 2026). Runs on account.move when the open amount of a
# customer invoice changes. The run's "To collect" entry of that order follows it: fully paid -> closed ("Already paid: ...",
# linked to the payment, on nobody's statement), part paid -> only what is left; a payment taken back opens it again while
# the run is not finished. The driver's page and the run's "What to collect" line are rewritten for that order only.
# Nothing is sent to anyone and Accounting is not touched. It must never stop a payment from being registered.
WORDS = {'account': 'on account, do not collect', 'paid': 'PAID, nothing to collect', 'whish': 'pays by Whish, nothing to collect'}
SHORT = {'account': 'on account', 'paid': 'paid', 'whish': 'Whish'}
E = env['x_staff_entry'].sudo()
for inv in records.sudo():
    if inv.move_type != 'out_invoice' or inv.state != 'posted':
        continue
    orders = inv.invoice_line_ids.sale_line_ids.order_id.ids
    ents = E.search([('x_type', '=', 'cash'), ('x_run_id', '!=', False), '|', ('x_invoice_id', '=', inv.id), ('x_sale_id', 'in', orders),
                     '|', ('x_state', '=', 'expected'), '&', ('x_state', '=', 'rejected'), ('x_name', '=like', 'Already paid:%')])
    for e in ents:
        run = e.x_run_id
        if run.x_state == 'cancel':
            continue
        try:
            docs = e.x_sale_id.order_line.invoice_lines.move_id.filtered(lambda m: m.state == 'posted' and m.move_type == 'out_invoice') or e.x_invoice_id
            parts = env['account.partial.reconcile'].sudo().search([('debit_move_id.move_id', 'in', docs.ids), ('create_date', '>', e.create_date)], order='id')
            base = round(e.x_expected + e.x_paid_meanwhile, 2)
            # when a payment is taken back this runs just before its link is removed: what the links say is paid but the
            # invoice no longer does is not counted
            alllinks = env['account.partial.reconcile'].sudo().search([('debit_move_id.move_id', 'in', docs.ids)])
            gone = max(0.0, sum(alllinks.mapped('debit_amount_currency')) - sum(docs.mapped('amount_total')) + sum(docs.mapped('amount_residual')))
            got = round(max(0.0, min(base, sum(parts.mapped('debit_amount_currency')) - gone)), 2)
            left = round(base - got, 2)
            if abs(got - e.x_paid_meanwhile) < 0.005:
                continue
            closed = left < 0.005
            if not closed and e.x_state == 'rejected' and (run.x_state == 'done' or run.x_deliveries_done):
                continue
            pay = parts.credit_move_id.move_id.origin_payment_id.sorted('id')[-1:]
            whish = 'whish' in (pay.journal_id.name or '').lower()
            vals = {'x_paid_meanwhile': got, 'x_expected': left, 'x_input': base if closed else left, 'x_amount': 0.0, 'x_state': 'rejected' if closed else 'expected',
                    'x_payment_id': pay.id if closed and pay else False, 'x_method': 'whish' if closed and whish else 'cash',
                    'x_name': (e.x_name or '').replace('Already paid:', 'To collect:', 1) if not closed else (e.x_name or '').replace('To collect:', 'Already paid:', 1)}
            if closed:
                text = 'Paid while the run was out%s: nothing to collect.' % ((' (%s, $%.2f, %s)' % (pay.name, pay.amount, 'Whish' if whish else pay.journal_id.name)) if pay else '')
                if not e.x_invoice_id and len(docs) == 1:
                    vals['x_invoice_id'] = docs.id
            else:
                text = 'Payments changed while the run was out: $%.2f paid, $%.2f left to collect.' % (got, left)
            vals['x_note'] = ('%s\n' % e.x_note if e.x_note else '') + text
            e.write(vals)
            stops = json.loads(run.x_stops_json or '[]')
            ctext = run.x_collect_text or ''
            hit = False
            for st in stops:
                rows = st.get('rows') or [[c.get('name'), c.get('order'), c.get('mode'), c.get('amt'), c.get('sale')] for c in (st.get('cash') or [])]
                mine = [r for r in rows if r[4] == e.x_sale_id.id]
                if not mine or not e.x_sale_id:
                    continue
                cash = [c for c in (st.get('cash') or []) if c.get('sale') == e.x_sale_id.id]
                if not cash:  # the run was saved again after the payment: the order had no cash box any more
                    cash = [{'sale': e.x_sale_id.id, 'order': mine[0][1], 'name': mine[0][0]}]
                    st['cash'] = (st.get('cash') or []) + cash
                for r in rows:
                    if r[4] == e.x_sale_id.id:
                        r[2] = 'paid' if closed else 'collect'
                        r[3] = 0.0 if closed else left
                for c in cash:
                    c['mode'] = 'paid' if closed else 'collect'
                    c['amt'] = 0.0 if closed else left
                old = st.get('what') or ''
                st['rows'] = rows
                # same wording as "Delivery run: finish save"
                names = []
                for r in rows:
                    if r[0] and r[0] not in names:
                        names.append(r[0])
                bits = []
                total = 0.0
                kinds = []
                for r in rows:
                    lab = ('%s %s' % (r[0], r[1])) if len(names) > 1 else r[1]
                    bits.append([lab, r[2], r[3]])
                    total += r[3] if r[2] == 'collect' else 0.0
                    if r[2] not in kinds:
                        kinds.append(r[2])
                if len(rows) == 1:
                    what = ('collect $%.2f' % rows[0][3]) if rows[0][2] == 'collect' else WORDS[rows[0][2]]
                elif kinds == ['collect']:
                    what = 'collect $%.2f (%s)' % (total, ' + '.join(['%s $%.2f' % (b[0], b[2]) for b in bits]))
                elif 'collect' in kinds:
                    what = 'collect $%.2f (%s)' % (total, '; '.join([('%s $%.2f' % (b[0], b[2])) if b[1] == 'collect' else ('%s %s' % (b[0], SHORT[b[1]])) for b in bits]))
                elif len(kinds) == 1:
                    what = '%s (%s)' % (WORDS[kinds[0]], ', '.join([b[0] for b in bits]))
                else:
                    what = 'nothing to collect (%s)' % '; '.join(['%s %s' % (b[0], SHORT[b[1]]) for b in bits])
                st['what'] = what
                st['collect'] = st['what'].startswith('collect')
                ctext = ctext.replace('%d) %s: %s' % (st.get('n'), st.get('title'), old), '%d) %s: %s' % (st.get('n'), st.get('title'), st['what']), 1)
                hit = True
            if hit:
                run.sudo().write({'x_stops_json': json.dumps(stops), 'x_collect_text': ctext})
        except Exception as err:
            log('payment while out, entry %s: %s' % (e.id, err), level='error')
