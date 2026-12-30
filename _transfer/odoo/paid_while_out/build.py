import re,os
R='/home/claude/Organicopia-Store/_transfer/odoo/'
def rd(p): return open(R+p).read()
def rep(s,a,b):
    assert s.count(a)==1,(s.count(a),a[:70]); return s.replace(a,b)
O=R+'paid_while_out/'
live=lambda p: rd(p).rstrip('\n') if p.startswith('delivery') else rd(p)
# ---- 1496
s=live('staff/action_entry_confirm_recorded.py')
s=rep(s,"""    pay = r.x_payment_id.sudo()
    if not inv:
""","""    pay = r.x_payment_id.sudo()
    # 30 Dec 2026 (owner): the entry's invoice was already paid, by a payment of the same amount registered on it (e.g. while
    # the driver was still out): that payment is found here and only linked below, Accounting is not touched
    if not pay and (r.x_invoice_id or r.x_sale_id):
        docs = r.x_invoice_id.sudo() or r.x_sale_id.sudo().order_line.invoice_lines.move_id.filtered(lambda m: m.state == 'posted' and m.move_type == 'out_invoice')
        if docs and sum(docs.mapped('amount_residual')) < 0.005:
            linked = env['x_staff_entry'].sudo().search([('x_payment_id', '!=', False), ('id', '!=', r.id)]).mapped('x_payment_id').ids
            onit = docs.line_ids.matched_credit_ids.credit_move_id.move_id.origin_payment_id.filtered(lambda p: p.state in ('in_process', 'paid'))
            same = onit.filtered(lambda p: abs(p.amount - amt) < 0.005 and p.id not in linked).sorted('id', reverse=True)[:1]
            if same:
                pay = same
            elif onit:
                raise UserError('%s: %s is already paid, but not by a free payment of %.2f: %s. If it is the same money, choose that payment in the "Payment" field of the entry and press this button again.' % (
                    r.x_name, ', '.join(docs.mapped('name')), amt, ', '.join('%s (%.2f, %s%s)' % (p.name, p.amount, p.date.strftime('%d %b %Y'), ', linked to another entry' if p.id in linked else '') for p in onit)))
    if not inv:
""")
s=rep(s,"""        if r.x_type == 'cash' and r.x_run_id and r.x_run_id.sudo().x_handover == 'owner' and r.x_who:
            r.write({'x_who': False, 'x_employee_id': False, 'x_note': ('%s\\n' % r.x_note if r.x_note else '') + 'Handed to Mustafa by the driver: on nobody\\'s statement.'})
        vals =""","""        if pay.journal_id.id in (49, 51) and r.x_who:
            # 30 Dec 2026: paid by Whish, straight to the owner: the driver holds nothing
            r.write({'x_who': False, 'x_employee_id': False, 'x_method': 'whish', 'x_note': ('%s\\n' % r.x_note if r.x_note else '') + 'Paid by Whish: on nobody\\'s statement.'})
        elif r.x_type == 'cash' and r.x_run_id and r.x_run_id.sudo().x_handover == 'owner' and r.x_who:
            r.write({'x_who': False, 'x_employee_id': False, 'x_note': ('%s\\n' % r.x_note if r.x_note else '') + 'Handed to Mustafa by the driver: on nobody\\'s statement.'})
        vals =""")
open(O+'action_entry_confirm_recorded.py','w').write(s)
# ---- 1371
s=live('staff/action_entry_confirm.py')
STOP="""raise UserError('%s: %s\\nIf it is the same money, use "Confirm, payment already recorded". If the customer really paid twice, choose another unpaid invoice on the entry, or record this second payment in Accounting, choose it in "Payment" and use the red button.' % (r.x_name, r.x_paid_info))"""
s=rep(s,"""        if not found:
            raise UserError('%s: order""","""        if not found and r.x_paid_info:
            """+STOP+"""
        if not found:
            raise UserError('%s: order""")
s=rep(s,"""        if inv.amount_residual < 0.005:
""","""        # 30 Dec 2026 (owner): already paid: say when and how, never a second payment by itself
        if inv.amount_residual < 0.005 and r.x_paid_info:
            """+STOP+"""
        if inv.amount_residual < 0.005:
""")
s=rep(s,"""        for s, oinv, take in sibs:
            others_co""","""        for s, oinv, take in sibs:
            if s.x_state == 'expected':
                s.sudo().write({'x_state': 'review'})  # handled here, not by "Driver page: payment registered while out"
            others_co""")
open(O+'action_entry_confirm.py','w').write(s)
# ---- 1400
s=live('delivery/action_run_finish.py')
s=rep(s,"""if r[2][0] in ('collect', 'whish') and r[2][1] > 0.005]})""","""if r[2][0] in ('collect', 'whish') and r[2][1] > 0.005],
                     # every order of the stop, so the line can be rewritten when a payment comes in while he is out (30 Dec 2026)
                     'rows': [[r[0], r[1], r[2][0], round(r[2][1], 2), r[3]] for r in rows]})""")
open(O+'action_run_finish.py','w').write(s)
# ---- 1514
s=live('delivery/auto_delivery_report.py')
s=rep(s,"""                    if bits[1].strip() == 'whish':
""","""                    # 30 Dec 2026 (owner): the order was paid while he was out (entry "Already paid: ..."), but his page was
                    # opened before that. Whish or 0: nothing to do. Cash: it goes to review with a warning, never lost.
                    closed = env['x_staff_entry'].sudo().search([('x_run_id', '=', run.id), ('x_sale_id', '=', sid), ('x_type', '=', 'cash'), ('x_state', '=', 'rejected'), ('x_name', '=like', 'Already paid:%')], limit=1)
                    if closed and bits[1].strip() == 'whish':
                        continue
                    if bits[1].strip() == 'whish':
""")
s=rep(s,"""('x_state', '=', 'expected')], limit=1)
                    if not entry:
""","""('x_state', '=', 'expected')], limit=1)
                    if closed and not entry:
                        if amount < 0.005:
                            continue
                        closed.write({'x_payment_id': False, 'x_method': 'cash'})
                        entry = closed
                    if not entry:
""")
s=rep(s,"""'Reported by the driver on the stop-list page.',
                    })
""","""'Reported by the driver on the stop-list page.',
                    })
                    if entry.x_paid_info:
                        entry.write({'x_note': '%s\\n%s' % (entry.x_note, entry.x_paid_info)})
""")
open(O+'auto_delivery_report.py','w').write(s)
